"""Build "Way Pixel", the game's original proportional bitmap interface face.

Every glyph below is drawn on a pixel grid: '#' is ink, '.' is paper. A glyph's
`asc` is the number of its rows that sit above the baseline; any remaining rows
hang below it. Capitals are nine pixels tall, lowercase six, descenders three.

The em is twelve pixels, so a CSS size of 12 or 24px draws each font pixel as
exactly one or two. At 18px it is one and a half: whole on a phone, which has two
or three screen pixels to a CSS one, but on a desktop every stroke was rounded for
itself, and letters came out blocky and unevenly spaced. As bitmap faces always
had, there is a second drawing for that size, `large` below, on a grid of its own.

The bold face is derived by inking each pixel's right neighbour, the classic
bitmap emboldening.

Four files are written. `way-pixel-*` hold the drawing on the twelve-pixel grid.
`way-pixel-desktop-*` hold both, and change to the larger one by their optical
size, which a browser sets from the font size; src/ui/fonts.css gives them only to
screens with one pixel to the CSS pixel.

    python3 tools/fonts/build_pixel_font.py

It needs nothing installed but Node, which compresses the files (woff2.mjs).
"""

from __future__ import annotations

import struct
import subprocess
from pathlib import Path

HERE = Path(__file__).resolve().parent
OUT = HERE.parents[1] / 'src' / 'ui' / 'fonts'

# name: (codepoints, asc, rows)
G: dict[str, tuple[str, int, str]] = {}


def glyph(chars: str, asc: int, rows: str) -> None:
    G[chars] = (chars, asc, rows)


CAP = 9
X = 6

# Capitals
glyph('A', CAP, '.###. #...# #...# #...# ##### #...# #...# #...# #...#')
glyph('B', CAP, '####. #...# #...# #...# ####. #...# #...# #...# ####.')
glyph('C', CAP, '.###. #...# #.... #.... #.... #.... #.... #...# .###.')
glyph('D', CAP, '####. #...# #...# #...# #...# #...# #...# #...# ####.')
glyph('E', CAP, '##### #.... #.... #.... ####. #.... #.... #.... #####')
glyph('F', CAP, '##### #.... #.... #.... ####. #.... #.... #.... #....')
glyph('G', CAP, '.###. #...# #.... #.... #.### #...# #...# #...# .###.')
glyph('H', CAP, '#...# #...# #...# #...# ##### #...# #...# #...# #...#')
glyph('I', CAP, '### .#. .#. .#. .#. .#. .#. .#. ###')
glyph('J', CAP, '....# ....# ....# ....# ....# ....# #...# #...# .###.')
glyph('K', CAP, '#...# #...# #..#. #.#.. ##... #.#.. #..#. #...# #...#')
glyph('L', CAP, '#... #... #... #... #... #... #... #... ####')
glyph('M', CAP, '#.....# ##...## #.#.#.# #..#..# #.....# #.....# #.....# #.....# #.....#')
glyph('N', CAP, '#...# ##..# ##..# #.#.# #.#.# #..## #..## #...# #...#')
glyph('O', CAP, '.###. #...# #...# #...# #...# #...# #...# #...# .###.')
glyph('P', CAP, '####. #...# #...# #...# ####. #.... #.... #.... #....')
glyph('Q', CAP, '.###. #...# #...# #...# #...# #...# #...# #..#. .##.# ....#')
glyph('R', CAP, '####. #...# #...# #...# ####. #.#.. #..#. #...# #...#')
glyph('S', CAP, '.###. #...# #.... #.... .###. ....# ....# #...# .###.')
glyph('T', CAP, '##### ..#.. ..#.. ..#.. ..#.. ..#.. ..#.. ..#.. ..#..')
glyph('U', CAP, '#...# #...# #...# #...# #...# #...# #...# #...# .###.')
glyph('V', CAP, '#...# #...# #...# #...# #...# .#.#. .#.#. .#.#. ..#..')
glyph('W', CAP, '#.....# #.....# #.....# #.....# #..#..# #..#..# #.#.#.# ##...## #.....#')
glyph('X', CAP, '#...# #...# .#.#. .#.#. ..#.. .#.#. .#.#. #...# #...#')
glyph('Y', CAP, '#...# #...# .#.#. .#.#. ..#.. ..#.. ..#.. ..#.. ..#..')
glyph('Z', CAP, '##### ....# ...#. ...#. ..#.. .#... .#... #.... #####')

