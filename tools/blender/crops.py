"""Things that grow in a field: standing wheat and a stook of bound sheaves.

Two static props. `wheat` is one short length of a sown row, which the game repeats along
its furrows as thin instances to make a field; `sheaf` is three bound sheaves leaned
together to dry, as a reaper leaves them. Run through Blender MCP or
`npm run assets:build:crops`. Existing user scenes are preserved.
"""
import hashlib
import importlib
import json
import math
import os
import random
import sys
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

ROOT = Path(os.environ.get('GOSPEL_RPG_ROOT') or Path(__file__).resolve().parents[2])
OUT = Path(os.environ.get('GOSPEL_MODEL_OUTPUT', ROOT / 'public/assets/models'))
REPORT = ROOT / 'artifacts/crops'
sys.path.insert(0, str(ROOT / 'tools/blender'))
import kit_common
import shading
for module in (shading, kit_common):
    importlib.reload(module)
from kit_common import STATE, finish, lathe

# Linear colours: ripe ears, the paler straw under them and the leaf that is still green.
CROP_PALETTE = {
    'ear': ('wheat_ear', (.80, .52, .12)),
    'ear_pale': ('wheat_ear_pale', (.88, .68, .25)),
    'straw': ('wheat_straw', (.72, .57, .24)),
    'blade': ('wheat_blade', (.52, .50, .20)),
    'band': ('sheaf_band', (.40, .29, .14)),
}
# One length of a row: this long and this wide, so rows a stride apart leave earth between.
ROW_LENGTH = .9
ROW_WIDTH = .3

EXPORTS = ('wheat', 'sheaf')


def mesh(name, verts, faces, material):
    data = bpy.data.meshes.new(name)
    data.from_pydata([tuple(v) for v in verts], [], faces)
    data.update()
    o = bpy.data.objects.new(name, data)
    STATE['scene'].collection.objects.link(o)
    return finish(o, name, material)


def ear(name, foot, tip, girth, material):
    """A head of grain: four sides drawn to a point at each end, fattest near the foot."""
    foot, tip = Vector(foot), Vector(tip)
    along = tip - foot
    side = along.cross(Vector((0, 0, 1)))
    side = (side if side.length > 1e-4 else Vector((1, 0, 0))).normalized() * girth
    other = along.normalized().cross(side)
    waist = foot + along * .36
    ring = [waist + side, waist + other, waist - side, waist - other]
    faces = [(0, 1 + (i + 1) % 4, 1 + i) for i in range(4)] + [(5, 1 + i, 1 + (i + 1) % 4) for i in range(4)]
    return mesh(name, [foot, *ring, tip], faces, material)


def ribbon(name, points, widths, across, material):
    """A flat tapering strip through `points`, as wide as `widths` along `across`."""
    across = Vector(across).normalized()
    verts = []
    for p, w in zip(points, widths):
        verts += [Vector(p) - across * w, Vector(p) + across * w]
    faces = [(i * 2, i * 2 + 1, i * 2 + 3, i * 2 + 2) for i in range(len(points) - 1)]
    return mesh(name, verts, faces, material)


def wheat():
    """Nine plants along a row, each a stalk or three under heavy heads and a leaf or two."""
    rng = random.Random(7411)
    plants = 9
    for i in range(plants):
        x = (i + .5) / plants * ROW_LENGTH - ROW_LENGTH / 2 + rng.uniform(-.035, .035)
        y = rng.uniform(-ROW_WIDTH / 2, ROW_WIDTH / 2)
        for s in range(2 + (i % 3 == 0)):
            a = rng.uniform(0, math.tau)
            foot = Vector((x + math.cos(a) * .025, y + math.sin(a) * .025, 0))
            height = rng.uniform(.62, .8)
            # Every stalk leans a little the way the wind has pushed the field.
            lean = Vector((rng.uniform(.03, .11), rng.uniform(-.05, .05), 0))
            neck = foot + lean + Vector((0, 0, height))
            ribbon('wheat_stalk', [foot, foot.lerp(neck, .55) + Vector((0, 0, .015)), neck],
                   [.014, .012, .008], (-math.sin(a), math.cos(a), 0), 'straw')
            # The ripe head bows over from the neck.
            nod = Vector((rng.uniform(.04, .08), rng.uniform(-.03, .03), rng.uniform(.16, .21)))
            ear('wheat_ear', neck - Vector((0, 0, .01)), neck + nod, rng.uniform(.034, .042),
                'ear_pale' if (i + s) % 3 == 0 else 'ear')
        for b in range(1 + i % 2):
            a = rng.uniform(0, math.tau)
            out = Vector((math.cos(a), math.sin(a), 0))
            h = rng.uniform(.3, .46)
            base = Vector((x, y, 0))
            ribbon('wheat_blade', [base, base + out * .07 + Vector((0, 0, h * .6)),
                                   base + out * .14 + Vector((0, 0, h))],
                   [.02, .016, .002], (-out.y, out.x, 0), 'blade')


