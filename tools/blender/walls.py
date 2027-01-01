"""The field walls: the low dry-stone walls round yards, folds and gardens, the stone stair
up the side of a house, the paving of the Capernaum landing, and a flat roof.

Twenty-one static props that replace the Capernaum kit's first models of the same names, which the full
build exports earlier (`neighborhood.py`, and `capernaum.py` for the paving), so these are the ones that ship. `low_wall` was a grey
box under a sandstone slab, which read as a poured kerb rather than a wall anyone had built. It
is now laid in three courses of basalt field stones of uneven length, each set a little proud of
the dark joints behind it and breaking joint with the course below, in three shades, under a row
of rough coping stones. `exterior_steps` was ten grey blocks, which read as a concrete stair; it
is built the same way, coursed up both its sides and faced on every riser, with a worn sandstone
tread on every step. `quay_stones`, one cell of the Capernaum landing's paving, was four pale
boxes on a dark slab and read, repeated cell by cell, as bathroom tiles; it is now seven
flagstones of uneven outline over dark joints. `roof_panel` and `roof_opening`, the gathering
house's roof whole and dug through, were flat slabs; they are packed mud in patched shades over a
bed of brushwood laid across six beams whose ends stand out past the walls, and the opened one has
a crumbled cut edge and the dug earth heaped beside it. `well`, from the main kit
(`generate_kit.py`), was ten tall pale blocks under a bare beam; it is a curb of coursed field
stones under coping, with a windlass, a bucket hung over the shaft and a jar on the rim.
`farm_shelter`, from the road kit (`road.py`), was a striped board on posts over a grey slab; it is
poles and branches, cut palm fronds on brushwood over a low stone wall. `passage_marker`, from
the connection kit (`connection.py`), was a wrapped stake that pointed nowhere; it is a signpost
with a pointed arm, in a cairn. `oven`, from the Capernaum kit, was a smooth cone under a dome
with a square box for a mouth; it is clay laid up in coils on a stone hearth with a rounded,
sooty mouth. `doorway`, from the Capernaum kit, was two plain posts under a slab that read as a
blank sign; it is a gateway of plastered jambs dressed in quoins under a lintel of poles.
`terrace_wall`, from the road kit, was twenty-four bevelled blocks in rows; it is laid like the
low wall, in field stones under flat capstones. `gate`, from the Capernaum kit, was three flat
rails between two posts; it is two leaves of pointed palings on rails and a brace, hung on rough
posts with rope and tied shut. `room_wall`, from the presence kit (`presence.py`), was a smooth
plastered box; it is field stones along its foot under mud plaster laid in patches, with a timber
band and pegs. `channel_straight`, `channel_bend` and `water_basin`, from the Galilee kit
(`galilee.py`), were smooth pale boxes that read as poured concrete; they are dressed limestone
blocks over dark joints on a bed of damp flags. `house` and `house_large`, from the presence kit,
were plastered boxes under roofs striped like planks; they are mud plaster in patches over a
basalt plinth, quoined at the corners, under a parapet round a roof of packed mud. `stone_threshold`, from the Capernaum kit, was three
alike tiles; it is three worn limestone slabs of uneven size. `town_gate`, Nain's gate from the
architecture kit (`architecture.py`), was plastered towers with pale bricks set on them; it is
coursed limestone on a basalt footing round an arch of wedge stones. `wall_footing`, from the
Capernaum kit, was eight bevelled blocks in two shades; it is basalt field stones under flat
stones, as the houses' plinths are. `roof_edge`, new here, is what a cut-away roof leaves along a
room's wall: beam ends, brushwood and packed mud. Each of the rest keeps its first model's size, so everything
stands where it stood and closes the same ground. Run through Blender MCP or `npm run assets:build:walls`. Existing user
scenes are preserved.
"""
import hashlib
import importlib
import json
import os
import math
import random
import sys
from pathlib import Path

import bpy
from mathutils import Vector

ROOT = Path(os.environ.get('GOSPEL_RPG_ROOT') or Path(__file__).resolve().parents[2])
OUT = Path(os.environ.get('GOSPEL_MODEL_OUTPUT', ROOT / 'public/assets/models'))
REPORT = ROOT / 'artifacts/walls'
sys.path.insert(0, str(ROOT / 'tools/blender'))
import kit_common
import shading
for module in (shading, kit_common):
    importlib.reload(module)
from kit_common import STATE, finish

WALL_PALETTE = {
    # The black basalt of Galilee's fields in three shades, and the shadow of the joints.
    'wall_basalt': ('wall_basalt', (.30, .31, .28)),
    'wall_basalt_light': ('wall_basalt_light', (.39, .39, .35)),
    'wall_basalt_dark': ('wall_basalt_dark', (.23, .24, .22)),
    'wall_joint': ('wall_joint', (.13, .13, .12)),
    # The coping: flat sandstone laid along the top, as the first wall's cap was.
    'wall_cap': ('wall_coping', (.56, .47, .32)),
    'wall_cap_worn': ('wall_coping_worn', (.50, .45, .36)),
    # The landing's paving: dressed limestone, pale where feet and nets have worn it, with here
    # and there a slab of basalt.
    'quay_pale': ('quay_limestone', (.50, .48, .40)),
    'quay_worn': ('quay_limestone_worn', (.57, .54, .46)),
    'quay_grey': ('quay_limestone_grey', (.42, .42, .37)),
    'quay_basalt': ('quay_basalt', (.32, .33, .30)),
    # A flat roof: mud packed over a bed of brushwood laid across beams, as the friends dug through.
    # Earth, a good deal darker than the limed plaster of the walls under it, so a roof seen from
    # above reads as packed mud inside its pale parapet and not as one block with the walls.
    'roof_mud': ('roof_mud', (.31, .245, .15)),
    'roof_mud_pale': ('roof_mud_pale', (.36, .29, .185)),
    'roof_mud_dark': ('roof_mud_dark', (.255, .20, .12)),
    'roof_brush': ('roof_brushwood', (.43, .33, .17)),
    'roof_beam': ('roof_beam', (.30, .20, .11)),
    'roof_beam_end': ('roof_beam_end', (.46, .34, .20)),
    # The well: the shaft's wet dark stone, the water far down it, the rope and the vessels.
    'well_shaft': ('well_shaft', (.17, .17, .15)),
    'well_water': ('well_water', (.05, .10, .12)),
    'well_rope': ('well_rope', (.62, .52, .32)),
    'well_bucket': ('well_bucket', (.42, .29, .15)),
    'well_jar': ('well_jar', (.55, .30, .16)),
    # A field shelter: palm fronds cut and dried on its roof, some still green, a reed mat under it.
    'frond_dry': ('shelter_frond_dry', (.58, .49, .26)),
    'frond_pale': ('shelter_frond_pale', (.66, .58, .34)),
    'frond_green': ('shelter_frond_green', (.36, .40, .16)),
    'shelter_mat': ('shelter_mat', (.62, .52, .30)),
    # The mat on the ground under it, of split reed gone brown with use: darker than the rolled
    # one on a roof, so it lies in the grass as a mat and not as a pale slab.
    'shelter_reed': ('shelter_reed', (.47, .38, .20)),
    'shelter_mat_dark': ('shelter_mat_dark', (.37, .28, .14)),
    # The signpost: a split board for its arm and a strip of pale cloth tied at its head.
    'sign_board': ('sign_board', (.52, .38, .21)),
    'sign_cloth': ('sign_cloth', (.86, .80, .62)),
    # The oven: clay built up in coils, each a shade of its own, the soot round its mouth, its
    # dark inside, and the pale ash raked out onto the hearth.
    'oven_clay': ('oven_clay', (.62, .36, .21)),
    'oven_clay_light': ('oven_clay_light', (.70, .44, .27)),
    'oven_clay_dark': ('oven_clay_dark', (.48, .28, .17)),
    'oven_soot': ('oven_soot', (.22, .14, .09)),
    'oven_dark': ('oven_inside', (.06, .04, .03)),
    'oven_ash': ('oven_ash', (.58, .56, .52)),

    # A room's walls: mud plaster laid over the stones in patches of three shades, and the
    # timber band and pegs set in it.
    'room_plaster': ('room_plaster', (.68, .57, .39)),
    'room_plaster_pale': ('room_plaster_pale', (.72, .61, .43)),
    'room_plaster_dark': ('room_plaster_dark', (.62, .51, .34)),
    'room_timber': ('room_timber', (.36, .25, .13)),
    # Where a house's rain runs down from its spout, the plaster is darker.
    'house_stain': ('house_stain', (.55, .45, .30)),

    # The spring's channels: dressed limestone in four shades, the damp flags of the bed, the
    # stain at the foot of each inner face, and the ochre band on the bed at an open end.
    'chan_stone': ('channel_limestone', (.58, .50, .37)),
    'chan_stone_light': ('channel_limestone_light', (.65, .57, .43)),
    'chan_stone_dark': ('channel_limestone_dark', (.49, .42, .31)),
    'chan_stone_worn': ('channel_limestone_worn', (.56, .51, .42)),
    'chan_joint': ('channel_joint', (.22, .20, .16)),
    'chan_bed': ('channel_bed', (.44, .38, .29)),
    'chan_bed_dark': ('channel_bed_dark', (.38, .33, .25)),
    'chan_damp': ('channel_damp', (.36, .35, .26)),
    'chan_ochre': ('channel_ochre', (.65, .39, .16)),

    'paling': ('gate_paling', (.50, .38, .22)),
    'paling_pale': ('gate_paling_pale', (.60, .48, .30)),
    'gate_rail': ('gate_rail', (.33, .23, .13)),
}
EXPORTS = ('low_wall', 'exterior_steps', 'quay_stones', 'roof_opening', 'roof_panel', 'well', 'farm_shelter',
           'passage_marker', 'oven', 'doorway', 'terrace_wall', 'gate', 'room_wall',
           'channel_straight', 'channel_bend', 'water_basin', 'house', 'house_large',
           'stone_threshold', 'town_gate', 'wall_footing', 'roof_edge')
# The first wall: three metres long, .42 thick and .96 high to the top of its coping.
HALF_LENGTH = 1.5
HALF_THICK = .19
COURSES = (-.04, .31, .6, .87)
JOINT = .024


def stones(half_length=HALF_LENGTH, half_thick=HALF_THICK, courses=COURSES, seed=6101):
    """Every stone face of the wall, laid as flat faces a little proud of its core, so the core
    shows between them as the joints. One mesh, so it costs one draw."""
    HALF_LENGTH, HALF_THICK, COURSES = half_length, half_thick, courses
    rng = random.Random(seed)
    verts, faces, shades = [], [], []
    palette = ('wall_basalt', 'wall_basalt', 'wall_basalt_light', 'wall_basalt_dark')

    def face(corners, outward):
        base = len(verts)
        verts.extend(corners)
        quad = (base, base + 1, base + 2, base + 3)
        faces.append(quad if outward else quad[::-1])
        shades.append(rng.randrange(len(palette)))

    for side in (-1, 1):
        for course in range(len(COURSES) - 1):
            low, high = COURSES[course], COURSES[course + 1]
            # Break joint with the course below: start each course with a stone of its own length.
            x = -HALF_LENGTH
            first = rng.uniform(.16, .3) if course % 2 else rng.uniform(.3, .5)
            while x < HALF_LENGTH - .01:
                length = first if x == -HALF_LENGTH else rng.uniform(.3, .56)
                end = min(x + length, HALF_LENGTH)
                if HALF_LENGTH - end < .2:
                    end = HALF_LENGTH
                y = side * (HALF_THICK + rng.uniform(.014, .03))
                x0 = x + (JOINT / 2 if x > -HALF_LENGTH else 0)
                x1 = end - (JOINT / 2 if end < HALF_LENGTH else 0)
                z0 = low + JOINT / 2 + rng.uniform(-.012, .012)
                z1 = high - JOINT / 2 + rng.uniform(-.014, .01)
                lean = rng.uniform(-.012, .012)
                # Corners in order along x then up, which faces -Y; turned round for the +Y face.
                face([(x0, y, z0), (x1, y, z0 + lean), (x1, y, z1 + lean), (x0, y, z1)], side < 0)
                x = end
        # The stones round each end of the wall, one a course.
    for end in (-1, 1):
        for course in range(len(COURSES) - 1):
            low, high = COURSES[course], COURSES[course + 1]
            x = end * (HALF_LENGTH + rng.uniform(.014, .028))
            z0, z1 = low + JOINT / 2, high - JOINT / 2 + rng.uniform(-.012, .008)
            y0, y1 = -HALF_THICK - .02, HALF_THICK + .02
            face([(x, y0, z0), (x, y1, z0), (x, y1, z1), (x, y0, z1)], end > 0)
    data = bpy.data.meshes.new('wall_stones')
    data.from_pydata(verts, [], faces)
    data.update()
    o = bpy.data.objects.new('wall_stones', data)
    STATE['scene'].collection.objects.link(o)
    finish(o, 'wall_stones', palette[0])
    for key in palette[1:]:
        if key not in [m.name for m in o.data.materials]:
            o.data.materials.append(kit_common.M[key])
    names = [m.name for m in o.data.materials]
    for poly, shade in zip(data.polygons, shades):
        poly.material_index = names.index(kit_common.M[palette[shade]].name)
    return o


