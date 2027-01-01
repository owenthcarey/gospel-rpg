"""The road's marks: the stones a traveler remembers the way by.

Two static props that replace the road kit's first models of the same names, which the full
build exports earlier (`road.py`), so these are the ones that ship. `terrace_marker` is a pair
of pale standing stones with a branch scratched on the taller one, and `spring_marker` a ring of
fitted stones round a spring with one dark standing stone behind it, marked the same way. The
first ones were bevelled boxes, which read as blocks of cut sugar rather than old stones. Each
keeps its first model's footprint, heights and the place and direction of its mark. Run through
Blender MCP or `npm run assets:build:markers`. Existing user scenes are preserved.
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
from mathutils import Vector

ROOT = Path(os.environ.get('GOSPEL_RPG_ROOT') or Path(__file__).resolve().parents[2])
OUT = Path(os.environ.get('GOSPEL_MODEL_OUTPUT', ROOT / 'public/assets/models'))
REPORT = ROOT / 'artifacts/markers'
sys.path.insert(0, str(ROOT / 'tools/blender'))
import kit_common
import shading
for module in (shading, kit_common):
    importlib.reload(module)
from kit_common import STATE, beam, finish

MARKER_PALETTE = {
    # Pale limestone, greyer where the weather has had its top, and the lichen on it.
    'mark_lime': ('marker_limestone', (.70, .66, .55)),
    'mark_lime_worn': ('marker_limestone_worn', (.58, .56, .49)),
    'mark_lichen': ('marker_lichen', (.47, .50, .30)),
    # The black basalt of the spring's stone, and its weathered top.
    'mark_basalt': ('marker_basalt', (.25, .26, .24)),
    'mark_basalt_worn': ('marker_basalt_worn', (.34, .35, .32)),
    # A branch scratched into the stone, and the spring's own stones, earth and water.
    'mark_cut': ('marker_scratch', (.24, .19, .14)),
    'mark_cut_pale': ('marker_scratch_pale', (.86, .80, .64)),
    'spring_stone': ('spring_rim_stone', (.56, .47, .32)),
    'spring_stone_pale': ('spring_rim_stone_pale', (.66, .57, .40)),
    'spring_bed': ('spring_bed', (.20, .18, .13)),
    'spring_water': ('spring_water', (.23, .45, .45)),
    'mark_grass': ('marker_grass', (.36, .44, .18)),
}
EXPORTS = ('terrace_marker', 'spring_marker')


def standing_stone(name, x, y, width, depth, height, rng, stone, worn, lichen=None, lean=0.):
    """An old standing stone: a slab of eight faces, flat on its broad front and back so a
    mark can be read there, a little irregular, broadest at its foot and broken off across the
    top on a slant, the way a weathered stone stands rather than a cut one."""
    rings = [(-.06, 1.04, 1.02), (.42, .97, .96), (.74, .9, .9), (.9, .76, .8)]
    # Corners at 22.5 degrees past each axis, so the faces across x and y are flat.
    angles = [math.radians(22.5 + 45 * k) for k in range(8)]
    rx, ry = width / 2 / math.cos(math.radians(22.5)), depth / 2 / math.cos(math.radians(22.5))
    # The top is broken off on a slant, higher on one side than the other.
    slant = rng.choice((-1, 1)) * rng.uniform(.07, .11)
    verts, faces = [], []
    for r_index, (z, kx, ky) in enumerate(rings):
        for a in angles:
            # The broad faces stay true so a mark lies flat on them; the corners wander.
            near_face = abs(math.sin(a)) > .9
            j = rng.uniform(-.015, .015) if near_face else rng.uniform(-.06, .06)
            px = math.cos(a) * rx * kx * (1 + j)
            py = math.sin(a) * ry * ky * (1 + j * .4)
            if r_index == len(rings) - 1:
                z = rings[-1][0] + slant * math.cos(a) + rng.uniform(-.025, .025)
            verts.append(Vector((x + px + lean * max(z, 0) * height, y + py, max(z, 0) * height + min(z, 0))))
    n = len(angles)
    for r in range(len(rings) - 1):
        for s in range(n):
            a, b = r * n + s, r * n + (s + 1) % n
            faces.append((a, b, b + n, a + n))
    # A crown of a few faces over the top ring, not quite in the middle.
    top = (len(rings) - 1) * n
    peak = len(verts)
    verts.append(Vector((x - width * slant * .8 + lean * height, y + depth * rng.uniform(-.1, .1),
                         height * (.97 + rng.uniform(-.01, .01)))))
    top_faces = []
    for s in range(n):
        faces.append((top + s, top + (s + 1) % n, peak))
        top_faces.append(len(faces) - 1)
    data = bpy.data.meshes.new(name)
    data.from_pydata([tuple(v) for v in verts], [], faces)
    data.update()
    o = bpy.data.objects.new(name, data)
    STATE['scene'].collection.objects.link(o)
    finish(o, name, stone)
    o.data.materials.append(kit_common.M[worn])
    if lichen:
        o.data.materials.append(kit_common.M[lichen])
    # The weather greys the crown and the top band; lichen takes a face or two up there.
    upper = range(2 * n, 3 * n)
    for f in top_faces:
        data.polygons[f].material_index = 1
    for s in upper:
        if rng.random() < .5:
            data.polygons[s].material_index = 1
    if lichen:
        for s in rng.sample(list(range(n, 2 * n)) + top_faces, 3):
            # Never the broad front or back, where it stood as a square patch behind the mark:
            # there it takes the face beside.
            beside = s + 1 if s in (n + 1, n + 5) else s
            data.polygons[beside].material_index = 2
    for poly in data.polygons:
        poly.use_smooth = False
    return o


def pebble(at, size, material, rng):
    """A small stone half sunk in the ground."""
    o = kit_common.ico('marker_pebble', at, size, material, 1)
    for v in o.data.vertices:
        v.co.x += rng.uniform(-.12, .12) * size[0]
        v.co.y += rng.uniform(-.12, .12) * size[1]
        # Sunk to below its middle, so only a worn top shows.
        v.co.z = max(min(v.co.z, size[2] * .45), -size[2] * .2)
    o.data.update()
    return o


def tufts(points, rng, height=.28):
    """Grass grown up round the foot of a stone that has stood a long time."""
    for x, y in points:
        for k in range(2):
            a = rng.uniform(0, math.tau)
            at = Vector((x + rng.uniform(-.04, .04), y + rng.uniform(-.04, .04), 0))
            tip = at + Vector((math.cos(a) * .08, math.sin(a) * .08, height * rng.uniform(.7, 1.1)))
            beam('marker_grass', at, tip, .025, 'mark_grass', 3, .15)


def clipped(polygon, triangle):
    """The part of a convex polygon inside a triangle, both as (x, z) points."""
    (ax, az), (bx, bz), (cx, cz) = triangle
    if (bx - ax) * (cz - az) - (bz - az) * (cx - ax) < 0:
        triangle = triangle[::-1]
    for (ax, az), (bx, bz) in zip(triangle, triangle[1:] + triangle[:1]):
        inside = lambda p: (bx - ax) * (p[1] - az) - (bz - az) * (p[0] - ax)
        kept = []
        for p, q in zip(polygon, polygon[1:] + polygon[:1]):
            dp, dq = inside(p), inside(q)
            if dp >= 0:
                kept.append(p)
            if dp * dq < 0:
                t = dp / (dp - dq)
                kept.append((p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t))
        polygon = kept
        if len(polygon) < 3:
            return []
    return polygon


def strip(name, stone, a, b, width, face, material):
    """A strip from `a` to `b`, points (x, z), scratched on the side of a stone that looks toward
    `face` along y. It is cut where the stone turns and laid on each of its faces, a few
    millimetres proud: as one flat piece it stood out past the stone's edge into the air."""
    a, b = Vector(a), Vector(b)
    side = (b - a).normalized().yx * width / 2
    side.x = -side.x
    outline = [tuple(p) for p in (a - side, b - side, b + side, a + side)]
    verts, faces = [], []
    stone.data.calc_loop_triangles()
    for triangle in stone.data.loop_triangles:
        corners = [stone.data.vertices[i].co for i in triangle.vertices]
        normal = (corners[1] - corners[0]).cross(corners[2] - corners[0]).normalized()
        if normal.y * face < .15:
            continue
        shape = clipped(outline, [(p.x, p.z) for p in corners])
        if not shape:
            continue
        start = len(verts)
        for x, z in shape:
            y = corners[0].y - ((x - corners[0].x) * normal.x + (z - corners[0].z) * normal.z) / normal.y
            verts.append((x, y + face * .006, z))
        order = list(range(start, len(verts)))
        # The outline runs one way round seen from -y; turned about for the other side.
        area = sum(p[0] * q[1] - q[0] * p[1] for p, q in zip(shape, shape[1:] + shape[:1]))
        faces.append(order if (area > 0) == (face < 0) else order[::-1])
    data = bpy.data.meshes.new(name)
    data.from_pydata(verts, [], faces)
    data.update()
    o = bpy.data.objects.new(name, data)
    STATE['scene'].collection.objects.link(o)
    return finish(o, name, material)


