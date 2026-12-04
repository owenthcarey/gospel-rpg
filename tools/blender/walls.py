"""The field walls: the low dry-stone walls round yards, folds and gardens.

One static prop that replaces the Capernaum kit's first model of the same name, which the full
build exports earlier (`neighborhood.py`), so this is the one that ships. `low_wall` was a grey
box under a sandstone slab, which read as a poured kerb rather than a wall anyone had built. It
is now laid in three courses of basalt field stones of uneven length, each set a little proud of
the dark joints behind it and breaking joint with the course below, in three shades, under a row
of rough coping stones. It keeps the first wall's length, thickness and height, so every wall in
the game stands where it stood and closes the same ground. Run through Blender MCP or
`npm run assets:build:walls`. Existing user scenes are preserved.
"""
import hashlib
import importlib
import json
import os
import random
import sys
from pathlib import Path

import bpy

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
}
EXPORTS = ('low_wall',)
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