# Lowercase
glyph('a', X, '.###. ....# .#### #...# #...# .####')
glyph('b', CAP, '#.... #.... #.... ####. #...# #...# #...# #...# ####.')
glyph('c', X, '.### #... #... #... #... .###')
glyph('d', CAP, '....# ....# ....# .#### #...# #...# #...# #...# .####')
glyph('e', X, '.###. #...# ##### #.... #.... .###.')
glyph('f', CAP, '..## .#.. .#.. #### .#.. .#.. .#.. .#.. .#..')
glyph('g', X, '.#### #...# #...# #...# #...# .#### ....# ....# .###.')
glyph('h', CAP, '#.... #.... #.... ####. #...# #...# #...# #...# #...#')
glyph('i', CAP, '. # . # # # # # #')
glyph('j', CAP, '... ..# ... ..# ..# ..# ..# ..# ..# ..# ..# ##.')
glyph('k', CAP, '#... #... #... #..# #.#. ##.. #.#. #..# #..#')
glyph('l', CAP, '# # # # # # # # #')
glyph('m', X, '###.##. #..#..# #..#..# #..#..# #..#..# #..#..#')
glyph('n', X, '####. #...# #...# #...# #...# #...#')
glyph('o', X, '.###. #...# #...# #...# #...# .###.')
glyph('p', X, '####. #...# #...# #...# #...# ####. #.... #.... #....')
glyph('q', X, '.#### #...# #...# #...# #...# .#### ....# ....# ....#')
glyph('r', X, '#.## ##.. #... #... #... #...')
glyph('s', X, '.#### #.... #.... .###. ....# ####.')
glyph('t', 8, '.#.. .#.. #### .#.. .#.. .#.. .#.. ..##')
glyph('u', X, '#...# #...# #...# #...# #...# .####')
glyph('v', X, '#...# #...# #...# .#.#. .#.#. ..#..')
glyph('w', X, '#.....# #.....# #..#..# #..#..# #.#.#.# .#...#.')
glyph('x', X, '#...# .#.#. ..#.. ..#.. .#.#. #...#')
glyph('y', X, '#...# #...# #...# #...# #...# .#### ....# ....# .###.')
glyph('z', X, '##### ...#. ..#.. .#... #.... #####')

# Figures
glyph('0', CAP, '.###. #...# #...# #..## #.#.# ##..# #...# #...# .###.')
glyph('1', CAP, '.#. ##. .#. .#. .#. .#. .#. .#. ###')
glyph('2', CAP, '.###. #...# ....# ....# ...#. ..#.. .#... #.... #####')
glyph('3', CAP, '.###. #...# ....# ....# ..##. ....# ....# #...# .###.')
glyph('4', CAP, '...#. ..##. .#.#. #..#. #..#. ##### ...#. ...#. ...#.')
glyph('5', CAP, '##### #.... #.... ####. ....# ....# ....# #...# .###.')
glyph('6', CAP, '.###. #...# #.... #.... ####. #...# #...# #...# .###.')
glyph('7', CAP, '##### ....# ....# ...#. ...#. ..#.. ..#.. ..#.. ..#..')
glyph('8', CAP, '.###. #...# #...# #...# .###. #...# #...# #...# .###.')
glyph('9', CAP, '.###. #...# #...# #...# .#### ....# ....# #...# .###.')

# Punctuation and symbols
glyph('!', CAP, '# # # # # # # . #')
glyph('"', CAP, '#.# #.# #.#')
glyph('#', 8, '.#.#. .#.#. ##### .#.#. .#.#. ##### .#.#. .#.#.')
glyph('$', CAP, '..#.. .#### #.#.. #.#.. .###. ..#.# ..#.# ####. ..#..')
glyph('%', CAP, '.#...# #.#..# .#..#. ...#.. ..#... .#..#. #..#.# #...#. ......')
glyph('&', CAP, '.##.. #..#. #..#. .##.. .#... #.#.# #..#. #..#. .##.#')
glyph("'", CAP, '# # #')
glyph('(', CAP, '.# #. #. #. #. #. #. #. .#')
glyph(')', CAP, '#. .# .# .# .# .# .# .# #.')
glyph('*', 8, '..#.. #.#.# .###. #.#.# ..#..')
glyph('+', 6, '..#.. ..#.. ##### ..#.. ..#..')
glyph(',', 1, '.# .# #.')
glyph('-', 4, '####')
glyph('.', 1, '#')
glyph('/', CAP, '....# ...#. ...#. ..#.. ..#.. ..#.. .#... .#... #....')
glyph(':', X - 1, '# . . . #')
glyph(';', X - 1, '.# .. .. .. .# .# #.')
glyph('<', 7, '...# ..#. .#.. #... .#.. ..#. ...#')
glyph('=', 5, '#### .... ####')
glyph('>', 7, '#... .#.. ..#. ...# ..#. .#.. #...')
glyph('?', CAP, '.###. #...# ....# ....# ...#. ..#.. ..#.. ..... ..#..')
glyph('@', CAP, '.####. #....# #.##.# #.#.## #.#.## #..#.# #..... #....# .####.')
glyph('[', CAP, '## #. #. #. #. #. #. #. ##')
glyph('\\', CAP, '#.... .#... .#... ..#.. ..#.. ..#.. ...#. ...#. ....#')
glyph(']', CAP, '## .# .# .# .# .# .# .# ##')
glyph('^', CAP, '..#.. .#.#. #...#')
glyph('_', 0, '#####')
glyph('`', CAP, '#. .#')
glyph('{', CAP, '..# .#. .#. .#. #.. .#. .#. .#. ..#')
glyph('|', CAP, '# # # # # # # # # # # #')
glyph('}', CAP, '#.. .#. .#. .#. ..# .#. .#. .#. #..')
glyph('~', 5, '.##.# #.##.')

