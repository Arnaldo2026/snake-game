"""
Game Room - multiplayer game server (server-authoritative).

Players create or join a room with a 4-letter code. The room creator is the
host: they choose the game and its settings, and start each match. The game
rules live in the games/ package; this file handles everything shared:
rooms, players, host, lobby, notices, and players arriving mid-match.

Rooms are private unless the host makes them public: public rooms are listed
live on everyone's home screen; private ones are reached only with the code.

Someone joining while a match is running waits in the room. Everyone gets a
notice, and the host can restart with them, let them in now (if the game
allows dropping in) or let them wait for the next match.

A dropped connection (phone locked, network gone, page closed) does not take a
player out: their seat is kept for AWAY_GRACE seconds, and the same device
(recognised by a random token it keeps) goes straight back in. Games that can
be saved (restore()) hand the browser a sealed save to resume another day.

Run:   python server.py
Open:  http://localhost:8000          (on this PC)
       http://<LAN-IP>:8000           (on a phone on the same Wi-Fi)
On Render the PORT environment variable is set automatically.
"""

import asyncio
import itertools
import json
import os
import random
import socket
import sys
import time
import traceback
from pathlib import Path

from aiohttp import WSMsgType, web

from games import DEFAULT_GAME, GAMES

NAME_MAX = 12
COLORS = ["#4ade80", "#60a5fa", "#fb923c", "#f472b6", "#facc15", "#a78bfa", "#2dd4bf", "#f87171"]
CODE_CHARS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"           # no 0/O, 1/I/L
# each game has a picture at static/games/<id>.svg for the home screen
CATALOG = [{"id": g.id, "name": g.name, "max": g.max_players,
            "image": f"/static/games/{g.id}.svg"} for g in GAMES.values()]

HERE = Path(__file__).resolve().parent
STATIC = HERE / "static"


def _version():
    """VERSION file plus the commit it was built from (Render sets RENDER_GIT_COMMIT; locally ask git)."""
    try:
        v = (HERE / "VERSION").read_text().strip()
    except OSError:
        v = "dev"
    commit = os.environ.get("RENDER_GIT_COMMIT", "")[:7]
    if not commit:
        try:
            import subprocess
            commit = subprocess.run(["git", "rev-parse", "--short", "HEAD"], cwd=HERE, capture_output=True,
                                    text=True, timeout=3).stdout.strip()
        except Exception:
            commit = ""
    return f"{v} · {commit}" if commit else v


VERSION = _version()

AWAY_GRACE = 15 * 60            # seconds a dropped player keeps their seat

ROOMS = {}
WATCHERS = set()                # sockets on the home screen (not in a room): they get the public room list
_ids = itertools.count(1)


class Player:
    def __init__(self, pid, name, ws, color):
        self.id = pid
        self.name = name
        self.ws = ws
        self.color = color
        self.wins = 0
        self.waiting = False       # arrived during a match, waits to be let in
        self.quit = False          # left the current match
        self.aspect = None         # shape of the space this browser has for a board (width / height)
        self.token = None          # the device's own random token: lets it back into this seat
        self.away_since = None     # connection lost at (monotonic); the seat is kept for AWAY_GRACE