def faces_mesh(name, polys):
    """One mesh of flat faces, each already turned outward and with its own material."""
    keys = list(dict.fromkeys(key for _, key in polys))
    verts, faces = [], []
    for corners, _ in polys:
        faces.append(tuple(range(len(verts), len(verts) + len(corners))))
        verts.extend(corners)
    data = bpy.data.meshes.new(name)
    data.from_pydata(verts, [], faces)
    data.update()
    o = bpy.data.objects.new(name, data)
    STATE['scene'].collection.objects.link(o)
    finish(o, name, keys[0])
    for key in keys[1:]:
        o.data.materials.append(kit_common.M[key])
    for poly, (_, key) in zip(data.polygons, polys):
        poly.material_index = keys.index(key)
    return o


# The first stair: ten steps, each .3 up and .32 on, 1.4 wide, the first one's front at -.17.
STEPS = 14
RISE = .32
RUN = .32
HALF_WIDTH = .7


def exterior_steps():
    """A stone stair up the side of a house: a dark stepped core, every riser faced with one or
    two stones and both sides coursed a step high, breaking joint, under a worn sandstone tread
    on every step that overhangs its riser a little, and a plain high end. It is as high as the
    big house's roof, and stands along the side of it, its middle at its origin."""
    rng = random.Random(6107)
    stone = ('wall_basalt', 'wall_basalt', 'wall_basalt_light', 'wall_basalt_dark')
    front = [(i - STEPS / 2) * RUN for i in range(STEPS)]
    back = -front[0]
    polys = []
    # The core, whose faces show only in the joints: each side's stepped outline and the risers.
    outline = [(front[0], 0)]
    for i in range(STEPS):
        outline += [(front[i], (i + 1) * RISE), ((front[i + 1] if i + 1 < STEPS else back), (i + 1) * RISE)]
    outline.append((back, 0))
    for side in (-1, 1):
        corners = [(side * HALF_WIDTH, y, z) for y, z in outline]
        polys.append((corners[::-1] if side > 0 else corners, 'wall_joint'))
    for i in range(STEPS):
        z0, z1 = i * RISE, (i + 1) * RISE
        polys.append(([(-HALF_WIDTH, front[i], z0), (HALF_WIDTH, front[i], z0), (HALF_WIDTH, front[i], z1),
                       (-HALF_WIDTH, front[i], z1)], 'wall_joint'))
    for i in range(STEPS):
        # The riser: one stone, or two with a joint between them, under the tread's lip.
        y = front[i] - rng.uniform(.012, .02)
        z0, z1 = (i * RISE if i else -.03) + JOINT / 2, (i + 1) * RISE - .035
        cuts = [-HALF_WIDTH, HALF_WIDTH]
        if rng.random() < .7:
            cuts.insert(1, rng.uniform(-.3, .3))
        for x0, x1 in zip(cuts, cuts[1:]):
            x0 += JOINT / 2 if x0 > -HALF_WIDTH else 0
            x1 -= JOINT / 2 if x1 < HALF_WIDTH else 0
            polys.append(([(x0, y, z0), (x1, y, z0), (x1, y, z1), (x0, y, z1)], rng.choice(stone)))
    for side in (-1, 1):
        for course in range(STEPS):
            # A course a step high, from under that step's tread back to the house.
            low, high = course * RISE - (.03 if course == 0 else 0), (course + 1) * RISE
            y = start = front[course]
            first = rng.uniform(.2, .36) if course % 2 else rng.uniform(.4, .64)
            while y < back - .01:
                end = min(y + (first if y == start else rng.uniform(.42, .76)), back)
                if back - end < .22:
                    end = back
                x = side * (HALF_WIDTH + rng.uniform(.012, .022))
                y0 = y + (JOINT / 2 if y > start else 0)
                y1 = end - (JOINT / 2 if end < back else 0)
                z0 = low + JOINT / 2
                z1 = high - (.035 if y == start else JOINT / 2) + rng.uniform(-.01, .006)
                # Corners along y then up face +X; turned round for the side facing -X.
                corners = [(x, y0, z0), (x, y1, z0), (x, y1, z1), (x, y0, z1)]
                polys.append((corners if side > 0 else corners[::-1], rng.choice(stone)))
                y = end
    # The high end, in courses two steps deep: it is seen from behind the house.
    for course in range(STEPS // 2):
        z0, z1 = course * 2 * RISE - (.03 if course == 0 else 0), (course + 1) * 2 * RISE
        cut = rng.uniform(-.35, -.1) if course % 2 else rng.uniform(.1, .35)
        for x0, x1 in ((-HALF_WIDTH, cut - JOINT / 2), (cut + JOINT / 2, HALF_WIDTH)):
            y = back + rng.uniform(.008, .016)
            polys.append(([(x1, y, z0 + JOINT / 2), (x0, y, z0 + JOINT / 2), (x0, y, z1 - JOINT / 2),
                           (x1, y, z1 - JOINT / 2)], rng.choice(stone)))
    polys.append(([(HALF_WIDTH, back, 0), (-HALF_WIDTH, back, 0), (-HALF_WIDTH, back, STEPS * RISE),
                   (HALF_WIDTH, back, STEPS * RISE)], 'wall_joint'))
    # The treads: a worn top a little proud of each step and the lip over its riser.
    for i in range(STEPS):
        key = 'wall_cap' if i % 3 else 'wall_cap_worn'
        y0, y1 = front[i] - .028, (front[i + 1] if i + 1 < STEPS else back)
        top = (i + 1) * RISE + .018
        x = HALF_WIDTH + .02
        z = [top + rng.uniform(-.01, .008) for _ in range(4)]
        polys.append(([(-x, y0, z[0]), (x, y0, z[1]), (x, y1, z[2]), (-x, y1, z[3])], key))
        polys.append(([(-x, y0, top - .045), (x, y0, top - .045), (x, y0, z[1]), (-x, y0, z[0])], key))
        # Its two ends, or from beside the stair it is a sheet with a dark slit beneath it.
        polys.append(([(x, y0, top - .045), (x, y1, top - .045), (x, y1, z[2]), (x, y0, z[1])], key))
        polys.append(([(-x, y1, top - .045), (-x, y0, top - .045), (-x, y0, z[0]), (-x, y1, z[3])], key))
    faces_mesh('stone_stair', polys)


def low_wall():
    """Three courses of field stones over a dark core, under a row of rough coping stones."""
    rng = random.Random(6103)
    # The core: the joints between the stones, a little inside their faces and ends.
    kit_common.box('wall_core', (0, 0, (COURSES[-1] - .04) / 2), (HALF_LENGTH * 2, HALF_THICK * 2, COURSES[-1] + .04),
                   'wall_joint')
    stones()
    # The coping: five flat stones laid along the top, a little uneven in length, set and height.
    x = -HALF_LENGTH - .04
    lengths = [rng.uniform(.5, .72) for _ in range(5)]
    scale = (HALF_LENGTH * 2 + .08 - .02 * 4) / sum(lengths)
    for k, length in enumerate(lengths):
        length *= scale
        o = kit_common.box('wall_coping', (x + length / 2, rng.uniform(-.005, .005), COURSES[-1] + .045),
                           (length, .45, .1), 'wall_cap' if k % 2 == 0 else 'wall_cap_worn')
        for v in o.data.vertices:
            if v.co.z > 0:
                v.co.z += rng.uniform(-.018, .012)
        o.data.update()
        x += length + .02


# The terrace wall keeps the first one's length, thickness and height: six metres of retaining
# wall along the edge of a terrace, the ground it holds up level with its top.
TERRACE_HALF = 3.05
TERRACE_THICK = .22
TERRACE_COURSES = (-.04, .24, .5, .74)


def terrace_wall():
    """A terrace's retaining wall: three courses of field stones over a dark core, topped with
    flat stones laid level where the terrace's earth comes up to them."""
    rng = random.Random(6107)
    kit_common.box('terrace_core', (0, 0, (TERRACE_COURSES[-1] - .04) / 2),
                   (TERRACE_HALF * 2, TERRACE_THICK * 2, TERRACE_COURSES[-1] + .04), 'wall_joint')
    stones(TERRACE_HALF, TERRACE_THICK, TERRACE_COURSES, 6109)
    x = -TERRACE_HALF - .03
    while x < TERRACE_HALF - .1:
        length = min(rng.uniform(.45, .7), TERRACE_HALF + .03 - x)
        o = kit_common.box('terrace_cap', (x + length / 2, rng.uniform(-.01, .01), TERRACE_COURSES[-1] + .03),
                           (length - .02, .5, .07), 'wall_cap' if rng.random() < .6 else 'wall_cap_worn')
        for v in o.data.vertices:
            if v.co.z > 0:
                v.co.z += rng.uniform(-.012, .01)
        o.data.update()
        x += length


# One cell of the landing's paving: 1.06 square, its stones' tops this high.
QUAY_HALF = .53
QUAY_BED = .06
QUAY_TOP = .088


def quay_stones():
    """One cell of the landing: seven flagstones of uneven size and outline, laid on a dark bed
    whose joints show between them. The landing repeats it cell by cell, turned."""
    rng = random.Random(6211)
    h = QUAY_HALF
    # A grid of four by four points, the inner ones moved, the edge ones slid along their edge.
    ticks = (-h, -h / 3, h / 3, h)
    grid = {}
    for i, x in enumerate(ticks):
        for j, y in enumerate(ticks):
            dx = rng.uniform(-.08, .08) if 0 < i < 3 else 0
            dy = rng.uniform(-.08, .08) if 0 < j < 3 else 0
            grid[i, j] = Vector((x + dx, y + dy, 0))

    def cell(i, j):
        return [grid[i, j], grid[i + 1, j], grid[i + 1, j + 1], grid[i, j + 1]]

    outlines = [
        # Two pairs of cells laid as one long stone each, so the joints do not run straight through.
        [grid[0, 0], grid[1, 0], grid[2, 0], grid[2, 1], grid[1, 1], grid[0, 1]],
        [grid[1, 2], grid[2, 2], grid[3, 2], grid[3, 3], grid[2, 3], grid[1, 3]],
        cell(2, 0), cell(0, 1), cell(1, 1), cell(2, 1), cell(0, 2),
    ]
    polys = []
    bed = [Vector((-h, -h, QUAY_BED)), Vector((h, -h, QUAY_BED)), Vector((h, h, QUAY_BED)), Vector((-h, h, QUAY_BED))]
    polys.append((bed, 'wall_joint'))
    for k in range(4):
        a, b = bed[k], bed[(k + 1) % 4]
        polys.append(([Vector((a.x, a.y, 0)), Vector((b.x, b.y, 0)), b, a], 'wall_joint'))
    shades = ('quay_pale', 'quay_pale', 'quay_worn', 'quay_grey', 'quay_basalt')
    for outline in outlines:
        centre = sum(outline, Vector()) / len(outline)
        top = QUAY_TOP + rng.uniform(-.008, .008)
        # Each stone drawn in from its outline, so the bed shows round it as the joint.
        corners = [p + (centre - p).normalized() * .028 for p in outline]
        tops = [Vector((c.x, c.y, top + rng.uniform(-.004, .004))) for c in corners]
        key = rng.choice(shades)
        polys.append((tops, key))
        for k in range(len(tops)):
            a, b = tops[k], tops[(k + 1) % len(tops)]
            polys.append(([Vector((a.x, a.y, QUAY_BED)), Vector((b.x, b.y, QUAY_BED)), b, a], key))
    faces_mesh('quay_stones', polys)


# The first roofs: six metres square and .2 thick, the opening two wide and 2.4 long.
ROOF_HALF = 3.0
ROOF_TOP = .1
ROOF_UNDER = -.1
HOLE_X = 1.0
HOLE_Y = 1.2
BEAMS = (-2.6, -1.85, -1.1, 1.1, 1.85, 2.6)


def beam_box(x, z, half_width, reach, polys):
    """A squared beam along Y, its ends showing past the walls, and its top too: past the roof's
    edge, and where the opening's edge has crumbled back from it."""
    x0, x1, z0, z1 = x - half_width, x + half_width, z - half_width, z + half_width
    y0, y1 = -reach, reach
    c = [Vector(v) for v in [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0),
                             (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)]]
    for quad in [(0, 1, 5, 4), (2, 3, 7, 6), (1, 2, 6, 5), (3, 0, 4, 7), (3, 2, 1, 0), (4, 5, 6, 7)]:
        polys.append(([c[i] for i in quad], 'roof_beam'))


