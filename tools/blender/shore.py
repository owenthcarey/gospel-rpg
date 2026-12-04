"""The lake's edges: what grows in the shallows and what stands out into the water.

Two static props that replace the lake kit's first models of the same names, which the full
build exports earlier (`crossing.py`), so these are the ones that ship. `reed_bank` is a bed
of live reeds on wet mud, and `cove_headland` is a spine of tumbled basalt running out into
the lake with scrub in its cracks. Each keeps within its first model's footprint. Run through
Blender MCP or `npm run assets:build:shore`. Existing user scenes are preserved.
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
REPORT = ROOT / 'artifacts/shore'
sys.path.insert(0, str(ROOT / 'tools/blender'))
import kit_common
import shading
for module in (shading, kit_common):
    importlib.reload(module)
from kit_common import STATE, beam, finish, lathe

SHORE_PALETTE = {
    # A reed bed growing at the water's edge: dark wet mud, live green stems in two shades and
    # the brown heads of the cattails among them.
    'reed_mud': ('reed_bed_mud', (.16, .13, .09)),
    'reed_live': ('reed_bed_stem', (.20, .33, .10)),
    'reed_live_pale': ('reed_bed_stem_pale', (.34, .42, .15)),
    'reed_head': ('reed_bed_head', (.28, .15, .07)),
    # The headland: the black basalt of the lake's shores, paler where the weather has had it,
    # and the scrub that roots in its cracks.
    'head_rock': ('headland_basalt', (.24, .23, .22)),
    'head_rock_pale': ('headland_basalt_pale', (.37, .35, .32)),
    'head_scrub': ('headland_scrub', (.12, .23, .07)),
    'head_scrub_pale': ('headland_scrub_pale', (.22, .32, .10)),
}
EXPORTS = ('reed_bank', 'cove_headland')
# The first headland's reach: this far either side of its spine and along it, and no higher.
HEADLAND_HALF_WIDTH = 1.45
HEADLAND_HALF_LENGTH = 3.7
HEADLAND_HEIGHT = 1.6


def mesh(name, verts, faces, material):
    data = bpy.data.meshes.new(name)
    data.from_pydata([tuple(v) for v in verts], [], faces)
    data.update()
    o = bpy.data.objects.new(name, data)
    STATE['scene'].collection.objects.link(o)
    return finish(o, name, material)


def ribbon(name, points, widths, across, material):
    """A flat tapering strip through `points`, as wide as `widths` along `across`."""
    across = Vector(across).normalized()
    verts = []
    for p, w in zip(points, widths):
        verts += [Vector(p) - across * w, Vector(p) + across * w]
    faces = [(i * 2, i * 2 + 1, i * 2 + 3, i * 2 + 2) for i in range(len(points) - 1)]
    return mesh(name, verts, faces, material)


def reed_bank():
    """A bed of reeds growing at the water's edge: a dense clump of live stems on dark wet mud,
    cattail heads among them and long blades arching out round its edge.

    It replaces the lake kit's first one (crossing.py), a pale mound with a few stems that read
    as a stone with sticks in it. Its footprint stays within the first one's, 1.8 by 1.05 about
    the middle, so every placement stands as it was.
    """
    rng = random.Random(10101)
    # The mud the reeds stand in, a low dark smear, a little higher where they are thickest. Its
    # skirt runs on down into the ground, so on a shore that falls to the water no side shows.
    lathe('reed_mud', [(-.35, 1.08, .68), (0, 1.08, .68), (.025, .98, .6), (.06, .72, .44), (.09, .3, .18)],
          'reed_mud', 10,
          smooth=False, wobble=lambda a, i: .06 * math.sin(a * 3 + i) + .03 * math.sin(a * 5))
    stems = []
    for i in range(30):
        # Thickest in the middle, thinning toward the ends of the bed.
        a = rng.uniform(0, math.tau)
        r = math.sqrt(rng.uniform(0, 1))
        foot = Vector((math.cos(a) * r * .78, math.sin(a) * r * .42, .04))
        height = rng.uniform(1.15, 1.9) * (1 - .25 * r)
        lean = Vector((foot.x * .18 + rng.uniform(-.06, .06), foot.y * .18 + rng.uniform(-.06, .06), 0))
        tip = foot + lean + Vector((0, 0, height))
        stems.append((foot, tip))
        beam('reed_stem', foot, tip, .02, 'reed_live_pale' if i % 3 == 0 else 'reed_live', 4, .5)
    # Cattails on a third of the stems, the brown head a hand below the stem's spike.
    for foot, tip in stems[::3]:
        along = (tip - foot).normalized()
        head = tip - along * .32
        beam('reed_head', head - along * .13, head + along * .13, .045, 'reed_head', 5, .9)
    # Long blades from the foot of the bed, arching out and drooping at the tip.
    for i in range(24):
        a = i * math.tau / 24 + rng.uniform(-.12, .12)
        out = Vector((math.cos(a), math.sin(a) * .62, 0))
        foot = Vector((math.cos(a) * .55, math.sin(a) * .3, .08))
        reach = rng.uniform(.35, .6)
        high = rng.uniform(.65, 1.15)
        points = [foot, foot + out * reach * .35 + Vector((0, 0, high * .75)),
                  foot + out * reach + Vector((0, 0, high)), foot + out * reach * 1.3 + Vector((0, 0, high * .82))]
        ribbon('reed_blade', points, (.03, .05, .03, .004), out.cross(Vector((0, 0, 1))),
               'reed_live' if i % 2 else 'reed_live_pale')



def boulder(name, at, size, material, rng, top=.5, detail=2):
    """A rough block of stone: a sphere knocked out of true and turned, its top worn flat."""
    o = kit_common.ico(name, at, size, material, detail)
    turn = Matrix.Rotation(rng.uniform(0, math.tau), 3, 'Z')
    for v in o.data.vertices:
        v.co.x += rng.uniform(-.1, .1) * size[0]
        v.co.y += rng.uniform(-.1, .1) * size[1]
        v.co.z += rng.uniform(-.08, .08) * size[2]
        # Worn flat on top and a little on its faces, as weathered basalt breaks.
        v.co.z = min(v.co.z, size[2] * top + rng.uniform(-.03, .03))
        v.co.x = max(-size[0] * .86, min(size[0] * .86, v.co.x))
        v.co = turn @ v.co
    o.data.update()
    return o


def scrub(at, size, rng):
    """A clump of low scrub: a few faceted lumps of leaf, as the trees' crowns are drawn."""
    for k in range(3):
        a = k * math.tau / 3 + rng.uniform(-.4, .4)
        r = size * rng.uniform(.7, 1.05)
        offset = Vector((math.cos(a), math.sin(a), 0)) * size * .7
        kit_common.ico('headland_scrub', at + offset + Vector((0, 0, r * .45)), (r, r * .9, r * .75),
                       'head_scrub_pale' if k == 0 else 'head_scrub', 1)