# Typography used by the game's text
glyph('·', 5, '## ##')  # middle dot
glyph('‘', CAP, '.# #. ##')
glyph('’', CAP, '## .# #.')
glyph('\u201c', CAP, '.#..# #..#. ##.##')  # left double quote
glyph('\u201d', CAP, '##.## .#..# #..#.')  # right double quote
glyph('–', 4, '#####')
glyph('—', 4, '#########')
glyph('…', 1, '#.#.#')
glyph('×', 6, '#...# .#.#. ..#.. .#.#. #...#')
glyph('′', CAP, '# # #')
glyph('″', CAP, '#.# #.# #.#')
glyph('←', 6, '..#.... .##.... ####### .##.... ..#....')
glyph('→', 6, '....#.. ....##. ####### ....##. ....#..')
glyph('↑', 8, '..#.. .###. #.#.# ..#.. ..#.. ..#.. ..#.. ..#..')
glyph('↓', 8, '..#.. ..#.. ..#.. ..#.. ..#.. #.#.# .###. ..#..')
# Marks: a closed and an open fold (the browser's own marks for a disclosure), a shut one, a tick
# and the note beside the tune that is playing.
glyph('▸', 7, '#... ##.. ###. #### ###. ##.. #...')
glyph('▾', 5, '####### .#####. ..###.. ...#...')
glyph('▴', 5, '...#... ..###.. .#####. #######')
glyph('✓', 7, '......# .....## #...##. ##.##.. .###... ..#....')
glyph('♪', CAP, '...#.. ...##. ...#.# ...#.# ...#.. .###.. ####.. ####.. .##...')

# Emboldening inks each pixel's right neighbour, which closes a one-pixel gap between marks:
# the ellipsis would become a bar and the double prime a block. These are drawn for the bold
# face as its own marks would stand side by side: three bold periods, two bold primes.
BOLD = {
    '…': '##.##.##',
    '″': '##.## ##.## ##.##',
    # The fold marks are solid already and keep their width beside a bold label.
    '▾': '####### .#####. ..###.. ...#...',
    '▴': '...#... ..###.. .#####. #######',
}

# The drawing for 18px, on an 18-pixel em: capitals fourteen tall, lowercase ten, descenders
# four. Letters are pen strokes rather than grids: points are where the pen's lower left corner
# stands, across from the glyph's edge and up from the baseline, and the pen is two pixels wide
# (three in bold) and two tall. Strokes are parted by ';', and '~6' draws each one again mirrored
# about a span of six. The number is the advance, a whole number of pixels.
LARGE: dict[str, tuple[int, str]] = {}
LARGE_BOLD: dict[str, tuple[int, str]] = {}


def large(char: str, advance: int, strokes: str) -> None:
    LARGE[char] = (advance, strokes)


def large_bold(char: str, advance: int, strokes: str) -> None:
    LARGE_BOLD[char] = (advance, strokes)


# Capitals
large('A', 10, '0,0 0,11;1,12 5,12;6,11 6,0;0,6 6,6')
large('B', 10, '0,0 0,12;0,12 5,12;6,11 6,7;0,6 5,6;6,5 6,1;5,0 0,0')
large('C', 10, '6,10 6,11;5,12 1,12;0,11 0,1;1,0 5,0;6,1 6,2')
large('D', 10, '0,0 0,12;0,12 5,12;6,11 6,1;5,0 0,0')
large('E', 9, '5,12 0,12;0,12 0,0;0,0 5,0;0,6 4,6')
large('F', 9, '5,12 0,12;0,12 0,0;0,6 4,6')
large('G', 10, '6,10 6,11;5,12 1,12;0,11 0,1;1,0 5,0;6,1 6,6;6,6 4,6')
large('H', 10, '0,0 0,12;6,0 6,12;0,6 6,6')
large('I', 6, '0,12 2,12;1,12 1,0;0,0 2,0')
large('J', 9, '5,12 5,1;4,0 1,0;0,1 0,2')
large('K', 10, '0,0 0,12;6,12 1,7;0,6 1,6;1,6 6,0')
large('L', 8, '0,12 0,0;0,0 4,0')
large('M', 12, '~8 0,0 0,12;0,11 4,6')
large('N', 10, '0,0 0,12;6,0 6,12;0,11 6,1')
large('O', 10, '1,0 5,0;6,1 6,11;5,12 1,12;0,11 0,1')
large('P', 10, '0,0 0,12;0,12 5,12;6,11 6,7;5,6 0,6')
large('Q', 10, '1,0 5,0;6,1 6,11;5,12 1,12;0,11 0,1;3,3 6,0;6,-1')
large('R', 10, '0,0 0,12;0,12 5,12;6,11 6,7;5,6 0,6;2,6 6,1;6,1 6,0')
large('S', 10, '6,10 6,11;5,12 1,12;0,11 0,7;1,6 5,6;6,5 6,1;5,0 1,0;0,1 0,2')
large('T', 9, '0,12 6,12;3,12 3,0')
large('U', 10, '0,12 0,1;1,0 5,0;6,1 6,12')
large('V', 9, '~6 0,12 0,8 3,0')
large('W', 12, '~8 0,12 0,2 1,0;1,0 2,0;3,1 4,4;4,4 4,8')
large('X', 9, '~6 0,12 0,11 3,6 0,1 0,0')
large('Y', 9, '~6 0,12 0,10 3,6;3,6 3,0')
large('Z', 9, '0,12 6,12;6,11 0,1;0,0 6,0')