class Room:
    def __init__(self, code, game_id):
        self.code = code
        self.players = {}          # insertion-ordered
        self.host = None
        self.state = "lobby"       # lobby | match
        self.results = None
        self.notices = []          # sent with the next state message
        self.dirty = True
        self.task = None
        self.public = False        # listed on the home screen (host's choice); private = code only
        self.set_game(game_id)

    def set_game(self, game_id):
        self.game_id = game_id
        self.game = GAMES[game_id](self)
        self.results = None
        self.dirty = True

    def notice(self, kind, p):
        self.notices.append({"kind": kind, "pid": p.id, "name": p.name})
        self.dirty = True

    # ------------------------------------------------ membership
    def add(self, name, ws, token=None):
        used = {p.color for p in self.players.values()}
        color = next((c for c in COLORS if c not in used), random.choice(COLORS))
        p = Player(next(_ids), name, ws, color)
        p.token = token
        if self.host is None:
            self.host = p.id
        if self.state == "match":
            p.waiting = True
        self.players[p.id] = p
        self.notice("join", p)
        return p

    def seat_of(self, token):
        """The player this device was (same token), if their seat is still here."""
        if not token:
            return None
        return next((p for p in self.players.values() if p.token == token), None)

    def reattach(self, p, ws):
        old = p.ws
        p.ws = ws
        was_away = p.away_since is not None
        p.away_since = None
        if was_away:
            self.notice("back", p)
        h = self.players.get(self.host)
        if h is None or (h is not p and h.away_since is not None):   # the host is away: the one back takes over
            self.host = p.id
            self.notice("host", p)
        self.dirty = True
        return old

    def drop(self, pid, ws):
        """The connection went: keep the seat for AWAY_GRACE (unless a newer connection already took it)."""
        p = self.players.get(pid)
        if not p or p.ws is not ws:
            return
        p.ws = None
        p.away_since = time.monotonic()
        self.notice("away", p)
        if self.host == pid:
            here = next((o for o in self.players.values() if o.away_since is None), None)
            if here:
                self.host = here.id
                self.notice("host", here)

    def expire(self):
        now = time.monotonic()
        for p in list(self.players.values()):
            if p.away_since is not None and now - p.away_since > AWAY_GRACE:
                self.remove(p.id)

    def remove(self, pid):
        p = self.players.pop(pid, None)
        if not p:
            return
        self.notice("leave", p)
        if self.state == "match":
            self.game.remove(pid)
        if self.host == pid:
            here = [o for o in self.players.values() if o.away_since is None]
            self.host = (here[0] if here else next(iter(self.players.values()), None))
            self.host = self.host.id if self.host else None
            if self.host:
                self.notice("host", self.players[self.host])

    # ------------------------------------------------ match flow
    def resume_match(self, pid, blob):
        """Start straight into a saved match (games with restore())."""
        if not hasattr(self.game, "restore") or not self.game.restore(pid, blob):
            return False
        self.results = None
        self.state = "match"
        self.dirty = True
        return True

    def start_match(self):
        self.results = None
        for p in self.players.values():
            p.waiting = p.quit = False
        self.game.start(list(self.players))
        self.state = "match"
        self.dirty = True

    def quit_match(self, p):
        if self.state != "match" or p.quit or p.waiting:
            return
        p.quit = True
        self.game.quit(p.id)
        self.dirty = True

    def admit(self, pid, action):
        p = self.players.get(pid)
        if self.state != "match" or not p or not p.waiting:
            return
        if action == "restart":
            self.start_match()
        elif action == "now" and self.game.can_drop_in():
            self.game.drop_in(pid)
            p.waiting = False
            self.dirty = True

    def finish_match(self):
        r = self.game.results or {"title": "Match over", "winner": None, "ranking": []}
        winner = self.players.get(r.get("winner"))
        played = len(r.get("ranking", []))
        if winner and played > 1:
            winner.wins += 1
        ranking = []
        for row in r.get("ranking", []):
            p = self.players.get(row["id"])
            if p:
                ranking.append({**row, "name": p.name, "color": p.color, "wins": p.wins})
        self.results = {**r, "ranking": ranking}
        for p in self.players.values():
            p.waiting = p.quit = False
        self.state = "lobby"
        self.dirty = True

    # ------------------------------------------------ networking
    def snapshot(self, pid=None):
        # games with hidden information (cards) give each player their own view: snapshot_for(pid)
        game = self.game.snapshot_for(pid) if hasattr(self.game, "snapshot_for") else self.game.snapshot()
        return {
            "type": "state",
            "code": self.code,
            "state": self.state,
            "public": self.public,
            "host": self.host,
            "games": CATALOG,
            "game_id": self.game_id,
            "game_name": self.game.name,
            "schema": self.game.SETTINGS,
            "settings": self.game.settings,
            "max": self.game.max_players,
            "can_drop_in": self.state == "match" and self.game.can_drop_in(),
            "results": self.results,
            "notices": self.notices,
            "players": [{"id": p.id, "name": p.name, "color": p.color, "wins": p.wins,
                         "waiting": p.waiting, "quit": p.quit, "away": p.away_since is not None}
                        for p in self.players.values()],
            "game": game,
        }

    async def broadcast(self):
        private = hasattr(self.game, "snapshot_for")
        msg = None if private else json.dumps(self.snapshot())
        for p in list(self.players.values()):
            if p.ws is None:
                continue
            try:
                await p.ws.send_str(json.dumps(self.snapshot(p.id)) if private else msg)
            except Exception:
                pass
        self.notices = []

    async def run(self):
        try:
            while True:
                self.expire()
                if not self.players:                  # everyone gone for good: close the room
                    ROOMS.pop(self.code, None)
                    return
                if self.state == "match":
                    if self.game.update(time.monotonic()):
                        self.dirty = True
                    if not self.game.running:
                        self.finish_match()
                if self.dirty:
                    self.dirty = False
                    await self.broadcast()
                await asyncio.sleep(self.game.tick() if self.state == "match" else 0.05)
        except asyncio.CancelledError:
            raise
        except Exception:
            traceback.print_exc()