def roof(hole):
    """A flat roof of packed mud, mottled where it was patched, over brushwood and beams."""
    rng = random.Random(6311 if hole else 6312)
    h = ROOF_HALF
    xs = (-h, -2.0, -HOLE_X, 0.0, HOLE_X, 2.0, h)
    ys = (-h, -2.1, -HOLE_Y, 0.0, HOLE_Y, 2.1, h)
    grid = {}
    for i, x in enumerate(xs):
        for j, y in enumerate(ys):
            edge_x, edge_y = i in (0, len(xs) - 1), j in (0, len(ys) - 1)
            # The opening's edge is crumbled where it was dug; the mud elsewhere lies uneven.
            on_hole = hole and abs(abs(x) - HOLE_X) < 1e-6 and abs(y) <= HOLE_Y + 1e-6 or \
                hole and abs(abs(y) - HOLE_Y) < 1e-6 and abs(x) <= HOLE_X + 1e-6
            move = .1 if on_hole else .16
            dx = 0 if edge_x else rng.uniform(-move, move)
            dy = 0 if edge_y else rng.uniform(-move, move)
            grid[i, j] = Vector((x + dx, y + dy, ROOF_TOP + (0 if edge_x or edge_y else rng.uniform(-.012, .012))))
    polys = []
    shades = ('roof_mud', 'roof_mud', 'roof_mud', 'roof_mud_pale', 'roof_mud_dark')

    def in_hole(i, j):
        return hole and 2 <= i <= 3 and 2 <= j <= 3

    for i in range(len(xs) - 1):
        for j in range(len(ys) - 1):
            if in_hole(i, j):
                continue
            top = [grid[i, j], grid[i + 1, j], grid[i + 1, j + 1], grid[i, j + 1]]
            polys.append((top, rng.choice(shades)))
            # Seen from the room below, the ceiling is the brushwood bed laid over the beams.
            polys.append(([Vector((v.x, v.y, ROOF_UNDER)) for v in reversed(top)], 'roof_brush'))
    outer = [grid[i, 0] for i in range(len(xs))] + [grid[len(xs) - 1, j] for j in range(1, len(ys))] + \
        [grid[i, len(ys) - 1] for i in range(len(xs) - 2, -1, -1)] + [grid[0, j] for j in range(len(ys) - 2, 0, -1)]
    for k in range(len(outer)):
        a, b = outer[k], outer[(k + 1) % len(outer)]
        polys.append(([Vector((a.x, a.y, ROOF_UNDER)), Vector((b.x, b.y, ROOF_UNDER)), b, a], 'roof_mud_dark'))
    if hole:
        loop = [grid[2, 2], grid[3, 2], grid[4, 2], grid[4, 3], grid[4, 4], grid[3, 4], grid[2, 4], grid[2, 3]]
        for k in range(len(loop)):
            a, b = loop[k], loop[(k + 1) % len(loop)]
            # Cut through: a band of packed mud over the brushwood it was laid on.
            mud = ROOF_TOP - .055
            polys.append(([a, b, Vector((b.x, b.y, mud)), Vector((a.x, a.y, mud))], 'roof_mud_dark'))
            polys.append(([Vector((a.x, a.y, mud)), Vector((b.x, b.y, mud)), Vector((b.x, b.y, ROOF_UNDER)),
                           Vector((a.x, a.y, ROOF_UNDER))], 'roof_brush'))
    for x in BEAMS:
        beam_box(x + rng.uniform(-.03, .03), ROOF_UNDER - .075, .075, h + .22, polys)
    if hole:
        # What was dug out, heaped at a corner: clods of the mud and the brushwood broken out with it.
        centre = Vector((-2.15, -2.3, ROOF_TOP))
        ring = []
        for k in range(7):
            angle = k * math.tau / 7 + rng.uniform(-.2, .2)
            r = rng.uniform(.38, .5)
            ring.append(centre + Vector((math.cos(angle) * r, math.sin(angle) * r * .8, -.005)))
        crest = []
        for k in range(7):
            angle = k * math.tau / 7 + .45 + rng.uniform(-.2, .2)
            r = rng.uniform(.16, .24)
            crest.append(centre + Vector((math.cos(angle) * r, math.sin(angle) * r * .8, rng.uniform(.17, .23))))
        peak = centre + Vector((.04, -.03, .29))
        for k in range(7):
            n = (k + 1) % 7
            polys.append(([ring[k], ring[n], crest[k]], rng.choice(('roof_mud_pale', 'roof_mud'))))
            polys.append(([ring[n], crest[n], crest[k]], rng.choice(('roof_mud_pale', 'roof_mud_dark'))))
            polys.append(([crest[k], crest[n], peak], 'roof_mud_pale'))
        for k in range(4):
            angle = rng.uniform(0, math.tau)
            mid = centre + Vector((rng.uniform(-.2, .2), rng.uniform(-.15, .15), .2))
            along = Vector((math.cos(angle), math.sin(angle), rng.uniform(-.3, .3))) * rng.uniform(.28, .4)
            side = Vector((-math.sin(angle), math.cos(angle), 0)) * .025
            up = Vector((0, 0, .03))
            a, b = mid - along, mid + along
            polys.append(([a - side + up, b - side + up, b + side + up, a + side + up], 'roof_brush'))
            polys.append(([a + side + up, b + side + up, b + side, a + side], 'roof_brush'))
            polys.append(([a - side, b - side, b - side + up, a - side + up], 'roof_brush'))
    faces_mesh('roof_opening' if hole else 'roof_panel', polys)


# The well's curb is as wide and as high as the first one's; the walking grid keeps clear a
# square this far either side of its middle, and the posts and roller stand inside it.
WELL_OUTER = .8
WELL_INNER = .5
WELL_COURSES = (0, .3, .57, .8)
WELL_TOP = .87
WELL_POST = .86
WELL_ROLLER = 1.78


def ring(r, z, sides, turn=0.0):
    return [Vector((math.cos(turn + k * math.tau / sides) * r, math.sin(turn + k * math.tau / sides) * r, z))
            for k in range(sides)]


def tube_polys(a, b, ra, rb, sides, key, inward=False):
    """An open tube's sides from a to b, as faces turned outward (or inward, for a shaft)."""
    a, b = Vector(a), Vector(b)
    axis = (b - a).normalized()
    side = axis.cross(Vector((0, 0, 1)))
    side = (side if side.length > 1e-4 else Vector((1, 0, 0))).normalized()
    other = axis.cross(side)
    at = lambda c, r, k: c + (side * math.cos(k * math.tau / sides) + other * math.sin(k * math.tau / sides)) * r
    polys = []
    for k in range(sides):
        quad = [at(a, ra, k), at(a, ra, k + 1), at(b, rb, k + 1), at(b, rb, k)]
        polys.append((quad[::-1] if inward else quad, key))
    return polys


def well():
    """A village well: a curb of field stones in three courses under worn coping, the shaft dark
    and the water far down it, a windlass on two posts with the rope wound on, a bucket hung over
    the shaft and a water jar left on the rim."""
    rng = random.Random(6301)
    polys = []
    # The core behind the stones, which shows between them as the joints.
    sides = 12
    core = ring(.74, 0, sides), ring(.74, WELL_COURSES[-1], sides)
    for k in range(sides):
        n = (k + 1) % sides
        polys.append(([core[0][k], core[0][n], core[1][n], core[1][k]], 'wall_joint'))
    shades = ('quay_pale', 'quay_worn', 'quay_grey', 'quay_pale', 'wall_cap_worn')
    stones = 10
    step = math.tau / stones
    for course in range(len(WELL_COURSES) - 1):
        low, high = WELL_COURSES[course], WELL_COURSES[course + 1]
        # Each course breaks joint with the one below it.
        turn = (course % 2) * step / 2 + rng.uniform(-.05, .05)
        for k in range(stones):
            a0 = turn + k * step + .016 + rng.uniform(-.02, .02)
            a1 = turn + (k + 1) * step - .016 + rng.uniform(-.02, .02)
            r = WELL_OUTER + rng.uniform(-.012, .012)
            z0, z1 = low + .012, high - .012 + rng.uniform(-.015, .008)
            p = lambda a, z: Vector((math.cos(a) * r, math.sin(a) * r, z))
            polys.append(([p(a0, z0), p(a1, z0), p(a1, z1), p(a0, z1)], rng.choice(shades)))
    # Coping stones round the top, each its own height, on a dark bed.
    top_bed = WELL_COURSES[-1] + .01
    bed_out, bed_in = ring(.76, top_bed, sides), ring(WELL_INNER, top_bed, sides)
    for k in range(sides):
        n = (k + 1) % sides
        polys.append(([bed_in[k], bed_out[k], bed_out[n], bed_in[n]], 'wall_joint'))
    copes = 10
    for k in range(copes):
        a0 = k * math.tau / copes + .02
        a1 = (k + 1) * math.tau / copes - .02
        top = WELL_TOP + rng.uniform(-.012, .012)
        out = WELL_OUTER + .06 + rng.uniform(-.015, .01)
        key = 'wall_cap' if k % 3 else 'wall_cap_worn'
        corner = lambda a, r, z: Vector((math.cos(a) * r, math.sin(a) * r, z))
        o0, o1 = corner(a0, out, top), corner(a1, out, top + rng.uniform(-.01, .01))
        i0, i1 = corner(a0, WELL_INNER - .03, top), corner(a1, WELL_INNER - .03, top)
        polys.append(([o0, o1, i1, i0], key))
        polys.append(([corner(a0, out, top_bed), corner(a1, out, top_bed), o1, o0], key))
        polys.append(([corner(a1, WELL_INNER - .03, top_bed), corner(a0, WELL_INNER - .03, top_bed), i0, i1], key))
    # The shaft goes down out of sight to the water.
    polys += tube_polys((0, 0, -.6), (0, 0, top_bed), WELL_INNER, WELL_INNER, sides, 'well_shaft', inward=True)
    polys.append((ring(WELL_INNER, -.45, sides), 'well_water'))
    # The windlass: two posts, the roller turning in them with the rope wound on, and its crank.
    for x in (-WELL_POST, WELL_POST):
        polys += tube_polys((x, 0, 0), (x, 0, WELL_ROLLER + .16), .065, .055, 6, 'roof_beam')
        polys.append(([p + Vector((x, 0, 0)) for p in ring(.055, WELL_ROLLER + .16, 6)], 'roof_beam'))
    polys += tube_polys((-WELL_POST - .06, 0, WELL_ROLLER), (WELL_POST + .06, 0, WELL_ROLLER), .06, .06, 6, 'roof_beam')
    # Its axle runs on through the post to the crank, which hung beside it on nothing.
    polys += tube_polys((WELL_POST + .05, 0, WELL_ROLLER), (WELL_POST + .115, 0, WELL_ROLLER), .03, .03, 5, 'roof_beam')
    polys += tube_polys((-.2, 0, WELL_ROLLER), (.14, 0, WELL_ROLLER), .08, .08, 8, 'well_rope')
    crank = WELL_POST + .1
    polys += tube_polys((crank, 0, WELL_ROLLER), (crank, .05, WELL_ROLLER - .26), .025, .025, 4, 'roof_beam')
    polys += tube_polys((crank, .05, WELL_ROLLER - .26), (crank + .12, .05, WELL_ROLLER - .26), .025, .025, 4,
                        'roof_beam')
    # The rope down from the roller to a bucket hung over the shaft.
    bucket_top = 1.36
    polys += tube_polys((-.03, -.07, WELL_ROLLER), (0, 0, bucket_top + .12), .014, .014, 4, 'well_rope')
    polys += tube_polys((-.13, 0, bucket_top), (0, 0, bucket_top + .12), .012, .012, 4, 'well_rope')
    polys += tube_polys((.13, 0, bucket_top), (0, 0, bucket_top + .12), .012, .012, 4, 'well_rope')
    polys += tube_polys((0, 0, bucket_top - .26), (0, 0, bucket_top), .1, .14, 7, 'well_bucket')
    polys += tube_polys((0, 0, bucket_top - .1), (0, 0, bucket_top - .06), .124, .13, 7, 'roof_beam')
    polys.append((ring(.1, bucket_top - .26, 7)[::-1], 'well_bucket'))
    polys.append((ring(.13, bucket_top - .03, 7), 'well_water'))
    # A water jar someone has left standing on the coping.
    jar = Vector((math.cos(2.3) * .68, math.sin(2.3) * .68, WELL_TOP))
    profile = [(0, .06), (.12, .13), (.3, .1), (.38, .045), (.43, .06)]
    for (z0, r0), (z1, r1) in zip(profile, profile[1:]):
        polys += tube_polys(jar + Vector((0, 0, z0)), jar + Vector((0, 0, z1)), r0, r1, 6, 'well_jar')
    polys.append(([jar + Vector((math.cos(k * math.tau / 6) * .055, math.sin(k * math.tau / 6) * .055, .43))
                   for k in range(6)], 'well_shaft'))
    faces_mesh('well', polys)