# Lowercase
large('a', 9, '1,8 4,8;5,7 5,0;5,4 1,4;0,3 0,1;1,0 5,0')
large('b', 9, '0,12 0,0;0,8 4,8;5,7 5,1;4,0 0,0')
large('c', 8, '4,8 1,8;0,7 0,1;1,0 4,0')
large('d', 9, '5,12 5,0;5,8 1,8;0,7 0,1;1,0 5,0')
large('e', 9, '0,4 5,4;5,4 5,7;4,8 1,8;0,7 0,1;1,0 4,0')
large('f', 7, '4,12 2,12;1,11 1,0;0,8 4,8')
large('g', 9, '5,8 1,8;0,7 0,1;1,0 5,0;5,8 5,-3;4,-4 1,-4')
large('h', 9, '0,12 0,0;0,8 4,8;5,7 5,0')
large('i', 4, '0,8 0,0;0,12')
large('j', 6, '2,8 2,-3;1,-4 0,-4;2,12')
large('k', 8, '0,12 0,0;4,8 1,5;1,4 5,0;0,4 1,4')
large('l', 4, '0,12 0,0')
large('m', 12, '0,8 0,0;0,8 7,8;8,7 8,0;4,8 4,0')
large('n', 9, '0,8 0,0;0,8 4,8;5,7 5,0')
large('o', 9, '1,0 4,0;5,1 5,7;4,8 1,8;0,7 0,1')
large('p', 9, '0,8 0,-4;0,8 4,8;5,7 5,1;4,0 0,0')
large('q', 9, '5,8 5,-4;5,8 1,8;0,7 0,1;1,0 5,0')
large('r', 7, '0,8 0,0;1,7 2,8;2,8 4,8')
large('s', 9, '5,8 1,8;0,7 0,5;1,4 4,4;5,3 5,1;4,0 0,0')
large('t', 7, '1,11 1,1;0,8 4,8;2,0 4,0')
large('u', 9, '0,8 0,1;1,0 5,0;5,8 5,0')
large('v', 9, '~6 0,8 0,6 3,0')
large('w', 12, '~8 0,8 0,2 1,0;1,0 2,0;3,1 4,3;4,3 4,6')
large('x', 9, '~6 0,8 0,7 3,4 0,1 0,0')
large('y', 9, '0,8 0,1;1,0 5,0;5,8 5,-3;4,-4 1,-4')
large('z', 9, '0,8 5,8;5,7 0,1;0,0 5,0')

# Figures
large('0', 9, '1,0 4,0;5,1 5,11;4,12 1,12;0,11 0,1')
large('1', 8, '0,10 2,12;2,12 2,0;0,0 4,0')
large('2', 9, '0,10 0,11;1,12 4,12;5,11 5,7;5,7 0,1;0,0 5,0')
large('3', 9, '0,10 0,11;1,12 4,12;5,11 5,7;2,6 4,6;5,5 5,1;4,0 1,0;0,1 0,2')
large('4', 9, '4,12 4,0;3,11 0,5;0,4 5,4')
large('5', 9, '5,12 0,12;0,12 0,7;0,7 4,7;5,6 5,1;4,0 1,0;0,1 0,2')
large('6', 9, '5,10 5,11;4,12 1,12;0,11 0,1;1,0 4,0;5,1 5,6;4,7 0,7')
large('7', 9, '0,12 5,12;5,11 5,9 2,3 2,0')
large('8', 9, '1,12 4,12;5,11 5,7;0,11 0,7;1,6 4,6;0,5 0,1;5,5 5,1;1,0 4,0')
large('9', 9, '5,1 5,11;4,12 1,12;0,11 0,6;1,5 5,5;4,0 1,0;0,1 0,2')

