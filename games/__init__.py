"""
Catalog of games available in the game room.

To add a game: write games/<id>.py with a class following the interface
described in games/snake.py, add it to GAMES below, and add the browser
part as static/games/<id>.js.
"""

from .asteroids import AsteroidsGame
from .battlezone import BattlezoneGame
from .breakout import BreakoutGame
from .lander import LanderGame
from .mastermind import MastermindGame
from .poker import PokerGame
from .pong import PongGame
from .snake import SnakeGame
from .spacewars import SpaceWarsGame

GAMES = {g.id: g for g in (SnakeGame, SpaceWarsGame, AsteroidsGame, LanderGame, BattlezoneGame, PongGame, BreakoutGame, PokerGame, MastermindGame)}
DEFAULT_GAME = "snake"
