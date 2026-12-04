"""The field walls: the low dry-stone walls round yards, folds and gardens, the stone stair
up the side of a house, and the paving of the Capernaum landing.

Three static props that replace the Capernaum kit's first models of the same names, which the full
build exports earlier (`neighborhood.py`, and `capernaum.py` for the paving), so these are the ones that ship. `low_wall` was a grey
box under a sandstone slab, which read as a poured kerb rather than a wall anyone had built. It
is now laid in three courses of basalt field stones of uneven length, each set a little proud of
the dark joints behind it and breaking joint with the course below, in three shades, under a row
of rough coping stones. `exterior_steps` was ten grey blocks, which read as a concrete stair; it
is built the same way, coursed up both its sides and faced on every riser, with a worn sandstone
tread on every step. `quay_stones`, one cell of the Capernaum landing's paving, was four pale
boxes on a dark slab and read, repeated cell by cell, as bathroom tiles; it is now seven
flagstones of uneven outline over dark joints. Each keeps its first model's size, so everything
stands where it stood and closes the same ground. Run through Blender MCP or `npm run assets:build:walls`. Existing user
scenes are preserved.
"""
import hashlib
import importlib
import json
import os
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
}
EXPORTS = ('low_wall', 'exterior_steps', 'quay_stones')
# The first wall: three metres long, .42 thick and .96 high to the top of its coping.
HALF_LENGTH = 1.5
HALF_THICK = .19
COURSES = (-.04, .31, .6, .87)
JOINT = .024


def stones():
    """Every stone face of the wall, laid as flat faces a little proud of its core, so the core
    shows between them as the joints. One mesh, so it costs one draw."""
    rng = random.Random(6101)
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
STEPS = 10
RISE = .3
RUN = .32
HALF_WIDTH = .7


def exterior_steps():
    """A stone stair up the side of a house: a dark stepped core, every riser faced with one or
    two stones and both sides coursed a step high, breaking joint, under a worn sandstone tread
    on every step that overhangs its riser a little. Only faces that can be seen are drawn: the
    stair stands against a wall on the ground."""
    rng = random.Random(6107)
    stone = ('wall_basalt', 'wall_basalt', 'wall_basalt_light', 'wall_basalt_dark')
    front = [i * RUN - .17 for i in range(STEPS)]
    back = front[-1] + .34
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
    # The treads: a worn top a little proud of each step and the lip over its riser.
    for i in range(STEPS):
        key = 'wall_cap' if i % 3 else 'wall_cap_worn'
        y0, y1 = front[i] - .028, (front[i + 1] if i + 1 < STEPS else back)
        top = (i + 1) * RISE + .018
        x = HALF_WIDTH + .02
        z = [top + rng.uniform(-.01, .008) for _ in range(4)]
        polys.append(([(-x, y0, z[0]), (x, y0, z[1]), (x, y1, z[2]), (-x, y1, z[3])], key))
        polys.append(([(-x, y0, top - .045), (x, y0, top - .045), (x, y0, z[1]), (-x, y0, z[0])], key))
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