def branch_mark(stone, x, z, face, material, width=.038, size=1.):
    """A branch scratched on a stone's face, pointing west (-X): a stem with two short arms
    turned back from its tip, as the road's marks have always been drawn. It follows the
    stone round where that turns."""
    tip = (x - .14 * size, z)
    strip('branch_mark', stone, (x + .14 * size, z), tip, width, face, material)
    strip('branch_mark', stone, tip, (tip[0] + .1 * size, z + .1 * size), width, face, material)
    strip('branch_mark', stone, tip, (tip[0] + .1 * size, z - .1 * size), width, face, material)


def terrace_marker():
    """Two pale standing stones side by side, the taller on the west with a branch scratched on
    both its faces, pointing west along the terrace. Within the first pair's footprint, .92 by
    .4, and its heights, .85 and .66."""
    rng = random.Random(4207)
    stone = standing_stone('paired_pale_stone', -.29, 0, .42, .36, .85, rng, 'mark_lime', 'mark_lime_worn',
                   'mark_lichen', lean=-.03)
    standing_stone('paired_pale_stone', .29, .01, .4, .34, .66, rng, 'mark_lime_worn', 'mark_lime',
                   'mark_lichen', lean=.04)
    # The first marks' place: centred .28 along the west stone at .55 high, on both faces.
    for face in (-1, 1):
        branch_mark(stone, -.28, .55, face, 'mark_cut')
    for at, size in (((-.58, -.12, .04), (.1, .08, .07)), ((.56, .14, .03), (.08, .07, .06))):
        pebble(at, size, 'mark_lime_worn', rng)
    tufts([(-.5, .2), (.02, .2), (.5, -.18)], rng)