def new_room(game_id):
    while True:
        code = "".join(random.choice(CODE_CHARS) for _ in range(4))
        if code not in ROOMS:
            break
    room = Room(code, game_id if game_id in GAMES else DEFAULT_GAME)
    ROOMS[code] = room
    room.task = asyncio.create_task(room.run())
    return room


def public_rooms():
    # what the home screen shows: no player names besides the host's
    out = []
    for room in ROOMS.values():
        if not room.public or not room.players:
            continue
        host = room.players.get(room.host)
        out.append({"code": room.code, "game_id": room.game_id, "game": room.game.name,
                    "host": host.name if host else "", "players": len(room.players),
                    "max": room.game.max_players, "playing": room.state == "match"})
    out.sort(key=lambda r: (r["players"] >= r["max"], r["playing"], r["code"]))
    return out


async def announce_rooms():
    # every second: if the public list changed, send it to everyone on the home screen
    last = None
    while True:
        try:
            msg = json.dumps({"type": "rooms", "rooms": public_rooms()})
            if msg != last:
                last = msg
                for ws in list(WATCHERS):
                    try:
                        await ws.send_str(msg)
                    except Exception:
                        WATCHERS.discard(ws)
        except Exception:
            traceback.print_exc()
        await asyncio.sleep(1.0)


def clean_name(raw, room):
    name = " ".join(str(raw or "").split())[:NAME_MAX]
    return name or f"Player {len(room.players) + 1}"


# ---------------------------------------------------------------- web
async def index(request):
    # the page carries the version it was served with, so it can tell when the server has moved on
    html = (STATIC / "index.html").read_text(encoding="utf-8").replace("__APP_VERSION__", VERSION)
    return web.Response(text=html, content_type="text/html", headers={"Cache-Control": "no-cache"})


@web.middleware
async def no_stale_files(request, handler):
    """Browsers must check for a newer copy of the page and game scripts after every deploy."""
    resp = await handler(request)
    if request.path.startswith("/static/"):
        resp.headers["Cache-Control"] = "no-cache"
    return resp