# Punctuation and symbols
large('!', 4, '0,12 0,4;0,0')
large('"', 7, '0,12 0,9;3,12 3,9')
large('#', 11, '2,0 2,10;6,0 6,10;0,3 8,3;0,7 8,7')
large('$', 10, '6,10 6,11;5,12 1,12;0,11 0,7;1,6 5,6;6,5 6,1;5,0 1,0;0,1 0,2;3,13;3,-1')
large('%', 12, '0,9 3,9 3,12 0,12 0,9;8,12 1,0;6,0 9,0 9,3 6,3 6,0')
large('&', 11, '7,0 1,8;1,8 1,11;2,12 3,12;4,11 4,9;4,9 0,4;0,4 0,1;1,0 4,0;4,0 7,5')
large("'", 4, '0,12 0,9')
large('(', 6, '2,12 0,10 0,2 2,0')
large(')', 6, '0,12 2,10 2,2 0,0')
large('*', 9, '3,12 3,6;0,11 6,7;6,11 0,7')
large('+', 10, '0,5 6,5;3,8 3,2')
large(',', 5, '1,0 1,-1 0,-3')
large('-', 8, '0,5 4,5')
large('.', 4, '0,0')
large('/', 8, '0,0 5,12')
large(':', 4, '0,0;0,7')
large(';', 5, '1,7;1,0 1,-1 0,-3')
large('<', 8, '4,9 0,5 4,1')
large('=', 9, '0,7 5,7;0,3 5,3')
large('>', 8, '0,9 4,5 0,1')
large('?', 9, '0,10 0,11;1,12 4,12;5,11 5,8 2,5 2,4;2,0')
large('@', 14, '9,0 2,0;1,1 0,2 0,10 1,11 2,12 8,12 9,11 10,10 10,4;9,3 8,3;7,4 7,8;7,8 4,8;3,7 3,4;4,3 6,3')
large('[', 6, '2,12 0,12 0,0 2,0')
large('\\', 8, '5,0 0,12')
large(']', 6, '0,12 2,12 2,0 0,0')
large('^', 9, '0,9 3,12 6,9')
large('_', 9, '0,-2 7,-2')
large('`', 5, '0,12 1,10')
large('{', 6, '3,12 2,12 1,11 1,8 0,6 1,4 1,1 2,0 3,0')
large('|', 4, '0,12 0,-4')
large('}', 6, '0,12 1,12 2,11 2,8 3,6 2,4 2,1 1,0 0,0')
large('~', 10, '0,4 1,5 2,5 4,4 5,4 6,5')

# Typography used by the game's text
large('·', 5, '0,5 1,5;0,6 1,6')
large('‘', 5, '1,12;0,10;0,9 1,9')
large('’', 5, '0,12 1,12;1,11;0,9')
large('\u201c', 9, '1,12;0,10;0,9 1,9;5,12;4,10;4,9 5,9')
large('\u201d', 9, '0,12 1,12;1,11;0,9;4,12 5,12;5,11;4,9')
large('–', 9, '0,5 6,5')
large('—', 15, '0,5 12,5')
large('…', 12, '0,0;4,0;8,0')
large('×', 9, '0,8 6,2;6,8 0,2')
large('′', 4, '0,12 0,9')
large('″', 7, '0,12 0,9;3,12 3,9')
large('←', 11, '0,5 8,5;0,5 3,8;0,5 3,2')
large('→', 11, '0,5 8,5;8,5 5,8;8,5 5,2')
large('↑', 9, '3,0 3,11;3,11 0,8;3,11 6,8')
large('↓', 9, '3,0 3,11;3,0 0,3;3,0 6,3')
large('✓', 12, '0,4 3,1;3,1 8,8')
large('♪', 11, '5,2 5,12;5,12 8,9;8,9 8,8;1,0 3,0;0,1 4,1;0,2 4,2;1,3 4,3')

# In bold a letter's middle strokes would close up, and marks beside each other touch.
large_bold('m', 15, '0,8 0,0;0,8 9,8;10,7 10,0;5,8 5,0')
large_bold('w', 15, '~10 0,8 0,2 1,0;1,0 3,0;4,1 5,3;5,3 5,6')
large_bold('M', 15, '~10 0,0 0,12;0,11 5,6')
large_bold('W', 15, '~10 0,12 0,2 1,0;1,0 3,0;4,1 5,4;5,4 5,8')
large_bold('"', 9, '0,12 0,9;4,12 4,9')
large_bold('%', 14, '0,9 0,12;4,9 4,12;0,12 4,12;0,9 4,9;9,12 1,0;6,0 6,3;10,0 10,3;6,0 10,0;6,3 10,3')
large_bold('\u201c', 12, '1,12;0,10;0,9 1,9;6,12;5,10;5,9 6,9')
large_bold('\u201d', 12, '0,12 1,12;1,11;0,9;5,12 6,12;6,11;5,9')
large_bold('″', 9, '0,12 0,9;4,12 4,9')
large_bold('…', 15, '0,0;5,0;10,0')

# The fold marks are solid shapes: the advance, the row they start under, and their grid.
LARGE_MARKS = {
    '▸': (8, 11, '#..... ##.... ####.. #####. ###### ###### #####. ####.. ##.... #.....'),
    '▾': (12, 8, '########## .########. ..######.. ...####... ....##....'),
    '▴': (12, 8, '....##.... ...####... ..######.. .########. ##########'),
}