# The shelter stands on the first one's four posts, its roof as high; the walking grid lets the
# traveler under it, and its back wall stands along Blender -Y, the farm's northern edge.
SHELTER_X = 2.4
SHELTER_Y = 1.6
SHELTER_ROOF = 2.62


def up_face(corners):
    """A face wound to look up, as the roof's fronds are seen from above."""
    a, b, c = corners[0], corners[1], corners[2]
    return corners if (b - a).cross(c - a).z >= 0 else corners[::-1]


def farm_shelter():
    """A field shelter of poles and branches: four rough poles, two beams and rafters, a roof of
    brushwood with cut palm fronds laid across it to dry, a low stone wall at its back and a reed
    mat on the ground under it."""
    rng = random.Random(6401)
    polys = []
    for x in (-SHELTER_X, SHELTER_X):
        for y in (-SHELTER_Y, SHELTER_Y):
            lean = Vector((rng.uniform(-.04, .04), rng.uniform(-.04, .04), 0))
            polys += tube_polys((x, y, 0), Vector((x, y, SHELTER_ROOF - .12)) + lean, .1, .075, 5, 'roof_beam')
    for y in (-SHELTER_Y, SHELTER_Y):
        polys += tube_polys((-SHELTER_X - .25, y, SHELTER_ROOF - .1), (SHELTER_X + .25, y, SHELTER_ROOF - .1 + rng.uniform(-.03, .03)),
                            .08, .07, 5, 'roof_beam')
    for x in (-1.6, 0, 1.6):
        polys += tube_polys((x + rng.uniform(-.06, .06), -SHELTER_Y - .22, SHELTER_ROOF - .01),
                            (x + rng.uniform(-.06, .06), SHELTER_Y + .22, SHELTER_ROOF - .01), .045, .04, 4, 'roof_beam')
    # Brushwood laid over the rafters, which is what the shade is, seen from under it.
    brush = [Vector((-SHELTER_X - .15, -SHELTER_Y - .18, SHELTER_ROOF + .04)),
             Vector((SHELTER_X + .15, -SHELTER_Y - .18, SHELTER_ROOF + .04)),
             Vector((SHELTER_X + .15, SHELTER_Y + .18, SHELTER_ROOF + .04)),
             Vector((-SHELTER_X - .15, SHELTER_Y + .18, SHELTER_ROOF + .04))]
    polys.append((brush, 'roof_brush'))
    # Palm fronds laid across it, butt and tip turn about, each lying a little askew.
    up = Vector((0, 0, 1))
    shades = ('frond_dry', 'frond_dry', 'frond_pale', 'frond_green')
    for k in range(10):
        x = -2.45 + k * .545 + rng.uniform(-.06, .06)
        flip = 1 if k % 2 else -1
        start = Vector((x + rng.uniform(-.1, .1), flip * (SHELTER_Y + .3), SHELTER_ROOF + .05))
        end = Vector((x + rng.uniform(-.15, .15), -flip * (SHELTER_Y + .25), SHELTER_ROOF + .05))
        key = rng.choice(shades)
        segments = 7
        rib = [start.lerp(end, s / segments) + up * (.035 * math.sin(math.pi * s / segments) + rng.uniform(0, .015))
               for s in range(segments + 1)]
        for s in range(1, segments + 1):
            t = s / segments
            a, b = rib[s - 1], rib[s]
            along = (b - a).normalized()
            side = along.cross(up).normalized()
            length = .3 * math.sin(math.pi * (.12 + .8 * t))
            # Cut fronds lie flat, their leaflets swept close along the rib toward the tip.
            for hand in (1, -1):
                # Their tips rest on the brushwood: the whole frond used to hover above it.
                tip = b + side * hand * length * .7 + along * length * 1.1
                tip.z = SHELTER_ROOF + .042
                polys.append((up_face([a, b, tip]), key))
    # A low wall of field stones at the back, against the wind.
    half, thick, height = SHELTER_X + .1, .16, 1.15
    y0 = -SHELTER_Y
    core = [Vector((-half, y0 - thick, 0)), Vector((half, y0 - thick, 0)), Vector((half, y0 + thick, 0)),
            Vector((-half, y0 + thick, 0))]
    lift = Vector((0, 0, height))
    for k in range(4):
        a, b = core[k], core[(k + 1) % 4]
        polys.append(([a, b, b + lift, a + lift], 'wall_joint'))
    palette = ('wall_basalt', 'wall_basalt', 'wall_basalt_light', 'wall_basalt_dark')
    courses = (0, .4, .78, height - .06)
    # Both faces are laid in stones: a turned camera sees the back as plainly as the shade side.
    # The back and the ends draw from their own seed, so the rest of the shelter keeps its shape.
    back = random.Random(6402)
    for side, draw in ((1, rng), (-1, back)):
        for c in range(len(courses) - 1):
            x = -half
            first = draw.uniform(.2, .4) if c % 2 else draw.uniform(.45, .7)
            while x < half - .01:
                end = min(x + (first if x == -half else draw.uniform(.5, .9)), half)
                if half - end < .3:
                    end = half
                yy = y0 + side * (thick + draw.uniform(.012, .026))
                x0, x1 = x + (.012 if x > -half else 0), end - (.012 if end < half else 0)
                z0, z1 = courses[c] + .012, courses[c + 1] - .012 + draw.uniform(-.015, .008)
                face = [Vector((x0, yy, z0)), Vector((x1, yy, z0)), Vector((x1, yy, z1)), Vector((x0, yy, z1))]
                polys.append((face if side < 0 else face[::-1], draw.choice(palette)))
                x = end
    # One stone to a course at each end, through the wall's thickness.
    for side in (1, -1):
        for c in range(len(courses) - 1):
            xx = side * (half + back.uniform(.008, .016))
            z0, z1 = courses[c] + .012, courses[c + 1] - .012
            face = [Vector((xx, y0 - thick, z0)), Vector((xx, y0 + thick, z0)),
                    Vector((xx, y0 + thick, z1)), Vector((xx, y0 - thick, z1))]
            polys.append((face if side > 0 else face[::-1], back.choice(palette)))
    for k in range(4):
        x0, x1 = -half + k * half / 2 + .01, -half + (k + 1) * half / 2 - .01
        top = height + rng.uniform(-.01, .02)
        polys.append(([Vector((x0, y0 - thick - .04, top)), Vector((x1, y0 - thick - .04, top)),
                       Vector((x1, y0 + thick + .04, top)), Vector((x0, y0 + thick + .04, top))],
                      'wall_cap' if k % 2 else 'wall_cap_worn'))
    # A reed mat to sit on in the shade, thrown down a little askew: five strips of uneven
    # breadth sewn edge to edge, in two shades of reed browned with use.
    widths = [rng.uniform(.8, 1.2) for _ in range(5)]
    turn = rng.uniform(.06, .1)
    centre = Vector((0, .4, 0))
    def laid(x, y):
        c, s = math.cos(turn), math.sin(turn)
        return centre + Vector((x * c - (y - .4) * s, x * s + (y - .4) * c, .02))
    x0 = -1.15
    for k, w in enumerate(widths):
        x1 = x0 + 2.3 * w / sum(widths)
        polys.append(([laid(x0, -.35), laid(x1 - .012, -.35), laid(x1 - .012, 1.12), laid(x0, 1.12)],
                      'shelter_reed' if k % 2 else 'shelter_mat_dark'))
        x0 = x1
    faces_mesh('farm_shelter', polys)


# Everything of the signpost stays this close to its middle, the footprint the walking grid
# closes round it, however it is turned; its arm points along -X, the game's +X.
SIGN_REACH = .28


def cairn_stone(centre, radius, height, key, rng):
    """A field stone half sunk in the ground: a ring at its foot, a shoulder and a crown."""
    foot = [centre + Vector((math.cos(a) * radius * rng.uniform(.85, 1.1), math.sin(a) * radius * rng.uniform(.85, 1.1), -.03))
            for a in (k * math.tau / 6 + rng.uniform(-.2, .2) for k in range(6))]
    shoulder = [Vector((p.x * .78 + centre.x * .22, p.y * .78 + centre.y * .22, centre.z + height * .62)) for p in foot]
    crown = centre + Vector((rng.uniform(-.02, .02), rng.uniform(-.02, .02), height))
    polys = []
    for k in range(6):
        n = (k + 1) % 6
        polys.append(([foot[k], foot[n], shoulder[n], shoulder[k]], key))
        polys.append(([shoulder[k], shoulder[n], crown], key))
    return polys


def passage_marker():
    """A signpost by a passage: a rough post in a little cairn of field stones, its arm a split
    board cut to a point and lashed on, and a strip of pale cloth tied at its head. No lettering."""
    rng = random.Random(6501)
    polys = []
    post = Vector((.16, 0, 0))
    top = 1.18
    polys += tube_polys(post, post + Vector((0, 0, top)), .055, .045, 5, 'roof_beam')
    polys.append(([post + Vector((math.cos(k * math.tau / 5) * .045, math.sin(k * math.tau / 5) * .045, top))
                   for k in range(5)], 'roof_beam'))
    # The arm, its point toward the way on.
    outline = [(.21, .9), (-.15, .9), (-.27, .985), (-.15, 1.07), (.21, 1.07)]
    half = .02
    front = [Vector((x, -half, z)) for x, z in outline]
    back = [Vector((x, half, z)) for x, z in outline]
    polys.append((front[::-1], 'sign_board'))
    polys.append((back, 'sign_board'))
    for k in range(len(outline)):
        n = (k + 1) % len(outline)
        polys.append(([back[n], back[k], front[k], front[n]], 'sign_board'))
    polys += tube_polys(post + Vector((0, 0, .955)), post + Vector((0, 0, 1.015)), .066, .066, 5, 'well_rope')
    # The pale cloth that marks a deliberate way, tied at the post's head and hanging down.
    tie = post + Vector((0, -.05, top - .04))
    hang = [tie + Vector((.045, 0, 0)), tie + Vector((-.045, 0, 0)),
            tie + Vector((-.05, -.03, -.2)), tie + Vector((.035, -.04, -.2)),
            tie + Vector((-.03, -.055, -.33)), tie + Vector((.025, -.06, -.31))]
    polys.append(([hang[0], hang[1], hang[2], hang[3]], 'sign_cloth'))
    polys.append(([hang[3], hang[2], hang[4], hang[5]], 'sign_cloth'))
    # A little cairn holds the post upright.
    shades = ('quay_pale', 'quay_grey', 'wall_basalt_light', 'quay_worn')
    for k, (x, y, r, h) in enumerate(((.12, -.09, .1, .16), (.07, .09, .1, .14), (.18, .07, .07, .12),
                                       (-.04, -.06, .08, .1))):
        polys += cairn_stone(Vector((x, y, 0)), r, h, shades[k], rng)
    faces_mesh('passage_marker', polys)


# The oven's clay stands as the first one's did: its face at the mouth this far from its middle,
# where the fire is drawn across the opening (`ovenMouth` in the game), on a hearth this high.
OVEN_FACE = .8
OVEN_HEARTH = .14
# (height, radius) up the clay from the hearth: straight where the mouth is, then drawn in to the
# smoke hole at the top.
OVEN_PROFILE = ((OVEN_HEARTH, OVEN_FACE), (.4, OVEN_FACE), (.68, OVEN_FACE), (.9, .74), (1.12, .63),
                (1.32, .47), (1.47, .3), (1.55, .17))


def oven_radius(z):
    for (z0, r0), (z1, r1) in zip(OVEN_PROFILE, OVEN_PROFILE[1:]):
        if z <= z1:
            return r0 + (r1 - r0) * (z - z0) / (z1 - z0)
    return OVEN_PROFILE[-1][1]


def on_clay(x, z, proud):
    """A point on the oven's front, its face bent round the clay, `proud` of it."""
    r = oven_radius(z)
    return Vector((x, -(math.sqrt(max(r * r - x * x, 0)) + proud), z))


def arch(half, sill, shoulder, crown):
    return [(-half, sill), (half, sill), (half, shoulder), (half * .7, (shoulder + crown) / 2 + .03),
            (0, crown), (-half * .7, (shoulder + crown) / 2 + .03), (-half, shoulder)]