async def ws_handler(request):
    ws = web.WebSocketResponse(heartbeat=20)
    await ws.prepare(request)
    room = None
    me = None
    await ws.send_json({"type": "hello", "games": CATALOG, "version": VERSION})   # game list for the home screen
    await ws.send_json({"type": "rooms", "rooms": public_rooms()})
    WATCHERS.add(ws)
    leaving = False

    async def error(text):
        await ws.send_json({"type": "error", "msg": text})

    try:
        async for msg in ws:
            if msg.type != WSMsgType.TEXT:
                continue
            try:
                data = msg.json()
            except ValueError:
                continue
            if not isinstance(data, dict):
                continue
            kind = data.get("type")

            if me is None:
                token = str(data.get("token") or "")[:64] or None
                if kind == "create":
                    room = new_room(data.get("game"))
                elif kind == "join":
                    code = str(data.get("code", "")).strip().upper()
                    room = ROOMS.get(code)
                    if room is None:
                        await ws.send_json({"type": "error", "msg": "Room not found – check the code.",
                                            "gone": code})
                        continue
                    back = room.seat_of(token)
                    if back:                                  # same device: straight back into its seat
                        old = room.reattach(back, ws)
                        me = back
                        WATCHERS.discard(ws)
                        if old is not None and old is not ws:
                            try:
                                await old.close()
                            except Exception:
                                pass
                        await ws.send_json({"type": "joined", "code": room.code, "you": me.id, "back": True})
                        continue
                    if len(room.players) >= room.game.max_players:
                        room = None
                        await error("Room is full.")
                        continue
                else:
                    continue
                me = room.add(clean_name(data.get("name"), room), ws, token)
                WATCHERS.discard(ws)
                if kind == "create" and data.get("resume"):
                    if not room.resume_match(me.id, str(data.get("resume"))):
                        await ws.send_json({"type": "error", "msg": "That saved game can't be resumed.", "bad_save": True})
                await ws.send_json({"type": "joined", "code": room.code, "you": me.id})
                continue

            is_host = me.id == room.host
            if kind == "input":
                if room.state == "match" and not me.waiting:
                    room.game.input(me.id, data)
            elif kind == "screen":
                # the browser tells us the shape of its board space (games like Space Wars use it)
                try:
                    me.aspect = min(3.0, max(0.3, float(data.get("aspect"))))
                except (TypeError, ValueError):
                    pass
            elif kind == "quit":
                room.quit_match(me)
            elif kind == "leave":
                leaving = True
                break
            elif kind == "visibility" and is_host:
                room.public = bool(data.get("public"))
                room.dirty = True
            elif kind == "admit" and is_host:
                room.admit(data.get("pid"), data.get("action"))
            elif is_host and room.state == "lobby":
                if kind == "setting":
                    if room.game.set_setting(data.get("key"), data.get("value")):
                        room.dirty = True
                elif kind == "game" and data.get("id") in GAMES and data["id"] != room.game_id:
                    room.set_game(data["id"])
                elif kind == "start":
                    room.start_match()
    finally:
        WATCHERS.discard(ws)
        if room and me:
            if leaving:
                room.remove(me.id)
            else:
                room.drop(me.id, ws)          # seat kept for AWAY_GRACE; run() closes the room when empty
            room.dirty = True
    return ws


def lan_ip():
    """Best guess of this PC's address on the local network."""
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(("10.255.255.255", 1))   # no packet is actually sent
        return s.getsockname()[0]
    except OSError:
        return "127.0.0.1"
    finally:
        s.close()


async def serve(port):
    app = web.Application(middlewares=[no_stale_files])
    app.router.add_get("/", index)
    app.router.add_get("/ws", ws_handler)
    app.router.add_static("/static", STATIC)
    runner = web.AppRunner(app)
    await runner.setup()
    site = web.TCPSite(runner, "0.0.0.0", port)
    try:
        await site.start()
    except OSError:
        print(f"PORT_IN_USE: port {port} is already in use", flush=True)
        await runner.cleanup()
        sys.exit(1)
    announcer = asyncio.create_task(announce_rooms())   # kept referenced while the server runs
    # printed only once the port is really open (the launcher waits for this line)
    print("Snake server running", flush=True)
    print(f"  This PC : http://localhost:{port}", flush=True)
    print(f"  Phone   : http://{lan_ip()}:{port}   (same Wi-Fi)", flush=True)
    print("Ctrl+C to stop", flush=True)
    try:
        await asyncio.Event().wait()
    finally:
        await runner.cleanup()


def main():
    port = int(os.environ.get("PORT", 8000))   # Render sets PORT
    try:
        asyncio.run(serve(port))
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
