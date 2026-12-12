"""
Mastermind for the game room platform: crack the hidden code of four pegs.

Same interface as games/snake.py, plus snapshot_for(pid): the secret never leaves the
server until a player has finished (or, in Training, asks to see it).

* Levels: Easy – the code uses only black and white pegs (you work out the positions);
  Standard – six colours (red, blue, green, yellow, white, black), as on the 1970s board.
* After each guess: a black key peg for every peg of the right colour in the right place,
  a white key peg for every right colour in the wrong place.
* Everybody in the room races to crack the same code on their own board; fewest guesses
  wins, the quicker player breaks a tie. Alone you simply play against the code.
* Training: the secret can be shown on request (that player is then ranked after the
  others), and a coach checks every guess against the clues already on the board: was it
  still possible, which earlier guess rules it out, which pegs were already known to be
  wrong, and how many codes still fit.
* No sentences are sent: the coach's findings go out as codes and numbers and each
  browser words them in its player's language (English or Italian).

* Playing alone, the browser is handed a sealed save after every guess (games/sealed.py):
  the game can be resumed another day, even after the server restarted, and the secret
  inside stays unreadable.

Inputs: {"action": "guess", "code": [4 colour indices]}   {"action": "reveal"}
        {"action": "ready"}  (skip the pause at the end)
"""

import itertools
import math
import random
import time

from .sealed import seal, unseal

COUNTDOWN = 1.5
END_PAUSE = 8.0                # the finished boards stay on screen this long (Ready skips it)
PEGS = 4
MAX_PLAYERS = 6

COLOURS = {
    "easy": ["black", "white"],
    "standard": ["red", "blue", "green", "yellow", "white", "black"],
}


def feedback(secret, guess):
    """[black, white]: right colour right place / right colour wrong place."""
    black = sum(a == b for a, b in zip(secret, guess))
    common = sum(min(secret.count(c), guess.count(c)) for c in set(guess))
    return [black, common - black]


class Board:
    def __init__(self, pid, name, color):
        self.pid = pid
        self.name = name
        self.color = color
        self.rows = []             # [{"g": guess, "fb": [b, w], "an": coach analysis}]
        self.solved = False
        self.done = False          # solved or out of rows
        self.started = 0.0
        self.took = None           # seconds to finish
        self.peeked = False        # Training: asked to see the secret
        self.left = False