def oven():
    """A bread oven of the kind a household built: clay laid up in coils on a stone hearth, drawn
    in to a smoke hole at the top, a rounded mouth black inside with the soot over it, the stone
    that closes it leaned beside it, ash raked out onto the hearth and sticks for the fire."""
    rng = random.Random(6601)
    polys = []
    sides = 14
    rings = []
    for i, (z, r) in enumerate(OVEN_PROFILE):
        # By hand: the clay above the mouth is a little out of true.
        wobble = (lambda: rng.uniform(-.025, .025)) if z > .75 else (lambda: 0)
        rings.append([Vector((math.cos(k * math.tau / sides + math.pi / sides) * (r + wobble()),
                              math.sin(k * math.tau / sides + math.pi / sides) * (r + wobble()), z))
                      for k in range(sides)])
    coils = ('oven_clay', 'oven_clay_light', 'oven_clay', 'oven_clay_dark', 'oven_clay_light', 'oven_clay',
             'oven_clay_dark')
    for i in range(len(rings) - 1):
        for k in range(sides):
            n = (k + 1) % sides
            polys.append(([rings[i][k], rings[i][n], rings[i + 1][n], rings[i + 1][k]], coils[i]))
    polys.append((rings[-1], 'oven_clay_dark'))
    # The mouth, rounded over, with the soot it has breathed out on the clay above it.
    def bent(outline, proud, key):
        points = [on_clay(x, z, proud) for x, z in outline]
        middle = on_clay(0, sum(z for _, z in outline) / len(outline), proud)
        for k in range(len(points)):
            polys.append(([middle, points[(k + 1) % len(points)], points[k]], key))
    bent(arch(.36, OVEN_HEARTH + .01, .5, .78), .006, 'oven_soot')
    bent(arch(.27, OVEN_HEARTH + .01, .44, .62), .012, 'oven_dark')
    # The hearth: flat stones round the oven's foot, reaching out in front of the mouth.
    stones = (((-.95, -1.38), (0, -1.38), (0, -.62), (-.95, -.62)), ((0, -1.38), (.95, -1.38), (.95, -.62), (0, -.62)),
              ((-.95, -.62), (.95, -.62), (.95, .9), (-.95, .9)))
    for k, outline in enumerate(stones):
        corners = [Vector((x, y, 0)) for x, y in outline]
        centre = sum(corners, Vector()) / 4
        corners = [c + (centre - c).normalized() * .02 for c in corners]
        top = [Vector((c.x, c.y, OVEN_HEARTH + rng.uniform(-.006, .004))) for c in corners]
        key = ('quay_pale', 'quay_grey', 'quay_worn')[k]
        polys.append((top, key))
        for j in range(4):
            a, b = top[j], top[(j + 1) % 4]
            polys.append(([Vector((a.x, a.y, 0)), Vector((b.x, b.y, 0)), b, a], key))
    # Ash raked out of the mouth onto the hearth.
    ash = [Vector((math.cos(a) * .32 * rng.uniform(.8, 1.1), -1.0 + math.sin(a) * .2 * rng.uniform(.8, 1.1),
                   OVEN_HEARTH + .008)) for a in (k * math.tau / 7 for k in range(7))]
    polys.append((ash, 'oven_ash'))
    # The stone that closes the mouth, leaned against the clay beside it.
    foot0, foot1 = Vector((.5, -.86, OVEN_HEARTH)), Vector((.8, -.62, OVEN_HEARTH))
    top0, top1 = Vector((.46, -.7, .66)), Vector((.72, -.5, .62))
    thick = Vector((0, .05, 0))
    polys.append(([foot0, foot1, top1, top0], 'quay_grey'))
    polys.append(([top0 + thick, top1 + thick, foot1 + thick, foot0 + thick], 'quay_grey'))
    polys.append(([top0, top1, top1 + thick, top0 + thick], 'quay_pale'))
    # Sticks for the fire laid by its side.
    for k, (y0, y1, z) in enumerate(((-.55, .35, .18), (-.5, .4, .18), (-.52, .3, .24))):
        x = -.84 + k * .06
        polys += tube_polys((x, y0, z), (x + rng.uniform(-.05, .05), y1, z + rng.uniform(-.01, .02)), .035, .03, 4,
                            'roof_beam')
    faces_mesh('oven', polys)


# The doorway keeps the first one's frame: three metres of wall, 0.35 m thick, with an opening
# 1.4 m wide and 2.3 m high, which the rooms and the lanes walk through.
DOOR_HALF = .7
DOOR_HEAD = 2.3
DOOR_SIDE = 1.5


def doorway():
    """A gateway in plastered walling: jambs dressed in basalt quoins at the opening, a lintel of
    three poles with their ends showing, plaster over it and a coping on top."""
    box, beam = kit_common.box, kit_common.beam
    for side in (-1, 1):
        mid = side * (DOOR_HALF + DOOR_SIDE) / 2
        box('door_jamb', (mid, 0, 1.25), (DOOR_SIDE - DOOR_HALF, .35, 2.5), 'plaster')
        # A footing course of basalt where the splash wears the plaster away.
        box('door_footing', (mid + side * .01, 0, .14), (DOOR_SIDE - DOOR_HALF + .02, .39, .28), 'stone')
        # Dressed quoins up the opening, long and short by turns, a shade apart.
        for k in range(6):
            z = .28 + k * (DOOR_HEAD - .28) / 6
            long = k % 2 == 0
            width = .36 if long else .24
            box('door_quoin', (side * (DOOR_HALF + width / 2), 0, z + .16), (width, .39, .3),
                'wall_basalt' if long else 'wall_basalt_light')
    # The lintel: three poles across the opening, bedded in the jambs, their ends proud of them.
    for y in (-.12, 0, .12):
        beam('door_lintel', (-DOOR_SIDE - .06, y, DOOR_HEAD + .09), (DOOR_SIDE + .06, y, DOOR_HEAD + .09), .088,
             'wood', 7, .95)
    # The walling over it is set back from the poles, so they stand out in front of it.
    box('door_head', (0, 0, 2.62), (2 * DOOR_SIDE, .26, .4), 'plaster')
    box('door_coping', (0, 0, 2.88), (2 * DOOR_SIDE + .06, .42, .12), 'sandstone', .025)


# The first gate: two posts 2.8 m apart and 1.25 m high, its rails across the passage between them.
GATE_POST = 1.4
GATE_HEIGHT = 1.25


def outward_prism(front, thick, key):
    """A flat board cut to the outline `front` (x, z, from its foot round), `thick` deep behind
    the plane y=0, every face turned outward; its foot, on the rail, is left open."""
    centre = Vector((sum(x for x, _ in front) / len(front), thick / 2, sum(z for _, z in front) / len(front)))
    near = [Vector((x, 0, z)) for x, z in front]
    far = [Vector((x, thick, z)) for x, z in front]
    faces = [near, far] + [[near[k], near[k + 1], far[k + 1], far[k]] for k in range(1, len(front) - 1)] + \
        [[near[-1], near[0], far[0], far[-1]]]
    polys = []
    for corners in faces:
        mid = sum(corners, Vector()) / len(corners)
        normal = (corners[1] - corners[0]).cross(corners[2] - corners[0])
        polys.append((corners if normal.dot(mid - centre) > 0 else list(reversed(corners)), key))
    return polys


def gate():
    """A field gate across a passage: two leaves of split palings cut to points, nailed to a rail
    top and bottom with a brace between, hung on rough posts by rope and tied shut in the middle."""
    rng = random.Random(7307)
    box, beam = kit_common.box, kit_common.beam
    for side in (-1, 1):
        beam('gate_post', (side * GATE_POST, 0, 0), (side * GATE_POST, 0, GATE_HEIGHT), .072, 'roof_beam', 7, .85)
    polys = []
    pitch, width, thick = .18, .14, .028
    for side in (-1, 1):
        inner, outer = side * .03, side * (GATE_POST - .09)
        span = abs(outer - inner)
        count = round(span / pitch)
        for k in range(count):
            mid = inner + side * (k + .5) * span / count
            x0, x1 = mid - width / 2 + rng.uniform(-.012, .008), mid + width / 2 + rng.uniform(-.008, .012)
            top = 1.04 + rng.uniform(-.05, .05)
            point = top + rng.uniform(.05, .1)
            outline = [(x0, .08), (x1, .08), (x1, top), ((x0 + x1) / 2 + rng.uniform(-.025, .025), point), (x0, top)]
            polys += outward_prism(outline, thick, 'paling_pale' if rng.random() < .4 else 'paling')
        # Rails behind the palings, top and bottom, and a brace from the hinge foot up to the latch.
        for z in (.3, .92):
            box('gate_rail', ((inner + outer) / 2, thick + .022, z), (span, .044, .09), 'gate_rail')
        beam('gate_brace', (outer, thick + .016, .34), (inner + side * .08, thick + .016, .88), .034, 'gate_rail', 4, 1)
        # Rope hung over the post at the top and the foot, the gate's hinges.
        for z in (.3, .92):
            box('gate_hinge', (side * (GATE_POST - .05), .0, z), (.15, .155, .05), 'well_rope')
    faces_mesh('gate_palings', polys)
    # Tied shut over the two middle palings.
    box('gate_tie', (0, thick / 2, .98), (.17, .1, .045), 'well_rope')
    box('gate_tie', (0, thick / 2, .9), (.15, .095, .035), 'well_rope')


# A room's wall keeps the first one's three metres of length and of height and its thickness.
ROOM_HALF = 1.5
ROOM_THICK = .15
ROOM_HEIGHT = 3.0
ROOM_DADO = (.012, .32, .62, .92)


def room_wall():
    """One wall of a house's room: three courses of basalt field stones along its foot, and
    above them mud plaster laid on in patches of three shades; a timber band near the top, pegs
    to hang things on, and a rough plastered top, which shows when the camera looks down into
    the room. Rooms set walls side by side, so nothing on it is singular enough to repeat."""
    rng = random.Random(6131)
    kit_common.box('wall_core', (0, 0, ROOM_DADO[-1] / 2 + .01), (ROOM_HALF * 2, ROOM_THICK * 2, ROOM_DADO[-1] + .02),
                   'wall_joint')
    kit_common.box('wall_body', (0, 0, (ROOM_DADO[-1] + ROOM_HEIGHT - .05) / 2),
                   (ROOM_HALF * 2, ROOM_THICK * 2, ROOM_HEIGHT - .05 - ROOM_DADO[-1]), 'room_plaster')
    stones(ROOM_HALF, ROOM_THICK, ROOM_DADO, seed=6133)
    # The plaster: a grid of patches, their seams wandering, each patch a shade of its own.
    cols, rows = 6, 3
    low, high = ROOM_DADO[-1] - .01, ROOM_HEIGHT - .05
    xs = [-ROOM_HALF + k * 2 * ROOM_HALF / cols for k in range(cols + 1)]
    zs = [low + k * (high - low) / rows for k in range(rows + 1)]
    polys = []
    for side in (-1, 1):
        grid = [[Vector((x + (rng.uniform(-.09, .09) if 0 < i < cols else 0), 0,
                         z + (rng.uniform(-.08, .08) if 0 < j < rows else 0)))
                 for j, z in enumerate(zs)] for i, x in enumerate(xs)]
        for i in range(cols):
            for j in range(rows):
                corners = [grid[i][j], grid[i + 1][j], grid[i + 1][j + 1], grid[i][j + 1]]
                out = ROOM_THICK + .008 + rng.uniform(0, .006)
                quad = [Vector((c.x, side * out, c.z)) for c in corners]
                key = rng.choice(('room_plaster', 'room_plaster', 'room_plaster_pale', 'room_plaster_dark'))
                polys.append((quad if side < 0 else quad[::-1], key))
    faces_mesh('room_plaster', polys)
    # The timber band, and two pegs on each face.
    for side in (-1, 1):
        kit_common.box('room_band', (0, side * (ROOM_THICK + .02), 2.73), (ROOM_HALF * 2 - .02, .03, .1), 'room_timber')
        for x in (-.7, .9):
            kit_common.beam('room_peg', (x, side * (ROOM_THICK + .01), 1.72), (x, side * (ROOM_THICK + .09), 1.75), .018,
                            'room_timber', 4, .8)
    # The rough top, lime-plastered and a little uneven.
    top = kit_common.box('room_top', (0, 0, ROOM_HEIGHT - .03), (ROOM_HALF * 2, ROOM_THICK * 2 + .03, .06), 'room_plaster_pale')
    for v in top.data.vertices:
        if v.co.z > 0:
            v.co.z -= rng.uniform(0, .015)
    top.data.update()