def spring_marker():
    """A spring in a ring of fitted stones, dark water in it, and behind it one dark standing
    stone with the branch scratched on both faces, pointing west. The basin keeps about the
    first one's reach, .72 about the middle, and the stone its place and height; the water lies in
    front of the stone, on the side the road comes by."""
    rng = random.Random(4211)
    # The bed of the spring, sunk a little, and the water standing in it, in front of the stone.
    pool = Vector((0, -.12, 0))
    kit_common.lathe('spring_bed', [(-.08, .5, .46), (.1, .48, .44)], 'spring_bed', 12, smooth=False)
    kit_common.lathe('spring_pool', [(.1, .4, .36), (.15, .4, .36)], 'spring_water', 12, smooth=False)
    for o in kit_common.parts[-2:]:
        o.location = pool
    # Fitted rim stones, each a worn block a little uneven in height and set; the dark stone
    # stands in the ring's place at the back.
    count = 12
    for k in range(count):
        a = k * math.tau / count + rng.uniform(-.05, .05)
        at = pool + Vector((math.cos(a) * .5, math.sin(a) * .46, .09 + rng.uniform(-.015, .02)))
        if at.y > .12 and abs(at.x) < .34:
            continue
        o = kit_common.box('spring_rim', at, (.27, .17 + rng.uniform(0, .03), .18 + rng.uniform(-.02, .03)),
                           'spring_stone_pale' if k % 3 == 0 else 'spring_stone', .035)
        o.rotation_euler = (rng.uniform(-.06, .06), rng.uniform(-.06, .06), a + math.pi / 2)
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.select_all(action='DESELECT')
        o.select_set(True)
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)
    # The dark stone stands behind the spring (+Y). The game's loader turns x about, so the
    # road's layout turns both props half round: the branch then points west and the water
    # lies on the camera's side.
    stone = standing_stone('single_dark_stone', 0, .32, .55, .28, 1.03, rng, 'mark_basalt', 'mark_basalt_worn',
                   'mark_lichen', lean=.02)
    # Scratched pale into the dark stone on both its faces, where the first marks were.
    for face in (-1, 1):
        branch_mark(stone, -.01, .70, face, 'mark_cut_pale', .036, 1.2)
    tufts([(-.42, .42), (.44, .4), (.52, -.5), (-.5, -.48), (.12, .55)], rng, .24)


def build():
    for folder in (OUT, REPORT):
        folder.mkdir(parents=True, exist_ok=True)
    prior = bpy.context.window.scene
    original = sorted(o.name for o in prior.objects)
    shaded = []
    try:
        scene = kit_common.begin('The Way - road marks workshop')
        for key, (name, color) in MARKER_PALETTE.items():
            kit_common.M[key] = kit_common.mat(name, color)
        terrace_marker()
        kit_common.export_static('terrace_marker', str(OUT), report=shaded)
        spring_marker()
        kit_common.export_static('spring_marker', str(OUT), report=shaded)
        bpy.data.libraries.write(str(ROOT / 'assets/source/markers-kit.blend'), {scene},
                                 fake_user=True, compress=True)
        report = {
            'blender': bpy.app.version_string,
            'exports': [{'id': name, 'bytes': (OUT / (name + '.glb')).stat().st_size,
                         'sha256': hashlib.sha256((OUT / (name + '.glb')).read_bytes()).hexdigest()}
                        for name in EXPORTS],
            'shading': shaded,
        }
        (REPORT / 'markers.json').write_text(json.dumps(report, indent=2) + '\n')
    finally:
        bpy.context.window.scene = prior
        assert sorted(o.name for o in prior.objects) == original
    return list(EXPORTS)


if __name__ == '__main__':
    print(json.dumps(build()))