def cove_headland():
    """A headland of tumbled basalt: a spine of big blocks along its length, smaller ones fallen
    toward the water on its west side (-X), and scrub rooted in the hollows between them."""
    rng = random.Random(10201)
    # The spine: big blocks in a row, not quite in line, the middle ones the highest.
    # (along, across, radius, height): one crag stands up out of the middle of it.
    spine = [(-2.8, .2, .85, .8), (-1.6, -.25, 1.1, 1.15), (-.35, .15, .9, 1.75), (.9, -.2, 1.15, 1.2),
             (2.2, .25, .95, .95), (3.05, -.15, .6, .6)]
    tops = []
    for k, (y, x, r, h) in enumerate(spine):
        boulder('headland_block', (x, y, h * .42), (r, r * .85, h), 'head_rock_pale' if k % 2 else 'head_rock',
                rng)
        tops.append((x, y, h * .92))
    # Smaller stones fallen from it, lower toward the water's side and at each end.
    for k in range(7):
        y = -3.0 + k * 1.0 + rng.uniform(-.2, .2)
        r = rng.uniform(.38, .55)
        boulder('headland_stone', (-.8 + rng.uniform(-.1, .1), y, r * .35), (r, r * .9, r * .8),
                'head_rock' if k % 3 else 'head_rock_pale', rng, detail=1)
    for y, x in ((-3.25, .45), (-3.3, -.4), (2.9, .75)):
        boulder('headland_stone', (x, y, .18), (.4, .36, .36), 'head_rock', rng, detail=1)
    # Scrub in the hollows between the blocks, low and dark, and a paler tuft or two.
    # Scrub on the worn tops of the lower blocks, and in the cleft each side of the crag.
    for k in (1, 3, 4):
        x, y, z = tops[k]
        scrub(Vector((x + .1, y + .15, z)), .3, rng)
    for y, x, z in ((-1.0, .55, .62), (.3, -.6, .68), (-2.3, -.5, .5)):
        scrub(Vector((x, y, z)), .24, rng)
    for k in range(6):
        a = rng.uniform(0, math.tau)
        at = Vector((.7 + rng.uniform(-.1, .2), -2.8 + k * 1.1, .05))
        beam('headland_grass', at, at + Vector((math.cos(a) * .12, math.sin(a) * .12, .32)), .03,
             'head_scrub_pale', 3, .2)


def build():
    for folder in (OUT, REPORT):
        folder.mkdir(parents=True, exist_ok=True)
    prior = bpy.context.window.scene
    original = sorted(o.name for o in prior.objects)
    shaded = []
    try:
        scene = kit_common.begin('The Way - shore workshop')
        for key, (name, color) in SHORE_PALETTE.items():
            kit_common.M[key] = kit_common.mat(name, color)
        reed_bank()
        # Thin stems shade themselves, as the wheat does: a light bake keeps them green.
        kit_common.export_static('reed_bank', str(OUT), report=shaded, strength=.24)
        cove_headland()
        kit_common.export_static('cove_headland', str(OUT), report=shaded, strength=.4)
        bpy.data.libraries.write(str(ROOT / 'assets/source/shore-kit.blend'), {scene},
                                 fake_user=True, compress=True)
        report = {
            'blender': bpy.app.version_string,
            'exports': [{'id': name, 'bytes': (OUT / (name + '.glb')).stat().st_size,
                         'sha256': hashlib.sha256((OUT / (name + '.glb')).read_bytes()).hexdigest()}
                        for name in EXPORTS],
            'shading': shaded,
        }
        (REPORT / 'shore.json').write_text(json.dumps(report, indent=2) + '\n')
    finally:
        bpy.context.window.scene = prior
        assert sorted(o.name for o in prior.objects) == original
    return list(EXPORTS)


if __name__ == '__main__':
    print(json.dumps(build()))