class MastermindGame:
    id = "mastermind"
    name = "Mastermind"
    max_players = MAX_PLAYERS
    SETTINGS = [
        {"key": "level", "label": "Level", "default": "standard",
         "options": [["easy", "Easy – black & white"], ["standard", "Standard – 6 colours"]],
         "hints": {"easy": "The code uses only black and white pegs: you work out the positions (16 possible codes).",
                   "standard": "The classic game: 4 pegs from 6 colours (1,296 possible codes)."},
         "i18n": {"it": {"label": "Livello", "options": {"easy": "Facile – bianco e nero", "standard": "Standard – 6 colori"},
                         "hints": {"easy": "Il codice usa solo pioli bianchi e neri: devi trovare le posizioni (16 codici possibili).",
                                   "standard": "Il gioco classico: 4 pioli tra 6 colori (1.296 codici possibili)."}}}},
        {"key": "repeats", "label": "Repeated colours", "default": "yes", "show_if": {"level": "standard"},
         "options": [["yes", "Allowed"], ["no", "Not allowed"]],
         "hints": {"yes": "A colour can appear more than once in the code, as in the original game.",
                   "no": "Four different colours: easier to start with (360 possible codes)."},
         "i18n": {"it": {"label": "Colori ripetuti", "options": {"yes": "Ammessi", "no": "Non ammessi"},
                         "hints": {"yes": "Un colore può comparire più volte nel codice, come nel gioco originale.",
                                   "no": "Quattro colori diversi: più facile per cominciare (360 codici possibili)."}}}},
        {"key": "rows", "label": "Guesses", "default": 10,
         "options": [[8, "8"], [10, "10"], [12, "12"]],
         "hints": {8: "Rows on the board: crack the code before they run out."},
         "i18n": {"it": {"label": "Tentativi",
                         "hints": {8: "Righe sul tabellone: scopri il codice prima che finiscano."}}}},
        {"key": "mode", "label": "Mode", "default": "training",
         "options": [["normal", "Normal"], ["training", "Training"]],
         "hints": {"normal": "The real game: the code stays hidden until you crack it or run out of guesses.",
                   "training": "A coach beside the board tells you when a guess was already ruled out by earlier "
                               "clues and how many codes still fit. You can also peek at the secret."},
         "i18n": {"it": {"label": "Modalità", "options": {"normal": "Normale", "training": "Allenamento"},
                         "hints": {"normal": "Il gioco vero: il codice resta nascosto finché non lo scopri o finisci i tentativi.",
                                   "training": "Un allenatore accanto al tabellone ti avvisa quando un tentativo era già escluso "
                                               "dagli indizi precedenti e quanti codici restano possibili. Puoi anche sbirciare il codice."}}}},
    ]

    def __init__(self, room):
        self.room = room
        self.settings = {s["key"]: s["default"] for s in self.SETTINGS}
        self.running = False
        self.results = None
        self.boards = []
        self.secret = []
        self.phase = "idle"        # idle | countdown | playing | over
        self.next_at = 0.0
        self.ready = set()
        self.poke = False
        self.last_sec = None
        self.ev = {"guess": 0, "solved": 0, "fail": 0}
        self.all_codes = []

    # ------------------------------------------------ settings
    def set_setting(self, key, value):
        for s in self.SETTINGS:
            if s["key"] == key and value in [o[0] for o in s["options"]]:
                self.settings[key] = value
                return True
        return False

    @property
    def colours(self):
        return COLOURS[self.settings["level"]]

    @property
    def repeats(self):
        return self.settings["level"] == "easy" or self.settings["repeats"] == "yes"

    @property
    def training(self):
        return self.settings["mode"] == "training"

    def tick(self):
        return 0.1 if self.running else 0.5

    # ------------------------------------------------ match flow
    def make_codes(self):
        n = len(self.colours)
        if self.repeats:
            self.all_codes = [list(c) for c in itertools.product(range(n), repeat=PEGS)]
        else:
            self.all_codes = [list(c) for c in itertools.permutations(range(n), PEGS)]

    def start(self, pids):
        n = len(self.colours)
        self.make_codes()
        self.secret = [random.randrange(n) for _ in range(PEGS)] if self.repeats else random.sample(range(n), PEGS)
        self.boards = []
        for pid in pids:
            p = self.room.players.get(pid)
            self.boards.append(Board(pid, p.name if p else "?", p.color if p else "#fff"))
        self.results = None
        self.ready = set()
        self.running = True
        self.phase = "countdown"
        self.next_at = time.monotonic() + COUNTDOWN

    # ------------------------------------------------ saving and resuming (playing alone)
    def save_blob(self, b):
        return seal({"v": 1, "game": self.id, "settings": self.settings, "secret": self.secret,
                     "rows": [r["g"] for r in b.rows], "peeked": b.peeked,
                     "elapsed": round(time.monotonic() - b.started, 1)})

    def restore(self, pid, blob):
        data = unseal(blob)
        if not isinstance(data, dict) or data.get("v") != 1 or data.get("game") != self.id:
            return False
        for k, v in (data.get("settings") or {}).items():
            self.set_setting(k, v)
        self.make_codes()
        n = len(self.colours)
        secret = data.get("secret")
        if not (isinstance(secret, list) and len(secret) == PEGS and all(isinstance(c, int) and 0 <= c < n for c in secret)):
            return False
        self.start([pid])
        self.secret = secret
        b = self.boards[0]
        b.peeked = bool(data.get("peeked"))
        now = time.monotonic()
        b.started = now - max(0.0, float(data.get("elapsed") or 0))
        self.phase = "playing"
        for g in data.get("rows") or []:                 # replay the guesses: key pegs and the coach again
            if len(b.rows) >= self.settings["rows"] or b.done:
                break
            if isinstance(g, list) and len(g) == PEGS and all(isinstance(c, int) and 0 <= c < n for c in g):
                self.place(b, g, now)
        b.started = now - max(0.0, float(data.get("elapsed") or 0))
        return True

    def update(self, now):
        if not self.running:
            return False
        changed = False
        if self.poke:
            self.poke = False
            changed = True
        if self.phase == "countdown" and now >= self.next_at:
            self.phase = "playing"
            for b in self.boards:
                b.started = now
            return True
        if self.phase == "playing" and all(b.done or b.left for b in self.boards):
            self.phase = "over"
            self.next_at = now + END_PAUSE
            self.ready = set()
            return True
        if self.phase == "over":
            waiting = [b for b in self.boards if not b.left and b.pid not in self.ready]
            if now >= self.next_at or not waiting:
                self.finish()
                return True
            sec = math.ceil(self.next_at - now)
            if sec != self.last_sec:
                self.last_sec = sec
                changed = True
        return changed

    def finish(self):
        self.running = False
        self.phase = "over"
        # solved first (fewest guesses, then quickest), honest players before those who peeked
        def key(b):
            return (b.left, not b.solved, b.peeked, len(b.rows) if b.solved else 99, b.took or 1e9)
        order = sorted(self.boards, key=key)
        top = order[0] if order else None
        alone = len(self.boards) == 1
        if top and top.solved:
            n = len(top.rows)
            if alone:
                title = f"Cracked in {n} guess{'es' if n > 1 else ''}!"
                title_it = f"Codice scoperto in {n} tentativ{'i' if n > 1 else 'o'}!"
            else:
                title = f"{top.name} wins – cracked in {n}"
                title_it = f"Vince {top.name} – scoperto in {n}"
        else:
            title, title_it = "Nobody cracked the code", "Nessuno ha scoperto il codice"
            if alone:
                title, title_it = "The code wasn't cracked", "Codice non scoperto"

        def score(b):
            if b.solved:
                return f"{len(b.rows)}{' 👁' if b.peeked else ''} ✓"
            return "✗"
        self.results = {
            "title": title,
            "titles": {"it": title_it},
            "winner": top.pid if top and top.solved else None,
            "ranking": [{"id": b.pid, "score": score(b)} for b in order],
        }

    # ------------------------------------------------ the coach
    def consistent(self, code, rows):
        return all(feedback(code, r["g"]) == r["fb"] for r in rows)

    def analyse(self, guess, earlier):
        """What the coach knows about a guess, from the clues before it (never from the secret)."""
        before = [c for c in self.all_codes if self.consistent(c, earlier)]
        an = {"ok": guess in before, "before": len(before)}
        if an["ok"]:
            return an
        # the same code tried before
        for j, r in enumerate(earlier):
            if r["g"] == guess:
                an["repeat"] = j
                break
        # earlier guesses that rule it out: had this been the code, they would have scored differently
        an["conflicts"] = [{"row": j, "would": feedback(guess, r["g"]), "got": r["fb"]}
                           for j, r in enumerate(earlier) if feedback(guess, r["g"]) != r["fb"]][:3]
        # colours known to be missing: a guess with no key pegs at all, or no possible code has them
        gone = {}
        for c in set(guess):
            proof = next((j for j, r in enumerate(earlier) if c in r["g"] and r["fb"] == [0, 0]), None)
            if proof is not None:
                gone[c] = proof
            elif before and not any(c in code for code in before):
                gone[c] = -1
        an["gone"] = [[c, j] for c, j in gone.items()]
        # pegs in a place no possible code allows (colour not already reported as missing)
        an["spots"] = [[p, guess[p]] for p in range(PEGS)
                       if guess[p] not in gone and before and all(code[p] != guess[p] for code in before)]
        # a peg left out that every possible code has in that place (e.g. a black peg you had moved away)
        if before:
            an["keep"] = [[p, before[0][p]] for p in range(PEGS)
                          if all(code[p] == before[0][p] for code in before) and guess[p] != before[0][p]]
        return an

    # ------------------------------------------------ players
    def board_of(self, pid):
        return next((b for b in self.boards if b.pid == pid), None)

    def input(self, pid, data):
        b = self.board_of(pid)
        if not b or b.left:
            return
        action = data.get("action")
        if action == "ready" and self.phase == "over":
            self.ready.add(pid)
            self.poke = True
            return
        if action == "reveal" and self.training and self.phase in ("playing", "over"):
            if not b.done:
                b.peeked = True
            self.poke = True
            return
        if action != "guess" or self.phase != "playing" or b.done:
            return
        code = data.get("code")
        n = len(self.colours)
        if (not isinstance(code, list) or len(code) != PEGS
                or not all(isinstance(c, int) and 0 <= c < n for c in code)):
            return
        if not self.repeats and len(set(code)) < PEGS:
            return
        self.place(b, code, time.monotonic())
        self.ev["guess"] += 1
        self.poke = True

    def place(self, b, code, now):
        row = {"g": code, "fb": feedback(self.secret, code)}
        if self.training:
            row["an"] = self.analyse(code, b.rows)
            row["after"] = sum(1 for c in self.all_codes if self.consistent(c, b.rows + [row]))
        b.rows.append(row)
        if row["fb"][0] == PEGS:
            b.solved = b.done = True
            b.took = now - b.started
            self.ev["solved"] += 1
        elif len(b.rows) >= self.settings["rows"]:
            b.done = True
            b.took = now - b.started
            self.ev["fail"] += 1

    def quit(self, pid):
        b = self.board_of(pid)
        if b:
            b.left = True
            self.poke = True

    def remove(self, pid):
        self.quit(pid)

    def can_drop_in(self):
        return self.running and self.phase in ("countdown", "playing") and \
            len([b for b in self.boards if not b.left]) < MAX_PLAYERS

    def drop_in(self, pid):
        p = self.room.players.get(pid)
        b = Board(pid, p.name if p else "?", p.color if p else "#fff")
        b.started = time.monotonic()
        self.boards.append(b)
        self.poke = True

    # ------------------------------------------------ what the browsers get
    def snapshot(self):
        return self.snapshot_for(None)

    def snapshot_for(self, pid):
        now = time.monotonic()
        me = self.board_of(pid) if pid is not None else None
        show_secret = self.phase == "over" or (me is not None and (me.done or me.peeked))
        boards = []
        for b in self.boards:
            mine = b is me
            boards.append({
                "pid": b.pid, "name": b.name, "color": b.color, "left": b.left,
                "solved": b.solved, "done": b.done, "peeked": b.peeked, "n": len(b.rows),
                "took": round(b.took, 1) if b.took is not None else None,
                # other players' boards: only the key pegs, never their colours
                "rows": b.rows if (mine or self.phase == "over") else [{"fb": r["fb"]} for r in b.rows],
            })
        return {
            "phase": self.phase, "level": self.settings["level"], "mode": self.settings["mode"],
            "colours": self.colours, "repeats": self.repeats, "pegs": PEGS, "max_rows": self.settings["rows"],
            "total": len(self.all_codes),
            "secret": self.secret if show_secret else None,
            "me": next((i for i, b in enumerate(self.boards) if b is me), None),
            "boards": boards,
            "countdown": max(0, math.ceil(self.next_at - now)) if self.phase == "countdown" else 0,
            "pause_left": max(0, math.ceil(self.next_at - now)) if self.phase == "over" and self.running else None,
            "ready": [i for i, b in enumerate(self.boards) if b.pid in self.ready],
            "elapsed": round(now - me.started) if me and me.started and not me.done and self.phase == "playing" else None,
            "ev": dict(self.ev),
            # playing alone: a sealed save the browser keeps (None = nothing to keep, forget the old one)
            **({"save": self.save_blob(me) if self.phase == "playing" and not me.done else None,
                "save_info": {"guess": len(me.rows) + 1, "of": self.settings["rows"], "level": self.settings["level"],
                              "mode": self.settings["mode"]}}
               if me is not None and len(self.boards) == 1 else {}),
        }