def roof_edge():
    """What a cut-away roof leaves along one wall of a room: three pole beams bedded in the wall's
    top and sawn off short, brushwood laid across them, and the packed mud over that, broken off
    raggedly toward the room, which lies at -Y. It stands on the floor as the wall does."""
    rng = random.Random(8117)
    base = ROOM_HEIGHT - .02
    r = .085
    for x in (-1.02, .0, .98):
        x += rng.uniform(-.04, .04)
        end = -.62 - rng.uniform(0, .09)
        kit_common.beam('edge_beam', (x, ROOM_THICK - .02, base + r), (x + rng.uniform(-.03, .03), end, base + r - .015),
                        r, 'roof_beam', 7, .92)
        # The sawn end, pale, facing the room.
        ring = [Vector((x + math.cos(k * math.tau / 7) * r * .8, end - .006, base + r - .015 + math.sin(k * math.tau / 7) * r * .8))
                for k in range(7)]
        faces_mesh('edge_beam_end', [(ring, 'roof_beam_end')])
    bed = base + r * 2
    # Brushwood across the beams, the outermost sticks showing past the mud.
    for i, y in enumerate((-.5, -.43, -.35, -.28)):
        for x0, x1 in ((-ROOM_HALF, -.05 + rng.uniform(-.2, .2)), (.02, ROOM_HALF)):
            z = bed + .004 + rng.uniform(0, .008)
            kit_common.beam('edge_brush', (x0, y + rng.uniform(-.03, .03), z), (x1, y + rng.uniform(-.03, .03), z),
                            .024, 'roof_brush', 4, .8)
    # The mud over it: an uneven top, its edge toward the room broken.
    cols = 9
    under, top = bed + .015, bed + .125
    xs = [-ROOM_HALF + 2 * ROOM_HALF * k / cols for k in range(cols + 1)]
    lip = [-.27 + (rng.uniform(-.1, .1) if 0 < k < cols else 0) for k in range(cols + 1)]
    mid = [-.05 + (rng.uniform(-.04, .04) if 0 < k < cols else 0) for k in range(cols + 1)]
    back = ROOM_THICK + .02
    polys = []
    shades = ('roof_mud', 'roof_mud', 'roof_mud_pale', 'roof_mud_dark')

    def lift(k):
        return top + (rng.uniform(-.012, .012) if 0 < k < cols else 0)

    tops = [(lift(k) - .03, lift(k), top) for k in range(cols + 1)]
    for k in range(cols):
        a, b = k, k + 1
        polys.append(([Vector((xs[a], lip[a], tops[a][0])), Vector((xs[b], lip[b], tops[b][0])),
                       Vector((xs[b], mid[b], tops[b][1])), Vector((xs[a], mid[a], tops[a][1]))], rng.choice(shades)))
        polys.append(([Vector((xs[a], mid[a], tops[a][1])), Vector((xs[b], mid[b], tops[b][1])),
                       Vector((xs[b], back, top)), Vector((xs[a], back, top))], rng.choice(shades)))
        # Broken through, toward the room, and flush with the wall behind.
        polys.append(([Vector((xs[a], lip[a], under)), Vector((xs[b], lip[b], under)),
                       Vector((xs[b], lip[b], tops[b][0])), Vector((xs[a], lip[a], tops[a][0]))], 'roof_mud_dark'))
        polys.append(([Vector((xs[b], back, base)), Vector((xs[a], back, base)),
                       Vector((xs[a], back, top)), Vector((xs[b], back, top))], 'roof_mud_dark'))
    for k, x in ((0, -ROOM_HALF), (cols, ROOM_HALF)):
        side = [Vector((x, back, under)), Vector((x, lip[k], under)), Vector((x, lip[k], tops[k][0])),
                Vector((x, mid[k], tops[k][1])), Vector((x, back, top))]
        polys.append((side if k == 0 else side[::-1], 'roof_mud_dark'))
    faces_mesh('edge_mud', polys)


# The spring's channels and basins: dressed limestone, the bed a darker, damp stone, the foot of
# each inner face stained where water runs, and the ochre band laid on the bed at an open end.
CHANNEL_STONE = ('chan_stone', 'chan_stone', 'chan_stone_light', 'chan_stone_dark', 'chan_stone_worn')
CHANNEL_CHAMFER = .024


def outward(corners, centre):
    """Corners turned so the face looks away from `centre`."""
    a, b, c = (Vector(p) for p in corners[:3])
    normal = (b - a).cross(c - a)
    middle = sum((Vector(p) for p in corners), Vector()) / len(corners)
    return corners if normal.dot(middle - Vector(centre)) >= 0 else corners[::-1]


