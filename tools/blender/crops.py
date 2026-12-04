"""Things that grow in a field: standing wheat, a stook of bound sheaves and a vine.

Three static props. `wheat` is one short length of a sown row, which the game repeats along
its furrows as thin instances to make a field; `sheaf` is three bound sheaves leaned
together to dry, as a reaper leaves them; `vine` is one vine of a vineyard row, trained
along the row and held off the ground on forked props. Run through Blender MCP or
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
from kit_common import STATE, beam, finish, lathe

# Linear colours: ripe ears, the paler straw under them and the leaf that is still green.
CROP_PALETTE = {
    'ear': ('wheat_ear', (.80, .52, .12)),
    'ear_pale': ('wheat_ear_pale', (.88, .68, .25)),
    'straw': ('wheat_straw', (.72, .57, .24)),
    'blade': ('wheat_blade', (.52, .50, .20)),
    'band': ('sheaf_band', (.40, .29, .14)),
    # A vine in early summer: old dark wood, full leaf, and fruit that is small and green yet.
    'vine_wood': ('vine_wood', (.20, .13, .08)),
    'vine_prop': ('vine_prop', (.50, .38, .23)),
    'vine_leaf': ('vine_leaf', (.17, .33, .09)),
    'vine_leaf_pale': ('vine_leaf_pale', (.31, .45, .12)),
    'vine_fruit': ('vine_fruit', (.52, .58, .20)),
}
# One length of a row: this long and this wide, so rows a stride apart leave earth between.
ROW_LENGTH = .9
ROW_WIDTH = .3

# One vine fills this much of its row; its leaves stay this far either side of the row.
VINE_LENGTH = 1.2
VINE_WIDTH = .62

EXPORTS = ('wheat', 'sheaf', 'vine')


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


def leaf_mass(name, at, size, material, rng):
    """A lump of leaves: a twelve-sided stone shape, squashed and knocked a little askew."""
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=1, location=at)
    o = bpy.context.object
    o.scale = size
    o.rotation_euler = (rng.uniform(-.4, .4), rng.uniform(-.4, .4), rng.uniform(0, math.tau))
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    return finish(o, name, material)


def vine_leaf(name, stem, out, size, material):
    """One broad leaf held out from the mass on its stalk: a kite of two faces, creased."""
    stem, out = Vector(stem), Vector(out).normalized()
    side = out.cross(Vector((0, 0, 1))).normalized() * size * .5
    droop = Vector((0, 0, -size * .28))
    verts = [stem, stem + out * size * .45 + side + droop * .4, stem + out * size + droop,
             stem + out * size * .45 - side + droop * .4]
    return mesh(name, verts, [(0, 1, 2), (0, 2, 3)], material)


def vine():
    """An old vine trained two ways along its row, propped on forked sticks, in full leaf."""
    rng = random.Random(7607)
    # The stock: short, thick and crooked, as a vine cut back hard every winter grows.
    knots = [Vector((0, 0, 0)), Vector((.06, .03, .18)), Vector((-.04, -.02, .36)), Vector((.02, .01, .52))]
    for a, b, r in zip(knots, knots[1:], (.062, .052, .044)):
        beam('vine_stock', a, b + (b - a).normalized() * .02, r, 'vine_wood', 5, .84)
    head = knots[-1]
    # Two arms led out along the row, each resting in the fork of a prop.
    for side in (-1, 1):
        elbow = head + Vector((side * .2, rng.uniform(-.03, .03), .07))
        end = Vector((side * .56, rng.uniform(-.04, .04), .6))
        beam('vine_arm', head, elbow, .034, 'vine_wood', 4, .8)
        beam('vine_arm', elbow, end, .027, 'vine_wood', 4, .6)
        foot = Vector((side * .4, side * .07, 0))
        fork = Vector((side * .37, 0, .6))
        beam('vine_prop', foot, fork, .021, 'vine_prop', 4, .8)
        for tine in (-1, 1):
            beam('vine_prop_fork', fork, fork + Vector((side * .02, tine * .06, .13)), .014,
                 'vine_prop', 3, .6)
    # The leaves: one long low bank of lumps lying along the arms, no taller than a man's belt.
    lumps = [(-.55, .66, .15), (-.4, .72, .19), (-.22, .76, .2), (-.03, .79, .21), (.16, .77, .2),
             (.34, .73, .19), (.52, .67, .16)]
    for i, (x, z, r) in enumerate(lumps):
        y = rng.uniform(-.05, .05)
        leaf_mass('vine_leaves', (x, y, z), (r * 1.15, r * rng.uniform(1.05, 1.2), r * .62),
                  'vine_leaf' if i % 2 else 'vine_leaf_pale', rng)
    # Single leaves hanging off the bank all round, so the outline is leaves and not stones.
    for i in range(14):
        x = -.62 + i * 1.24 / 13 + rng.uniform(-.03, .03)
        side = 1 if i % 2 else -1
        z = rng.uniform(.66, .8)
        out = (rng.uniform(-.5, .5), side, rng.uniform(-.25, .2))
        vine_leaf('vine_leaf', (x, side * rng.uniform(.12, .18), z), out, rng.uniform(.19, .25),
                  'vine_leaf_pale' if i % 3 == 0 else 'vine_leaf')
    # This year's shoots reaching up out of the top.
    for i in range(4):
        x = -.42 + i * .28 + rng.uniform(-.04, .04)
        foot = Vector((x, rng.uniform(-.05, .05), .82))
        tip = foot + Vector((rng.uniform(-.12, .12), rng.uniform(-.08, .08), rng.uniform(.14, .24)))
        ribbon('vine_shoot', [foot, foot.lerp(tip, .55) + Vector((.02, 0, 0)), tip], [.02, .014, .002],
               (0, 1, 0), 'vine_leaf_pale')
        vine_leaf('vine_shoot_leaf', foot.lerp(tip, .5), (rng.uniform(-1, 1), rng.uniform(-1, 1), .3),
                  .13, 'vine_leaf_pale')
    # The fruit is set but small: tight green bunches hanging under the arms.
    for x, y in ((-.34, .11), (-.12, -.12), (.2, .12), (.4, -.1)):
        top = Vector((x + rng.uniform(-.03, .03), y, .58))
        ear('vine_bunch', top, top - Vector((0, 0, rng.uniform(.15, .19))), .048, 'vine_fruit')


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
        vine()
        kit_common.export_static('vine', str(OUT), report=shaded, strength=.36)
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