def bound_sheaf(at, toward, rng):
    """One sheaf leaned toward the middle of the stook: splayed butts, a band, a spread head."""
    rings = [(0, .15, .15), (.05, .16, .16), (.34, .085, .085), (.4, .085, .085),
             (.62, .15, .15), (.72, .17, .17), (.75, .11, .11)]
    body = lathe('sheaf_straw', rings, 'straw', 7, False)
    band = lathe('sheaf_band', [(.335, .09, .09), (.405, .09, .09)], 'band', 7, False, False, False)
    ears = []
    for i in range(8):
        a = i * math.tau / 8 + rng.uniform(-.2, .2)
        r = rng.uniform(.04, .15)
        foot = Vector((math.cos(a) * r, math.sin(a) * r, .7))
        tip = foot + Vector((math.cos(a) * rng.uniform(.03, .09), math.sin(a) * rng.uniform(.03, .09),
                             rng.uniform(.14, .2)))
        ears.append(ear('sheaf_ear', foot, tip, .034, 'ear' if i % 3 else 'ear_pale'))
    # Lean the whole sheaf about its foot until its head rests against the others.
    lean = Vector(toward) - Vector(at)
    axis = Vector((0, 0, 1)).cross(lean.normalized())
    turn = Matrix.Translation(Vector(at)) @ Matrix.Rotation(math.radians(19), 4, axis)
    for o in (body, band, *ears):
        o.data.transform(turn)
        o.data.update()


def sheaf():
    rng = random.Random(7523)
    for i in range(3):
        a = i * math.tau / 3 + .5
        bound_sheaf((math.cos(a) * .27, math.sin(a) * .27, 0), (0, 0, 0), rng)


def build():
    for folder in (OUT, REPORT):
        folder.mkdir(parents=True, exist_ok=True)
    prior = bpy.context.window.scene
    original = sorted(o.name for o in prior.objects)
    shaded = []
    try:
        scene = kit_common.begin('The Way - crops workshop')
        for key, (name, color) in CROP_PALETTE.items():
            kit_common.M[key] = kit_common.mat(name, color)
        wheat()
        # Thin stalks shade themselves; a light bake keeps the field golden from above.
        kit_common.export_static('wheat', str(OUT), report=shaded, strength=.2)
        sheaf()
        kit_common.export_static('sheaf', str(OUT), report=shaded, strength=.34)
        bpy.data.libraries.write(str(ROOT / 'assets/source/crops-kit.blend'), {scene},
                                 fake_user=True, compress=True)
        report = {
            'blender': bpy.app.version_string,
            'exports': [{'id': name, 'bytes': (OUT / (name + '.glb')).stat().st_size,
                         'sha256': hashlib.sha256((OUT / (name + '.glb')).read_bytes()).hexdigest()}
                        for name in EXPORTS],
            'shading': shaded,
        }
        (REPORT / 'crops.json').write_text(json.dumps(report, indent=2) + '\n')
    finally:
        bpy.context.window.scene = prior
        assert sorted(o.name for o in prior.objects) == original
    return list(EXPORTS)


if __name__ == '__main__':
    print(json.dumps(build()))