def dressed_block(polys, x0, x1, y0, y1, top, key, inner=None, damp=0.0, foot=-.02, chamfer=CHANNEL_CHAMFER,
                  under=False):
    """A dressed stone: its top drawn in from each edge by a chamfer, its sides down into the
    ground, and an underside only where it is laid overhead (`under`). `inner` names the side
    ('-x', '+x', '-y', '+y') that faces the water, whose foot is stained dark up to `damp`."""
    c = min(chamfer, (x1 - x0) / 3, (y1 - y0) / 3)
    centre = ((x0 + x1) / 2, (y0 + y1) / 2, (foot + top) / 2)
    edge = top - c
    polys.append((outward([(x0 + c, y0 + c, top), (x1 - c, y0 + c, top), (x1 - c, y1 - c, top),
                           (x0 + c, y1 - c, top)], centre), key))
    outer = [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
    inset = [(x0 + c, y0 + c), (x1 - c, y0 + c), (x1 - c, y1 - c), (x0 + c, y1 - c)]
    if under:
        polys.append((outward([(x, y, foot) for x, y in outer], centre), key))
    names = ('-y', '+x', '+y', '-x')
    for i in range(4):
        (ax, ay), (bx, by) = outer[i], outer[(i + 1) % 4]
        (px, py), (qx, qy) = inset[i], inset[(i + 1) % 4]
        polys.append((outward([(ax, ay, edge), (bx, by, edge), (qx, qy, top), (px, py, top)], centre), key))
        if names[i] == inner and damp > foot:
            polys.append((outward([(ax, ay, foot), (bx, by, foot), (bx, by, damp), (ax, ay, damp)], centre),
                          'chan_damp'))
            polys.append((outward([(ax, ay, damp), (bx, by, damp), (bx, by, edge), (ax, ay, edge)], centre), key))
        else:
            polys.append((outward([(ax, ay, foot), (bx, by, foot), (bx, by, edge), (ax, ay, edge)], centre), key))


def coursed_run(polys, rng, x0, x1, y0, y1, top, inner=None, damp=0.0, short=.26, long=.5):
    """A wall of dressed blocks along the longer side of its footprint, each its own length,
    shade and set, a little proud or back and a hair lower or higher at the top, over a dark core
    that shows in the joints between them."""
    along_x = x1 - x0 >= y1 - y0
    start, end = (x0, x1) if along_x else (y0, y1)
    cuts = [start]
    while end - cuts[-1] > long:
        cuts.append(cuts[-1] + rng.uniform(short, long))
    if len(cuts) > 1 and end - cuts[-1] < short * .6:
        cuts.pop()
    cuts.append(end)
    # The core, drawn in from both faces, only its long faces and top: the joints are all of it
    # that shows. It stands clear of the block set furthest back, or the two would shimmer.
    lo, hi = (y0, y1) if along_x else (x0, x1)
    core_top = top - .04
    for v in (lo + .016, hi - .016):
        corners = ([(start, v, -.02), (end, v, -.02), (end, v, core_top), (start, v, core_top)] if along_x
                   else [(v, start, -.02), (v, end, -.02), (v, end, core_top), (v, start, core_top)])
        centre = ((x0 + x1) / 2, (y0 + y1) / 2, 0)
        polys.append((outward(corners, centre), 'chan_joint'))
    last = None
    for i, (a, b) in enumerate(zip(cuts, cuts[1:])):
        a += .009 if i else 0
        b -= .009 if b < end else 0
        height = top - rng.uniform(0, .026)
        key = rng.choice([k for k in CHANNEL_STONE if k != last])
        last = key
        set_in = rng.uniform(-.008, .008)
        if along_x:
            dressed_block(polys, a, b, y0 - set_in, y1 + set_in, height, key, inner, damp)
        else:
            dressed_block(polys, x0 - set_in, x1 + set_in, a, b, height, key, inner, damp)


def bed_slabs(polys, rng, x0, x1, y0, y1, top, across_x):
    """The bed of the channel, flags laid end to end along its run, darker where water stands."""
    start, end = (x0, x1) if across_x else (y0, y1)
    cuts = [start]
    while end - cuts[-1] > .5:
        cuts.append(cuts[-1] + rng.uniform(.3, .46))
    if len(cuts) > 1 and end - cuts[-1] < .18:
        cuts.pop()
    cuts.append(end)
    for a, b in zip(cuts, cuts[1:]):
        key = rng.choice(('chan_bed', 'chan_bed', 'chan_bed_dark'))
        h = top - rng.uniform(0, .006)
        if across_x:
            dressed_block(polys, a, b, y0, y1, h, key, chamfer=.012)
        else:
            dressed_block(polys, x0, x1, a, b, h, key, chamfer=.012)


def ochre_band(polys, x0, x1, y0, y1):
    """The ochre band laid on the bed at an open end, which shows where water may run on."""
    polys.append(([(x0, y0, .128), (x1, y0, .128), (x1, y1, .128), (x0, y1, .128)], 'chan_ochre'))


def channel(shape):
    """One length of the spring's channel, straight or turning a corner: an open bed of damp flags
    between two walls of dressed limestone blocks, each a shade of its own, their tops chamfered
    and a little uneven, the foot of each inner face stained where water runs. The bed and
    walls stand exactly where the first ones did, so the water and the ochre bands that mark
    each open end lie as they did."""
    rng = random.Random(6131 if shape == 'straight' else 6137)
    polys = []
    if shape == 'straight':
        bed_slabs(polys, rng, -.29, .29, -1, 1, .12, False)
        coursed_run(polys, rng, -.41, -.29, -1, 1, .34, '+x', .17)
        coursed_run(polys, rng, .29, .41, -1, 1, .34, '-x', .17)
        for y in (-.86, .86):
            ochre_band(polys, -.26, .26, y - .045, y + .045)
    else:
        bed_slabs(polys, rng, -.29, .29, -1, .29, .12, False)
        bed_slabs(polys, rng, .29, 1, -.29, .29, .12, True)
        coursed_run(polys, rng, -.41, -.29, -1, .41, .34, '+x', .17)
        coursed_run(polys, rng, -.29, 1, .29, .41, .34, '-y', .17)
        coursed_run(polys, rng, .29, .41, -1, -.29, .34, '-x', .17)
        coursed_run(polys, rng, .41, 1, -.41, -.29, .34, '+y', .17)
        ochre_band(polys, -.26, .26, -.86 - .045, -.86 + .045)
        ochre_band(polys, .86 - .045, .86 + .045, -.26, .26)
    faces_mesh('channel_' + shape, polys)


def water_basin():
    """A basin the spring fills, at the end of a branch of the channel: a floor of damp flags in
    walls of dressed limestone higher than the channel's, open on its west side to a short lip of
    channel with the ochre band on it, the foot of each inner face stained where water stands."""
    rng = random.Random(6139)
    polys = []
    bed_slabs(polys, rng, -.62, .62, -.62, .62, .16, True)
    bed_slabs(polys, rng, -1.1, -.62, -.29, .29, .16, True)
    coursed_run(polys, rng, -.8, .8, -.78, -.62, .48, '+y', .22, .36, .62)
    coursed_run(polys, rng, -.8, .8, .62, .78, .48, '-y', .22, .36, .62)
    coursed_run(polys, rng, .62, .78, -.62, .62, .48, '-x', .22, .36, .62)
    for sign in (-1, 1):
        y0, y1 = sorted((sign * .35, sign * .62))
        dressed_block(polys, -.78, -.62, y0, y1, .48 - rng.uniform(0, .02), rng.choice(CHANNEL_STONE),
                      '+x', .22)
    polys.append(([(-.96, -.26, .168), (-.88, -.26, .168), (-.88, .26, .168), (-.96, .26, .168)], 'chan_ochre'))
    faces_mesh('water_basin', polys)


# A house: the first ones' footprints, wall heights and doors. The parapet stands this high above
# the walls' height, the roof's mud lies this high, and the basalt plinth stands this high.
HOUSE_PARAPET = .5
HOUSE_ROOF = .12
HOUSE_PLINTH = .5
HOUSE_PARAPET_THICK = .18


class Box:
    """The four faces of an upright box of wall, to lay things on by face, along and up."""

    def __init__(self, cx, cy, hw, hd):
        self.cx, self.cy, self.hw, self.hd = cx, cy, hw, hd

    def half(self, face):
        return self.hw if face in ('-y', '+y') else self.hd

    def at(self, face, u, z, off=0.0):
        if face == '-y':
            return Vector((self.cx + u, self.cy - self.hd - off, z))
        if face == '+y':
            return Vector((self.cx - u, self.cy + self.hd + off, z))
        if face == '-x':
            return Vector((self.cx - self.hw - off, self.cy - u, z))
        return Vector((self.cx + self.hw + off, self.cy + u, z))

    def quad(self, polys, face, u0, u1, z0, z1, off, key):
        """A flat rectangle on a face, looking out from it."""
        corners = [self.at(face, u0, z0, off), self.at(face, u1, z0, off), self.at(face, u1, z1, off),
                   self.at(face, u0, z1, off)]
        polys.append((outward(corners, (self.cx, self.cy, (z0 + z1) / 2)), key))

    def block(self, polys, face, u0, u1, z0, z1, off, depth, key):
        """A small block standing out from a face: its front, top, underside and two ends."""
        centre = (self.at(face, (u0 + u1) / 2, (z0 + z1) / 2, off - depth / 2))
        front = [self.at(face, u, z, off) for u, z in ((u0, z0), (u1, z0), (u1, z1), (u0, z1))]
        back = [self.at(face, u, z, off - depth) for u, z in ((u0, z0), (u1, z0), (u1, z1), (u0, z1))]
        for a, b in ((0, 1), (1, 2), (2, 3), (3, 0)):
            polys.append((outward([back[a], back[b], front[b], front[a]], centre), key))
        polys.append((outward(front, centre), key))


FACES = ('-y', '+x', '+y', '-x')


def plaster(polys, rng, box, face, z0, z1, holes=()):
    """Mud plaster laid on a face in patches of three shades, their seams wandering. `holes` are
    (u0, u1, z0, z1) spans left bare for a door, where the plinth is not either."""
    half = box.half(face)
    cols = max(2, round(2 * half / .66))
    rows = max(1, round((z1 - z0) / .62))
    us = [-half + k * 2 * half / cols for k in range(cols + 1)]
    zs = [z0 + k * (z1 - z0) / rows for k in range(rows + 1)]
    grid = [[(u + (rng.uniform(-.09, .09) if 0 < i < cols else 0), z + (rng.uniform(-.08, .08) if 0 < j < rows else 0))
             for j, z in enumerate(zs)] for i, u in enumerate(us)]
    # Patches that meet at a corner share how far it stands out, and at the wall's own edges
    # none does: each with its own, the seams between them opened as fine bright lines.
    proud = {}
    for i in range(cols):
        for j in range(rows):
            corners = [(i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)]
            key = rng.choice(('room_plaster', 'room_plaster', 'room_plaster_pale', 'room_plaster_dark'))
            for corner in corners:
                out = rng.uniform(0, .004)
                proud.setdefault(corner, out if 0 < corner[0] < cols and 0 < corner[1] < rows else 0)
            pts = [box.at(face, *grid[a][b], proud[(a, b)]) for a, b in corners]
            polys.append((outward(pts, (box.cx, box.cy, (z0 + z1) / 2)), key))


def plinth(polys, rng, box, face, gaps=()):
    """Two courses of basalt field stones along the foot of a face, a little proud of the dark
    core behind them, breaking joint, left open where a door is."""
    half = box.half(face)
    spans = [(-half, half)]
    for g0, g1 in gaps:
        spans = [piece for a, b in spans for piece in ((a, min(b, g0)), (max(a, g1), b)) if piece[1] - piece[0] > .05]
    courses = (-.02, .25, HOUSE_PLINTH)
    for a, b in spans:
        box.quad(polys, face, a, b, -.02, HOUSE_PLINTH, 0, 'wall_joint')
        for c in range(len(courses) - 1):
            low, high = courses[c], courses[c + 1]
            u = a
            first = rng.uniform(.18, .32) if c % 2 else rng.uniform(.34, .52)
            while u < b - .01:
                end = min(u + (first if u == a else rng.uniform(.3, .55)), b)
                if b - end < .16:
                    end = b
                u0 = u + (JOINT / 2 if u > a else 0)
                u1 = end - (JOINT / 2 if end < b else 0)
                key = rng.choice(('wall_basalt', 'wall_basalt', 'wall_basalt_light', 'wall_basalt_dark'))
                box.quad(polys, face, u0, u1, low + JOINT / 2, high - JOINT / 2 + rng.uniform(-.012, .006),
                         rng.uniform(.014, .03), key)
                u = end


def quoins(polys, rng, box, z0, z1):
    """Dressed sandstone at each corner, showing on both faces, long and short by turns up the
    wall so they bond."""
    z, k = z0, 0
    while z + .2 < z1:
        top = min(z + .28, z1)
        for face in FACES:
            half = box.half(face)
            for end in (-1, 1):
                length = .34 if (k + FACES.index(face) + (end > 0)) % 2 else .19
                key = rng.choice(('wall_cap', 'wall_cap', 'wall_cap_worn'))
                u0, u1 = (half - length, half + .022) if end > 0 else (-half - .022, -half + length)
                box.block(polys, face, u0, u1, z + JOINT / 2, top - JOINT / 2, .022, .05, key)
        z, k = top, k + 1


def mud_roof(polys, rng, box, z, inset):
    """Packed mud inside the parapet, mottled where it was patched."""
    hw, hd = box.hw - inset, box.hd - inset
    cols, rows = max(2, round(2 * hw / .8)), max(2, round(2 * hd / .8))
    xs = [-hw + k * 2 * hw / cols for k in range(cols + 1)]
    ys = [-hd + k * 2 * hd / rows for k in range(rows + 1)]
    grid = [[Vector((box.cx + x + (rng.uniform(-.12, .12) if 0 < i < cols else 0),
                     box.cy + y + (rng.uniform(-.12, .12) if 0 < j < rows else 0),
                     z + (rng.uniform(-.012, .012) if 0 < i < cols and 0 < j < rows else 0)))
             for j, y in enumerate(ys)] for i, x in enumerate(xs)]
    for i in range(cols):
        for j in range(rows):
            quad = [grid[i][j], grid[i + 1][j], grid[i + 1][j + 1], grid[i][j + 1]]
            polys.append((quad, rng.choice(('roof_mud', 'roof_mud', 'roof_mud_pale', 'roof_mud_dark'))))


def parapet(polys, rng, box, roof, top, thick):
    """The parapet round the roof: its inner faces plastered down to the mud, and its top capped
    rough and a little uneven."""
    inner = Box(box.cx, box.cy, box.hw - thick, box.hd - thick)
    for face in FACES:
        half = inner.half(face)
        corners = [inner.at(face, u, z) for u, z in ((-half, roof), (half, roof), (half, top), (-half, top))]
        # Turned to look in, toward the roof.
        polys.append((outward(corners, (box.cx, box.cy, (roof + top) / 2))[::-1],
                      rng.choice(('room_plaster', 'room_plaster_dark'))))
    for face in FACES:
        half, ihalf = box.half(face), inner.half(face)
        cuts = [-1.0, -.35 + rng.uniform(-.1, .1), .3 + rng.uniform(-.1, .1), 1.0]
        for a, b in zip(cuts, cuts[1:]):
            lift = top + rng.uniform(-.012, .01)
            quad = [box.at(face, a * half, lift), box.at(face, b * half, lift),
                    inner.at(face, b * ihalf, lift), inner.at(face, a * ihalf, lift)]
            polys.append((outward(quad, (box.cx, box.cy, -50)), 'room_plaster_pale'))


def beam_ends(polys, rng, box, z, xs, reach=.22, half=.07):
    """The ends of the roof's beams, standing out from the front and back walls."""
    for face in ('-y', '+y'):
        for x in xs:
            u = x if face == '-y' else -x
            u += rng.uniform(-.02, .02)
            box.block(polys, face, u - half, u + half, z - half, z + half, reach, reach, 'roof_beam')


def window(polys, box, face, u, z, width, height, bars=3):
    """A small window: its dark opening, wooden bars across it, a timber lintel and a stone sill."""
    box.quad(polys, face, u - width / 2, u + width / 2, z - height / 2, z + height / 2, .008, 'wall_joint')
    for k in range(bars):
        bu = u - width / 2 + (k + 1) * width / (bars + 1)
        box.block(polys, face, bu - .02, bu + .02, z - height / 2, z + height / 2, .03, .03, 'gate_rail')
    box.block(polys, face, u - width / 2 - .1, u + width / 2 + .1, z + height / 2, z + height / 2 + .12, .07, .08,
              'room_timber')
    box.block(polys, face, u - width / 2 - .04, u + width / 2 + .04, z - height / 2 - .06, z - height / 2, .05, .06,
              'wall_cap_worn')


def door(polys, rng, box, d):
    """The door: a dark opening, a door of three planks standing a little open, a heavy lintel and
    a worn threshold stone before it."""
    box.quad(polys, '-y', -.415, .415, 0, 1.55, .008, 'wall_joint')
    # The plinth stops a little short of it on each side, and nothing else closes the wall there.
    for a, b in ((-.46, -.415), (.415, .46)):
        box.quad(polys, '-y', a, b, 0, HOUSE_PLINTH, .008, 'wall_joint')
    planks = (-.11, .045, .2, .355)
    for k, (a, b) in enumerate(zip(planks, planks[1:])):
        box.block(polys, '-y', a + .004, b - .004, .05, 1.42 - k * .012, .045, .035,
                  ('gate_rail', 'paling', 'gate_rail')[k])
    box.block(polys, '-y', -.62, .62, 1.55, 1.72, .1, .14, 'room_timber')
    # Two stones before it, worn hollow by feet, set a little out of line with each other.
    for k, (a, b, reach) in enumerate(((-.58, -.02, .5), (.0, .56, .44))):
        dressed_block(polys, a, b, -d / 2 - reach, -d / 2 + .02, .12 - k * .025,
                      ('chan_stone_worn', 'chan_stone_dark')[k], chamfer=.03)


def waterspout(polys, box, face, u, roof, h):
    """A wooden spout through the parapet to shed the roof's rain, and the darker stain spreading
    down the plaster below it."""
    z = roof + .02
    for a, b in ((-.08, -.055), (.055, .08)):
        box.block(polys, face, u + a, u + b, z, z + .08, .36, .44, 'room_timber')
    box.block(polys, face, u - .08, u + .08, z - .025, z, .36, .44, 'room_timber')
    stain = [box.at(face, u - .16, HOUSE_PLINTH + .05, .006), box.at(face, u + .2, HOUSE_PLINTH + .05, .006),
             box.at(face, u + .12, z - .4, .006), box.at(face, u - .1, z - .45, .006)]
    polys.append((outward(stain, (box.cx, box.cy, h / 2)), 'house_stain'))


def house(w, d, h, large):
    """A house of the town: mud plaster laid in patches over a plinth of basalt field stones,
    dressed sandstone at its corners, a door of planks under a heavy lintel with a worn stone
    before it, barred windows, the ends of the roof's beams standing out under a parapet, a spout
    for the rain and the stain it has left, and on the roof of packed mud a jar and a rolled mat.
    The large house has a room built on its roof. Each keeps the first one's footprint, height,
    door and windows, so it stands, closes ground and is entered as it was."""
    rng = random.Random(6401 if large else 6403)
    polys = []
    box = Box(0, 0, w / 2, d / 2)
    top, roof = h + HOUSE_PARAPET, h + HOUSE_ROOF
    door_gap = ((-.45, .45),)
    for face in FACES:
        plinth(polys, rng, box, face, door_gap if face == '-y' else ())
        plaster(polys, rng, box, face, HOUSE_PLINTH, top)
    quoins(polys, rng, box, HOUSE_PLINTH, h - .15)
    mud_roof(polys, rng, box, roof, HOUSE_PARAPET_THICK)
    parapet(polys, rng, box, roof, top, HOUSE_PARAPET_THICK)
    beam_ends(polys, rng, box, h - .08, (-w * .37, -w * .12, w * .12, w * .37))
    door(polys, rng, box, d)
    for x in (-w * .32, w * .32):
        window(polys, box, '-y', x, h * .67, .48, .56)
    for face in ('-x', '+x'):
        window(polys, box, face, -.25 if face == '-x' else .25, h * .63, .52, .54)
    waterspout(polys, box, '-x', .9, roof, h)
    if large:
        # The room on the roof, plastered down to the roof's mud, under a roof of its own.
        upper = Box(.8, .55, 1.15, 1.1)
        base, utop = roof - .01, roof + 1.1
        for face in FACES:
            plaster(polys, rng, upper, face, base, utop + .2)
        quoins(polys, rng, upper, base + .05, utop)
        mud_roof(polys, rng, upper, utop + .12, .14)
        parapet(polys, rng, upper, utop + .12, utop + .2, .14)
        beam_ends(polys, rng, upper, utop - .06, (-.75, 0, .75), reach=.16, half=.05)
        window(polys, upper, '-y', 0, roof + .55, .46, .5)
        corner = Vector((-w / 2 + .55, d / 2 - .55, roof))
    else:
        corner = Vector((-w / 2 + .55, d / 2 - .5, roof))
    faces_mesh('house_large' if large else 'house', polys)
    # On the roof: a water jar and a mat rolled up out of the sun.
    jar = kit_common.lathe('house_jar', [(0, .07, .07), (.06, .13, .13), (.2, .14, .14), (.32, .08, .08),
                                         (.36, .055, .055), (.4, .07, .07)], 'well_jar', 7, smooth=False)
    jar.location = corner
    kit_common.beam('house_mat', corner + Vector((.45, -.05, .09)), corner + Vector((.45, -.85, .09)), .09,
                          'shelter_mat', 7, 1)
    kit_common.box('house_mat_tie', corner + Vector((.45, -.3, .09)), (.2, .04, .2), 'gate_rail')


def stone_threshold():
    """A threshold before a door: three slabs of limestone of uneven size, set a hair out of line,
    their edges worn round, and the middle one hollowed darker where feet have trodden. It keeps
    the first one's span, depth and height."""
    rng = random.Random(6421)
    polys = []
    cuts = (-.65, -.24 + rng.uniform(-.04, .04), .2 + rng.uniform(-.04, .04), .65)
    for k, (a, b) in enumerate(zip(cuts, cuts[1:])):
        a += .012 if k else 0
        b -= .012 if k < 2 else 0
        y0, y1 = -.25 + rng.uniform(0, .025), .25 - rng.uniform(0, .025)
        top = .11 - rng.uniform(0, .018)
        dressed_block(polys, a, b, y0, y1, top, ('chan_stone', 'chan_stone_dark', 'chan_stone_light')[k],
                      foot=-.01, chamfer=.03)
        if k == 1:
            # The hollow, a shade darker, a little to the side the door opens from.
            mid = ((a + b) / 2 + .02, rng.uniform(-.02, .02))
            ring = [(mid[0] + math.cos(t) * (b - a) * .3, mid[1] + math.sin(t) * .14, top + .002)
                    for t in (k2 * math.tau / 7 for k2 in range(7))]
            polys.append((ring, 'chan_stone_worn'))
    faces_mesh('stone_threshold', polys)


def ashlar(polys, rng, box, face, courses, keys, short=.45, long=.9, proud=(.012, .024)):
    """Dressed blocks laid in courses on a face, each its own length and shade, breaking joint
    with the course below, a little proud of a dark core that shows in the joints."""
    half = box.half(face)
    box.quad(polys, face, -half, half, courses[0], courses[-1], 0, 'wall_joint')
    for c in range(len(courses) - 1):
        low, high = courses[c], courses[c + 1]
        u = -half
        first = rng.uniform(short * .5, short) if c % 2 else rng.uniform(short, long)
        while u < half - .01:
            end = min(u + (first if u == -half else rng.uniform(short, long)), half)
            if half - end < short * .5:
                end = half
            u0 = u + (JOINT / 2 if u > -half else 0)
            u1 = end - (JOINT / 2 if end < half else 0)
            box.quad(polys, face, u0, u1, low + JOINT / 2, high - JOINT / 2, rng.uniform(*proud), rng.choice(keys))
            u = end


GATE_TOWERS = (-3.4, 3.4)
GATE_STONE = ('chan_stone', 'chan_stone', 'chan_stone_light', 'chan_stone_dark', 'chan_stone_worn')
GATE_BASALT = ('wall_basalt', 'wall_basalt', 'wall_basalt_light', 'wall_basalt_dark')


def town_gate():
    """The gate of Nain: two towers of dressed limestone in courses on a battered footing of
    basalt, a string course round them under a parapet of merlons, slits for windows; between
    them an arch of wedge-shaped stones under a keystone, coursed stone above it, and the two
    heavy doors swung open against the towers. Its towers and opening keep the first gate's
    places and extents."""
    rng = random.Random(6431)
    polys = []
    for x in GATE_TOWERS:
        footing = Box(x, 0, 1.968, 1.068)
        batter = Box(x, 0, 1.93, 1.04)
        tower = Box(x, 0, 1.86, .98)
        for face in FACES:
            ashlar(polys, rng, footing, face, (-.03, .6), GATE_BASALT, .6, 1.1, (.004, .01))
            ashlar(polys, rng, batter, face, (.6, .98), GATE_BASALT, .5, 1.0, (.01, .02))
            ashlar(polys, rng, tower, face, (.98, 1.36, 1.72, 2.06, 2.42, 2.76, 3.1, 3.4), GATE_STONE)
        # The ledges where the footing and the batter step in.
        for b, top in ((footing, .6), (batter, .98)):
            dressed_block(polys, b.cx - b.hw, b.cx + b.hw, -b.hd, b.hd, top, 'wall_basalt_dark', foot=top - .04,
                          chamfer=.05)
        # The string course, a little proud all round, and the parapet's walk inside it.
        dressed_block(polys, x - 1.95, x + 1.95, -1.05, 1.05, 3.6, 'chan_stone_light', foot=3.38, chamfer=.04,
                      under=True)
        for i in range(5):
            mx = x - 1.5 + i * .75
            for y in (-.88, .88):
                dressed_block(polys, mx - .21 + rng.uniform(-.02, .02), mx + .21, y - .12, y + .12,
                              4.08 - rng.uniform(0, .04), rng.choice(GATE_STONE), foot=3.6, chamfer=.03)
        for x0 in (x - 1.86, x + 1.62):
            dressed_block(polys, x0, x0 + .24, -.76, .76, 4.02, rng.choice(GATE_STONE), foot=3.6, chamfer=.03)
        # Slits for windows on both faces, under a lintel.
        side = 1 if x > 0 else -1
        for face in ('-y', '+y'):
            # Toward the arch on both faces: along the -y face u runs with x, along +y against it.
            u = -side * .7 if face == '-y' else side * .7
            tower.quad(polys, face, u - .08, u + .08, 2.3, 2.9, .03, 'wall_joint')
            tower.block(polys, face, u - .22, u + .22, 2.92, 3.04, .06, .06, 'chan_stone_light')
    # The arch: wedge stones between the towers, its soffit beneath, and coursed stone above it.
    # Its crown comes up under the string course that runs across from tower to tower.
    span, rise, spring, depth, ring = 1.54, .8, 2.3, .95, .28
    count = 11
    for i in range(count):
        a0, a1 = math.pi * i / count, math.pi * (i + 1) / count
        inner = [Vector((math.cos(a) * span, 0, spring + math.sin(a) * rise)) for a in (a0, a1)]
        outer = [Vector((math.cos(a) * (span + ring), 0, spring + math.sin(a) * (rise + ring))) for a in (a0, a1)]
        key = 'chan_stone_light' if i % 2 else 'chan_stone'
        if i == count // 2:
            key = 'chan_stone_worn'
        for y in (-depth - .02, depth + .02):
            # Proud at the opening, where the soffit comes out to it, and flush with the stone over
            # it: standing out all round, it left a slit behind both its edges.
            flush = math.copysign(depth, y)
            quad = [Vector((p.x, y, p.z)) for p in inner] + [Vector((p.x, flush, p.z)) for p in outer[::-1]]
            polys.append((outward(quad, (sum(p.x for p in quad) / 4, 0, sum(p.z for p in quad) / 4)), key))
        reach = depth + .02
        soffit = [Vector((inner[0].x, -reach, inner[0].z)), Vector((inner[1].x, -reach, inner[1].z)),
                  Vector((inner[1].x, reach, inner[1].z)), Vector((inner[0].x, reach, inner[0].z))]
        polys.append((outward(soffit, (0, 0, 10)), 'chan_stone_dark'))
        # The stone over this wedge, up to the arch's top, faced on both sides of the gate.
        for y in (-depth, depth):
            fill = [Vector((outer[0].x, y, outer[0].z)), Vector((outer[1].x, y, outer[1].z)),
                    Vector((outer[1].x, y, 3.4)), Vector((outer[0].x, y, 3.4))]
            polys.append((outward(fill, (sum(p.x for p in fill) / 4, 0, 3)),
                          rng.choice(('chan_stone', 'chan_stone_dark', 'chan_stone_worn'))))
    # The keystone, standing proud above the arch.
    dressed_block(polys, -.17, .17, -depth - .04, depth + .04, spring + rise + ring + .06, 'chan_stone_light',
                  foot=spring + rise - .04, chamfer=.03)
    dressed_block(polys, -1.55, 1.55, -1.05, 1.05, 3.6, 'chan_stone_light', foot=3.38, chamfer=.04, under=True)
    polys.append(([(-1.55, -.9, 3.62), (1.55, -.9, 3.62), (1.55, .9, 3.62), (-1.55, .9, 3.62)], 'roof_mud'))
    for y in (-.88, .88):
        for i in range(3):
            mx = -.9 + i * .9
            dressed_block(polys, mx - .2, mx + .2, y - .12, y + .12, 4.04 - rng.uniform(0, .04),
                          rng.choice(GATE_STONE), foot=3.6, chamfer=.03)
    # The doors, swung open against the towers: planks on battens, with iron straps.
    for side in (-1, 1):
        x0, x1 = side * 1.44 - .06, side * 1.44 + .06
        planks = [-1.17 + k * .22 for k in range(6)]
        for k, (a, b) in enumerate(zip(planks, planks[1:])):
            dressed_block(polys, x0, x1, a + .005, b - .005, 2.45 - (k % 2) * .03,
                          ('gate_rail', 'roof_beam')[k % 2], foot=.05, chamfer=.008)
        for z in (.6, 1.9):
            dressed_block(polys, x0 - side * .02, x1 - side * .02, -1.17, -.07, z + .05, 'well_shaft', foot=z - .05,
                          chamfer=.005)
    faces_mesh('town_gate', polys)


def wall_footing():
    """A footing of basalt laid along the foot of a wall: two courses of field stones over a dark
    core, breaking joint, under flat stones worn smooth by sitting, the same stone as the houses'
    plinths. It keeps the first one's length, depth and height."""
    rng = random.Random(6441)
    courses = (-.02, .15, .29)
    kit_common.box('footing_core', (0, 0, .135), (1.62, .16, .31), 'wall_joint')
    stones(.81, .08, courses, 6443)
    x = -.83
    while x < .8:
        length = min(rng.uniform(.36, .5), .85 - x)
        o = kit_common.box('footing_top', (x + length / 2, rng.uniform(-.005, .005), .3),
                           (length - .02, .22, .045), 'wall_basalt_dark' if rng.random() < .5 else 'wall_basalt_light')
        for v in o.data.vertices:
            if v.co.z > 0:
                v.co.z += rng.uniform(-.01, .008)
        o.data.update()
        x += length


def build():
    for folder in (OUT, REPORT):
        folder.mkdir(parents=True, exist_ok=True)
    prior = bpy.context.window.scene
    original = sorted(o.name for o in prior.objects)
    shaded = []
    try:
        scene = kit_common.begin('The Way - field walls workshop')
        for key, (name, color) in WALL_PALETTE.items():
            kit_common.M[key] = kit_common.mat(name, color)
        low_wall()
        kit_common.export_static('low_wall', str(OUT), report=shaded)
        exterior_steps()
        kit_common.export_static('exterior_steps', str(OUT), report=shaded)
        quay_stones()
        kit_common.export_static('quay_stones', str(OUT), report=shaded)
        roof(hole=True)
        kit_common.export_static('roof_opening', str(OUT), report=shaded)
        roof(hole=False)
        kit_common.export_static('roof_panel', str(OUT), report=shaded)
        well()
        kit_common.export_static('well', str(OUT), report=shaded)
        farm_shelter()
        kit_common.export_static('farm_shelter', str(OUT), report=shaded)
        passage_marker()
        kit_common.export_static('passage_marker', str(OUT), report=shaded)
        oven()
        kit_common.export_static('oven', str(OUT), report=shaded)
        doorway()
        # A room's near wall is cut down to look in over it: the lintel is put away then, as it
        # would otherwise lie across the way out.
        kit_common.export_static('doorway', str(OUT), report=shaded, above=(DOOR_HEAD - .05, 'doorway_head'))
        terrace_wall()
        kit_common.export_static('terrace_wall', str(OUT), report=shaded)
        gate()
        kit_common.export_static('gate', str(OUT), report=shaded)
        room_wall()
        kit_common.export_static('room_wall', str(OUT), report=shaded)
        roof_edge()
        kit_common.export_static('roof_edge', str(OUT), report=shaded)
        for shape in ('straight', 'bend'):
            channel(shape)
            kit_common.export_static('channel_' + shape, str(OUT), report=shaded)
        water_basin()
        kit_common.export_static('water_basin', str(OUT), report=shaded)
        house(3.7, 3.2, 2.65, False)
        kit_common.export_static('house', str(OUT), report=shaded)
        house(4.7, 4, 3.3, True)
        kit_common.export_static('house_large', str(OUT), report=shaded)
        stone_threshold()
        kit_common.export_static('stone_threshold', str(OUT), report=shaded)
        town_gate()
        kit_common.export_static('town_gate', str(OUT), report=shaded)
        wall_footing()
        kit_common.export_static('wall_footing', str(OUT), report=shaded)
        bpy.data.libraries.write(str(ROOT / 'assets/source/walls-kit.blend'), {scene},
                                 fake_user=True, compress=True)
        report = {
            'blender': bpy.app.version_string,
            'exports': [{'id': name, 'bytes': (OUT / (name + '.glb')).stat().st_size,
                         'sha256': hashlib.sha256((OUT / (name + '.glb')).read_bytes()).hexdigest()}
                        for name in EXPORTS],
            'shading': shaded,
        }
        (REPORT / 'walls.json').write_text(json.dumps(report, indent=2) + '\n')
    finally:
        bpy.context.window.scene = prior
        assert sorted(o.name for o in prior.objects) == original
    return list(EXPORTS)


if __name__ == '__main__':
    print(json.dumps(build()))