SPACE_ADVANCE = 4  # pixels, including spacing
NARROW_ADVANCE = 3  # the unbreaking space a clock sets before AM and PM
SPACES = {' ': SPACE_ADVANCE, '\u00a0': SPACE_ADVANCE, '\u202f': NARROW_ADVANCE}

# The size the larger drawing is for, and how far either side of it a browser may ask.
LARGE_SIZE = 18
LARGE_REACH = 0.5
SIZE_RANGE = (12, 36)

Cell = tuple[int, int]
Rect = tuple[int, int, int, int]


def bitmap(rows: str) -> list[str]:
    lines = rows.split()
    width = max(len(line) for line in lines)
    assert all(len(line) == width for line in lines), rows
    return lines


def embolden(lines: list[str]) -> list[str]:
    out = []
    for line in lines:
        cells = list(line + '.')
        for i, ch in enumerate(line):
            if ch == '#':
                cells[i + 1] = '#'
        out.append(''.join(cells))
    return out


def inked(lines: list[str], asc: int) -> set[Cell]:
    return {(x, asc - 1 - r) for r, line in enumerate(lines) for x, ch in enumerate(line) if ch == '#'}


def stroke(start: Cell, end: Cell) -> list[Cell]:
    """Every place the pen stands between two points, halves rounded up."""
    (x0, y0), (x1, y1) = start, end
    n = max(abs(x1 - x0), abs(y1 - y0)) or 1
    up = lambda value: (2 * value + n) // (2 * n)  # noqa: E731
    return [(up(x0 * (n - i) + x1 * i), up(y0 * (n - i) + y1 * i)) for i in range(n + 1)]


def penned(strokes: str, pen: int) -> set[Cell]:
    span = None
    if strokes.startswith('~'):
        mirror, strokes = strokes.split(' ', 1)
        span = int(mirror[1:])
    cells: set[Cell] = set()
    for line in strokes.split(';'):
        points = [tuple(map(int, point.split(','))) for point in line.split()]
        for start, end in list(zip(points, points[1:])) or [(points[0], points[0])]:
            for x, y in stroke(start, end):
                for at in (x,) if span is None else (x, span - x):
                    cells |= {(at + dx, y + dy) for dx in range(pen) for dy in range(2)}
    return cells


def drawn_large(char: str, bold: bool) -> tuple[int, set[Cell]]:
    if char in LARGE_MARKS:
        advance, asc, rows = LARGE_MARKS[char]
        lines = bitmap(rows)
        # As in the smaller drawing, only the closed fold grows heavier.
        if bold and char == '▸':
            return advance + 1, inked(embolden(lines), asc)
        return advance, inked(lines, asc)
    if bold and char in LARGE_BOLD:
        advance, strokes = LARGE_BOLD[char]
        return advance, penned(strokes, 3)
    advance, strokes = LARGE[char]
    return (advance + 1, penned(strokes, 3)) if bold else (advance, penned(strokes, 2))


def rectangles(cells: set[Cell]) -> list[Rect]:
    """The ink as runs along each row, a run that repeats in the row above made one with it."""
    rows: dict[int, list[Cell]] = {}
    for x, y in sorted(cells):
        runs = rows.setdefault(y, [])
        if runs and runs[-1][1] == x:
            runs[-1] = (runs[-1][0], x + 1)
        else:
            runs.append((x, x + 1))
    out: list[Rect] = []
    standing: dict[Cell, int] = {}
    for y in range(min(rows, default=0), max(rows, default=-1) + 2):
        runs = rows.get(y, [])
        for run in [run for run in standing if run not in runs]:
            out.append((run[0], standing.pop(run), run[1], y))
        for run in runs:
            standing.setdefault(run, y)
    return sorted(out)


def outline(rects: list[Rect], unit: int) -> tuple[bytes, Rect, int]:
    """A TrueType glyph of clockwise rectangles, its bounds and its number of points."""
    if not rects:
        return b'', (0, 0, 0, 0), 0
    points = [
        (x * unit, y * unit)
        for x0, y0, x1, y1 in rects
        for x, y in ((x0, y0), (x0, y1), (x1, y1), (x1, y0))
    ]
    xs, ys = [x for x, _ in points], [y for _, y in points]
    bounds = (min(xs), min(ys), max(xs), max(ys))
    data = struct.pack('>5h', len(rects), *bounds)
    data += struct.pack(f'>{len(rects)}H', *(4 * i + 3 for i in range(len(rects))))
    data += struct.pack('>H', 0) + b'\x01' * len(points)
    for line in (xs, ys):
        data += struct.pack(f'>{len(line)}h', *(b - a for a, b in zip([0, *line], line)))
    return data + bytes(-len(data) % 4), bounds, len(points)


