"""The lake's edges: what grows in the shallows and what stands out into the water.

Four static props that replace first models of the same names, which the full build exports
earlier (the lake kit's `crossing.py`, and `vegetation.py` for the rock), so these are the ones
that ship, and a fifth of its own: `stone_seat`, a flat stone laid across two others at the
evening cove's lookout. `reed_bank` is a bed of live reeds on wet mud, and `cove_headland` is a spine of
tumbled basalt running out into the lake with scrub in its cracks; `split_rock` is two worn
limestone stones either side of its gap, and `rock`, the field stone set along every shore and
round the threshing floor, is a sandstone block broken flat across the top. Each of the four keeps
within its first model's footprint.
Run through Blender MCP or `npm run assets:build:shore`. Existing user scenes are preserved.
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
    # The split rock's two pale faces: weathered limestone, greyer where the weather has had it,
    # with lichen on a face here and there, against the headland's dark basalt.
    'split_lime': ('split_rock_limestone', (.68, .64, .54)),
    'split_lime_light': ('split_rock_limestone_light', (.75, .71, .60)),
    'split_lime_worn': ('split_rock_limestone_worn', (.57, .55, .48)),
    'split_lichen': ('split_rock_lichen', (.48, .51, .31)),
    # The turf grown over the ground round their feet.
    'split_grass': ('split_rock_grass', (.17, .25, .08)),
    # The field stone: the first one's sandstone, a shade darker on some faces, greyer on top
    # where the weather has had it, and a basalt companion at its foot.
    'field_sand': ('field_stone_sandstone', (.56, .46, .30)),
    'field_sand_dark': ('field_stone_sandstone_dark', (.47, .38, .25)),
    'field_sand_worn': ('field_stone_sandstone_worn', (.60, .55, .44)),
}
EXPORTS = ('reed_bank', 'cove_headland', 'split_rock', 'rock', 'stone_seat')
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
    # The mud the reeds stand in, a low dark smear domed a little where they are thickest, its
    # edge ragged. Its skirt flares out as it runs on down into the ground, so on a shore that
    # falls to the water it shows as a bank of mud and not as the wall of a slab laid level: it
    # falls about two parts in every five out, half as steep as before, since a steeper skirt
    # stood out from the game's camera like the side of a planter.
    lathe('reed_mud', [(-.45, 2.0, 1.32), (-.24, 1.5, .98), (-.1, 1.12, .73), (0, .9, .58), (.035, .7, .45),
                       (.07, .46, .29), (.095, .16, .1)],
          'reed_mud', 16, smooth=False, cap_bottom=False,
          wobble=lambda a, i: .1 * math.sin(a * 3 + 1.3) + .06 * math.sin(a * 5 + i * .4) + .04 * math.sin(a * 7))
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


def rooted(base, height, rim):
    """Set a mound's widest ring `rim` below its middle and keep its top, so that it rises out of
    the ground and has no edge of its own. Lying on the ground like a lid, a mound showed a black
    slit under that edge wherever the land fell away."""
    for v in base.data.vertices:
        v.co.z = -rim + max(v.co.z, 0) * (height + rim) / height if v.co.z > -.001 else -rim - .02
    base.data.update()


def split_rock():
    """The two pale faces of the split rock on the low island, with the gap between them that
    the lake's clue turns on. They were two bare twenty-face spheres in linen and sandstone,
    which read as a pair of crystals. Now each is a worn limestone stone: rounder, knocked a
    little out of true, its point broken off on a slant and its face toward the gap a flat
    cliff, in a few shades with greyer tops and lichen. It is broken off low, well down its
    shoulders, and knocked hard out of round, so it reads as rock rather than a smooth egg. Each keeps its place and breadth, the
    taller still standing over two metres (it runs deeper into the ground to keep its height
    once broken off), the base is the first one exactly, and the gap is as narrow as it was,
    so the tests of its shape and every staging round it stand."""
    rng = random.Random(10301)
    shards = []
    # (centre, size, where its top breaks off as a share of its height, which way the gap is)
    for name, at, size, top, gap in (('split_left', (-.56, 0, .78), (.47, .65, 1.1), .56, 1),
                                     ('split_right', (.56, .12, .91), (.47, .72, 1.6), .71, -1)):
        o = kit_common.ico(name, at, size, 'split_lime', 2)
        slant = rng.uniform(.08, .14) * -gap
        for v in o.data.vertices:
            v.co.x += rng.uniform(-.12, .12) * size[0]
            v.co.y += rng.uniform(-.12, .12) * size[1]
            v.co.z += rng.uniform(-.05, .05) * size[2]
            # Broken off across the top, higher on the side away from the gap. (The vertices are
            # about the stone's own middle.)
            v.co.z = min(v.co.z, size[2] * (top + slant * v.co.x / size[0]) + rng.uniform(-.02, .02))
            # The face toward the gap is a flat cliff, as split stone breaks.
            if gap * v.co.x > size[0] * .8:
                v.co.x = gap * size[0] * .8
            # And its broad sides are worn flat, so it stands as a slab rather than an egg.
            v.co.y = max(-size[1] * .8, min(size[1] * .8, v.co.y))
        o.data.update()
        shards.append(o)
    # The base keeps the first one's reach, but it is a low lumpy mound turfed over round their
    # feet, so they stand up out of the ground and not off a grey pad poured round them.
    base = kit_common.ico('split_base', (0, .25, .06), (1.35, .95, .18), 'split_grass')
    for v in base.data.vertices:
        if v.co.z > -.1:
            v.co.z *= rng.uniform(.6, 1.15)
    rooted(base, .18, .45)
    for o in shards:
        for key in ('split_lime_light', 'split_lime_worn', 'split_lichen'):
            o.data.materials.append(kit_common.M[key])
        for poly in o.data.polygons:
            if poly.normal.z > .6:
                poly.material_index = 3 if rng.random() < .25 else 2
            else:
                poly.material_index = rng.choice((0, 0, 1, 2))


def field_rock():
    """The field stone, set along every shore, round the threshing floor and in the storm's cove.
    It was a bare twenty-face sphere of sandstone with a basalt one at its foot, which read as a
    nugget or a gem, and cutting a twenty-face sphere's top off only leaves a pentagon. Now the
    big stone is a block of seven uneven sides, bedded below the ground, broadest a little above
    it and drawn in to a low, off-centre crown, in three shades, greyer on top; the basalt one
    at its foot is tipped off true and broken flat. Both keep their first size and place."""
    rng = random.Random(5501)
    sides = 7
    # (height, share of the stone's breadth) for each ring, from below the ground to the crown.
    rings = ((-.12, .86), (.2, 1.0), (.44, .74))
    turns = [(i + rng.uniform(-.28, .28)) * math.tau / sides for i in range(sides)]
    reach = [rng.uniform(.84, 1.08) for _ in range(sides)]
    verts = []
    for height, share in rings:
        for a, r in zip(turns, reach):
            k = share * r * rng.uniform(.95, 1.04)
            verts.append((.6 * k * math.cos(a), .48 * k * math.sin(a), height + rng.uniform(-.05, .05)))
    # The crown: off to one side and only a little above the shoulder, so it reads as a worn top.
    verts.append((rng.uniform(-.1, .1), rng.uniform(-.08, .08), .53))
    faces = []
    for ring in range(len(rings) - 1):
        for i in range(sides):
            j = (i + 1) % sides
            faces.append((ring * sides + i, ring * sides + j, (ring + 1) * sides + j, (ring + 1) * sides + i))
    top = len(verts) - 1
    shoulder = (len(rings) - 1) * sides
    faces += [(shoulder + i, shoulder + (i + 1) % sides, top) for i in range(sides)]
    stone = mesh('field_stone', verts, faces, 'field_sand')
    for key in ('field_sand_dark', 'field_sand_worn'):
        stone.data.materials.append(kit_common.M[key])
    for poly in stone.data.polygons:
        poly.material_index = 2 if poly.normal.z > .6 else rng.choice((0, 0, 1))
    small = kit_common.ico('field_stone_small', (.42, -.2, .09), (1, 1, 1), 'stone', 1)
    turn = (Matrix.Rotation(rng.uniform(-.45, .45), 3, 'X')
            @ Matrix.Rotation(rng.uniform(-.45, .45), 3, 'Y'))
    for v in small.data.vertices:
        c = turn @ v.co
        c.x = c.x * .2 + rng.uniform(-.02, .02)
        c.y = c.y * .17 + rng.uniform(-.02, .02)
        c.z = min(c.z * .14, .08)
        v.co = c
    small.data.update()


def slab(name, at, half, thick, material, rng, chip=.12):
    """A flat stone, split along its bed: an oblong with its corners knocked off, its edges
    rounded under a little and no two sides quite straight."""
    corners = ((1, 1), (-1, 1), (-1, -1), (1, -1))
    outline = []
    for k, (sx, sy) in enumerate(corners):
        # Each corner is broken off by a chip of its own size, so the outline is eight sides.
        c = chip * rng.uniform(.6, 1.4)
        a = (sx * half[0], sy * half[1] - sy * c) if k % 2 == 0 else (sx * half[0] - sx * c, sy * half[1])
        b = (sx * half[0] - sx * c, sy * half[1]) if k % 2 == 0 else (sx * half[0], sy * half[1] - sy * c)
        outline += [a, b]
    outline = [(x + rng.uniform(-.03, .03), y + rng.uniform(-.02, .02)) for x, y in outline]
    # (height, share of the outline) from its underside to its worn top.
    rings = ((0, .9), (thick * .55, 1.0), (thick, .93))
    verts = []
    for z, share in rings:
        for x, y in outline:
            verts.append((at[0] + x * share, at[1] + y * share, at[2] + z + rng.uniform(-.012, .012)))
    n = len(outline)
    faces = [(r * n + i, r * n + (i + 1) % n, (r + 1) * n + (i + 1) % n, (r + 1) * n + i)
             for r in range(len(rings) - 1) for i in range(n)]
    faces += [tuple(range(n - 1, -1, -1)), tuple(range((len(rings) - 1) * n, len(rings) * n))]
    return mesh(name, verts, faces, material)


def stone_seat():
    """A seat at the cove's lookout: a long flat stone laid across two squat ones, the way a
    shepherd or a fisherman makes a place to sit and watch the water, with a stone or two
    fallen at its foot. In the field stone's sandstone, the seat itself paler and worn smooth
    on top where it has been sat on."""
    rng = random.Random(10401)
    for x, size in ((-.48, (.24, .3, .44)), (.5, (.22, .31, .4))):
        boulder('seat_leg', (x, rng.uniform(-.02, .02), .1), size, 'field_sand_dark', rng, top=.62, detail=1)
    top = slab('seat_top', (.02, 0, .34), (.78, .25), .11, 'field_sand_dark', rng)
    top.data.materials.append(kit_common.M['field_sand'])
    for poly in top.data.polygons:
        poly.material_index = 1 if poly.normal.z > .6 else 0
    # Small stones at its foot, and turf grown up round the legs.
    for at, size in (((.95, -.28, .04), (.13, .11, .08)), ((-.9, .22, .03), (.09, .08, .06)),
                     ((.72, .34, .03), (.07, .07, .05))):
        boulder('seat_stone', at, size, 'field_sand_dark', rng, top=.7, detail=1)
    base = kit_common.ico('seat_turf', (0, 0, -.02), (1.05, .5, .07), 'split_grass')
    for v in base.data.vertices:
        if v.co.z > -.03:
            v.co.z *= rng.uniform(.5, 1.2)
    rooted(base, .07, .16)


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
        split_rock()
        kit_common.export_static('split_rock', str(OUT), report=shaded)
        field_rock()
        kit_common.export_static('rock', str(OUT), report=shaded)
        stone_seat()
        kit_common.export_static('stone_seat', str(OUT), report=shaded)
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