def search(count: int, size: int) -> tuple[int, int, int]:
    power = count.bit_length() - 1
    return size << power, power, size * count - (size << power)


def character_map(cmap: dict[int, int]) -> bytes:
    runs: list[list[int]] = []
    for code in sorted(cmap):
        if runs and runs[-1][1] == code - 1 and cmap[code] - code == runs[-1][2]:
            runs[-1][1] = code
        else:
            runs.append([code, code, cmap[code] - code])
    runs.append([0xFFFF, 0xFFFF, 1])
    n = len(runs)
    words = lambda values: struct.pack(f'>{n}H', *(v & 0xFFFF for v in values))  # noqa: E731
    size, power, rest = search(n, 2)
    body = struct.pack('>4H', 2 * n, size, power, rest)
    body += words([run[1] for run in runs]) + bytes(2) + words([run[0] for run in runs])
    body += words([run[2] for run in runs]) + bytes(2 * n)
    table = struct.pack('>3H', 4, len(body) + 6, 0) + body
    return struct.pack('>HHHHIHHI', 0, 2, 0, 3, 20, 3, 1, 20) + table


def names(style: str, sized: bool) -> bytes:
    records = {
        0: 'Original artwork for The Way. SIL Open Font License 1.1.',
        1: 'Way Pixel',
        2: style,
        3: f'Way Pixel {style}',
        4: f'Way Pixel {style}',
        5: 'Version 2.000',
        6: f'WayPixel-{style}',
        13: 'SIL Open Font License 1.1',
    }
    if sized:
        records |= {256: 'Optical size'}
    table, text = b'', b''
    for name, value in sorted(records.items()):
        data = value.encode('utf-16-be')
        table += struct.pack('>6H', 3, 1, 0x409, name, len(data), len(text))
        text += data
    return struct.pack('>3H', 0, len(records), 6 + len(table)) + table + text


def optical_size(swaps: dict[int, int], glyphs: int) -> dict[str, bytes]:
    """The size axis, and the substitution that brings the larger drawing in at its own size."""
    low, high = SIZE_RANGE
    fixed = lambda value: int(value * 65536)  # noqa: E731
    along = lambda size: round((size - low) / (high - low) * 16384)  # noqa: E731
    axis = b'opsz' + struct.pack('>3I2H', fixed(low), fixed(low), fixed(high), 0, 256)
    keys = sorted(swaps)
    n = len(keys)
    substitution = struct.pack('>3H', 2, 6 + 2 * n, n)
    substitution += struct.pack(f'>{n}H', *(swaps[key] for key in keys))
    substitution += struct.pack(f'>2H{n}H', 1, n, *keys)
    lookups = struct.pack('>2H', 1, 4) + struct.pack('>4H', 1, 0, 1, 8) + substitution
    # The feature does nothing by itself; the variation below gives it its one lookup.
    features = struct.pack('>H4sH', 1, b'rvrn', 8) + struct.pack('>2H', 0, 0)
    language = struct.pack('>4H', 4, 0, 0, 0xFFFF) + struct.pack('>2H', 1, 0)
    scripts = struct.pack('>H4sH4sH', 2, b'DFLT', 14, b'latn', 14) + language
    condition = struct.pack(
        '>2H2h', 1, 0, along(LARGE_SIZE - LARGE_REACH), along(LARGE_SIZE + LARGE_REACH)
    )
    conditions = struct.pack('>HI', 1, 6) + condition
    instead = struct.pack('>3H', 1, 0, 1) + struct.pack('>HI', 0, 12) + struct.pack('>3H', 0, 1, 0)
    variations = struct.pack('>2HI2I', 1, 0, 1, 16, 16 + len(conditions)) + conditions + instead
    parts = [scripts, features, lookups]
    starts = [14 + sum(map(len, parts[:i])) for i in range(4)]
    return {
        'GSUB': struct.pack('>5HI', 1, 1, *starts) + b''.join(parts) + variations,
        'STAT': struct.pack('>4HIHIH', 1, 1, 8, 1, 20, 0, 0, 2) + b'opsz' + struct.pack('>2H', 256, 0),
        'fvar': struct.pack('>8H', 1, 0, 16, 2, 1, 20, 0, 8) + axis,
        # No outline moves along the axis, but a face with one is expected to say so.
        'gvar': struct.pack('>4HI2HI', 1, 0, 1, 0, 22 + 2 * glyphs, glyphs, 0, 22 + 2 * glyphs)
        + bytes(2 * (glyphs + 1)),
    }


def checksum(data: bytes) -> int:
    data += bytes(-len(data) % 4)
    return sum(struct.unpack(f'>{len(data) // 4}I', data)) & 0xFFFFFFFF


def assemble(tables: dict[str, bytes]) -> bytes:
    directory, body = b'', b''
    start = 12 + 16 * len(tables)
    for tag, data in sorted(tables.items()):
        directory += struct.pack('>4s3I', tag.encode(), checksum(data), start + len(body), len(data))
        body += data + bytes(-len(data) % 4)
    return struct.pack('>I4H', 0x10000, len(tables), *search(len(tables), 16)) + directory + body


def build(bold: bool, sized: bool) -> Path:
    em = 1800 if sized else 1200  # a hundred units or more to a pixel of either drawing
    unit, large_unit = em // 12, em // LARGE_SIZE
    # Each glyph as its cells, how large one is, and its advance.
    notdef = inked(bitmap('##### #...# #...# #...# #...# #...# #...# #...# #####'), CAP)
    glyphs: list[tuple[set[Cell], int, int]] = [(notdef, unit, 6 * unit)]
    cmap: dict[int, int] = {}
    for char, advance in SPACES.items():
        cmap[ord(char)] = len(glyphs)
        wider = 1 if bold and advance == SPACE_ADVANCE else 0
        glyphs.append((set(), unit, (advance + wider) * unit))
    for char, asc, rows in G.values():
        lines = bitmap(rows)
        if bold:
            lines = bitmap(BOLD[char]) if char in BOLD else embolden(lines)
        cmap[ord(char)] = len(glyphs)
        glyphs.append((inked(lines, asc), unit, (len(lines[0]) + 1) * unit))
    swaps: dict[int, int] = {}
    if sized:
        for char in SPACES:
            index = cmap[ord(char)]
            swaps[index] = len(glyphs)
            # The nearest whole pixel to the space it stands for.
            glyphs.append((set(), large_unit, glyphs[index][2] // large_unit * large_unit))
        for char in G:
            advance, cells = drawn_large(char, bold)
            swaps[cmap[ord(char)]] = len(glyphs)
            glyphs.append((cells, large_unit, advance * large_unit))

    data, places, metrics, most = b'', [0], b'', 0
    bounds: list[Rect] = []
    for cells, size, advance in glyphs:
        shape, box, points = outline(rectangles(cells), size)
        data += shape
        places.append(len(data))
        metrics += struct.pack('>Hh', advance, box[0])
        most = max(most, points)
        if shape:
            bounds.append(box)
    box = (
        min(b[0] for b in bounds),
        min(b[1] for b in bounds),
        max(b[2] for b in bounds),
        max(b[3] for b in bounds),
    )
    count = len(glyphs)
    widest = max(advance for _, _, advance in glyphs)
    average = sum(advance for _, _, advance in glyphs) // count
    ascent, descent = 10 * unit, 3 * unit
    style = 'Bold' if bold else 'Regular'
    tables = {
        'OS/2': struct.pack('>Hh3H', 4, average, 700 if bold else 400, 5, 0)
        + struct.pack('>11h', em // 2, em // 2, 0, 0, em // 2, em // 2, 0, em // 2, unit, 4 * unit, 0)
        + bytes(10)
        + struct.pack('>4I4s', 1, 0, 0, 0, b'WAY ')
        + struct.pack('>3H', 0x20 if bold else 0x40, min(cmap), max(cmap))
        + struct.pack('>3h2H', ascent, -descent, 0, ascent, descent)
        + struct.pack('>2I2h3H', 1, 0, X * unit, CAP * unit, 0, 0x20, 1),
        'cmap': character_map(cmap),
        'glyf': data,
        'head': struct.pack('>4I2H', 0x10000, 0x20000, 0, 0x5F0F3CF5, 0b1011, em)
        + struct.pack('>2Q4h', 3_849_120_000, 3_849_120_000, *box)
        + struct.pack('>2H3h', 1 if bold else 0, 6, 2, 1, 0),
        'hhea': struct.pack('>I3hH3h', 0x10000, ascent, -descent, 0, widest, 0, 0, box[2])
        + struct.pack('>8hH', 1, *[0] * 7, count),
        'hmtx': metrics,
        'loca': struct.pack(f'>{len(places)}I', *places),
        'maxp': struct.pack('>I14H', 0x10000, count, most, most // 4, 0, 0, 1, *[0] * 8),
        'name': names(style, sized),
        'post': struct.pack('>2I2h5I', 0x30000, 0, -unit, unit, 0, 0, 0, 0, 0),
    }
    if sized:
        tables |= optical_size(swaps, count)
    # The whole file's checksum is kept in a table of its own file.
    total = (0xB1B0AFBA - checksum(assemble(tables))) & 0xFFFFFFFF
    tables['head'] = tables['head'][:8] + struct.pack('>I', total) + tables['head'][12:]

    OUT.mkdir(parents=True, exist_ok=True)
    path = OUT / f"way-pixel-{'desktop-' if sized else ''}{style.lower()}.woff2"
    subprocess.run(['node', HERE / 'woff2.mjs', path], input=assemble(tables), check=True)
    return path


if __name__ == '__main__':
    assert set(G) == set(LARGE) | set(LARGE_MARKS), set(G) ^ (set(LARGE) | set(LARGE_MARKS))
    for size in (False, True):
        for weight in (False, True):
            print(build(weight, size))
