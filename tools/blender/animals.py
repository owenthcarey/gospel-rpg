"""Village animals: a goat, a sheep, a donkey, a hen, a duck, a dog, a gull and a cat, with short
looping clips.

Every creature is a handful of faceted parts, rigidly skinned to a small skeleton
and coloured from the shared palette with the same baked shading as the people.
Three clips are authored here, pose by pose: Idle, Walk (in place; the runtime
moves the animal) and Graze, which the hen spends pecking and the duck dabbling. The
duck is modelled afloat, with the waterline at Z = 0. The gull is modelled on the wing:
its Idle is a glide, its Walk one wingbeat and its Graze a look down at the water. Run through Blender MCP
or headlessly with `python3 tools/build_assets.py --animals`. Existing user scenes
are preserved. All dimensions are meters, Z up, front toward -Y.
"""
import hashlib
import importlib
import json
import math
import os
import random
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Matrix, Quaternion, Vector
from mathutils.bvhtree import BVHTree

ROOT = Path(os.environ.get('GOSPEL_RPG_ROOT') or Path(__file__).resolve().parents[2])
OUT = Path(os.environ.get('GOSPEL_MODEL_OUTPUT', ROOT / 'public/assets/models'))
REPORT = ROOT / 'artifacts/animals'
sys.path.insert(0, str(ROOT / 'tools/blender'))
import kit_common
import shading
for module in (shading, kit_common):
    importlib.reload(module)
from kit_common import box, cone, ico, beam, finish, parts, STATE
from shading import bake_vertex_shading

# Linear colours, as in kit_common.PALETTE.
ANIMAL_PALETTE = {
    'goat_coat': ('goat_coat', (.115, .075, .045)),
    'goat_light': ('goat_ear', (.30, .20, .115)),
    'horn': ('horn', (.44, .38, .27)),
    'hoof': ('hoof', (.045, .04, .035)),
    'wool': ('wool', (.80, .72, .55)),
    'wool_shade': ('wool_shade', (.64, .56, .40)),
    'sheep_face': ('awassi_face', (.19, .115, .065)),
    'donkey': ('donkey_coat', (.30, .26, .215)),
    'donkey_pale': ('donkey_muzzle', (.68, .63, .54)),
    'donkey_dark': ('donkey_stripe', (.085, .07, .06)),
    'hen': ('hen_feather', (.43, .19, .075)),
    'hen_dark': ('hen_tail', (.13, .075, .04)),
    'hen_wing': ('hen_wing', (.30, .125, .05)),
    'hen_pale': ('hen_breast', (.58, .34, .15)),
    'comb': ('comb', (.56, .05, .04)),
    'beak': ('beak', (.74, .50, .15)),
    'duck_body': ('duck_flank', (.46, .42, .35)),
    'duck_breast': ('duck_breast', (.17, .08, .05)),
    'duck_head': ('duck_head', (.025, .11, .07)),
    'duck_ring': ('duck_ring', (.78, .76, .68)),
    'duck_wing': ('duck_wing', (.24, .20, .16)),
    'duck_tail': ('duck_tail', (.05, .045, .04)),
    'duck_patch': ('duck_speculum', (.05, .11, .34)),
    # Ginger, so it stands out from the trodden paths it keeps to.
    'dog': ('dog_coat', (.34, .185, .075)),
    'dog_pale': ('dog_chest', (.80, .72, .56)),
    'dog_dark': ('dog_ear', (.22, .13, .065)),
    'gull': ('gull_breast', (.80, .80, .76)),
    'gull_back': ('gull_mantle', (.36, .40, .45)),
    'gull_tip': ('gull_wingtip', (.04, .04, .045)),
    'cat': ('cat_coat', (.27, .262, .275)),
    'cat_pale': ('cat_bib', (.74, .72, .66)),
    'cat_dark': ('cat_stripe', (.075, .07, .078)),
    'cat_eye': ('cat_eye', (.50, .52, .07)),
}
# Frames at 30 per second; looping clips end on the pose they start from.
CLIPS = {'Idle': 96, 'Walk': 32, 'Graze': 120}
# A bird on the wing repeats itself sooner, and a short loop keeps a small model small.
FLIGHT_CLIPS = {'Idle': 48, 'Walk': 16, 'Graze': 64}
X, Y, Z = Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1))


def loft(name, rings, material, sides=8, x=0.0, turn=None):
    """A faceted tube through (y, z, half_width, half_height) rings in the YZ plane.

    Cross-sections stand perpendicular to the path, so necks and heads keep their
    girth as they rise. `turn` rotates the cross-section; the default gives a flat
    back and belly.
    """
    turn = math.pi / sides if turn is None else turn
    centres = [Vector((x, y, z)) for y, z, _, _ in rings]
    verts, faces = [], []
    for i, (_, _, rx, rz) in enumerate(rings):
        tangent = (centres[min(i + 1, len(rings) - 1)] - centres[max(i - 1, 0)]).normalized()
        up = Vector((0, -tangent.z, tangent.y))
        for s in range(sides):
            a = turn + s * math.tau / sides
            verts.append(centres[i] + X * math.cos(a) * rx + up * math.sin(a) * rz)
    for r in range(len(rings) - 1):
        for s in range(sides):
            a, b = r * sides + s, r * sides + (s + 1) % sides
            faces.append((a, b, b + sides, a + sides))
    faces.append(tuple(range(sides)))
    faces.append(tuple(range((len(rings) - 1) * sides, len(rings) * sides)))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    work = bmesh.new()
    work.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(work, faces=work.faces)
    work.to_mesh(mesh)
    work.free()
    mesh.update()
    o = bpy.data.objects.new(name, mesh)
    STATE['scene'].collection.objects.link(o)
    return finish(o, name, material)


def tilt(obj, axis, angle, pivot=None):
    """Turn a part about its own origin, or about `pivot` for parts modelled in place."""
    turn = Quaternion(axis, angle)
    if pivot is None:
        obj.rotation_mode = 'QUATERNION'
        obj.rotation_quaternion = turn @ obj.rotation_quaternion
        return obj
    bpy.context.view_layer.update()
    obj.data.transform(obj.matrix_world)
    obj.matrix_world = Matrix.Identity(4)
    pivot = Vector(pivot)
    for v in obj.data.vertices:
        v.co = pivot + turn @ (v.co - pivot)
    obj.data.update()
    return obj


def ridge(name, rings, material, lift=.004, width=.03, depth=.012):
    """A thin strip of colour along the flat top of a default eight-sided loft."""
    return loft(name, [(y, z + rz * .924 + lift, width, depth) for y, z, _, rz in rings], material, 4,
                0, math.pi / 4)


def roughen(obj, rng, amount):
    for v in obj.data.vertices:
        v.co += Vector((rng.uniform(-1, 1), rng.uniform(-1, 1), rng.uniform(-1, 1))) * amount
    obj.data.update()
    return obj


def eye(skull, toward, across, material='eye', proud=.004, thick=.012):
    """An eye lying flat on the skull where a line in from `toward` meets it, whatever way that
    part of the face slants. Set by eye instead, most of them stood in the air beside it."""
    bpy.context.view_layer.update()
    tree = BVHTree.FromPolygons([skull.matrix_world @ v.co for v in skull.data.vertices],
                                [tuple(p.vertices) for p in skull.data.polygons])
    start, aim = (Vector(v) for v in toward)
    spot, normal, *_ = tree.ray_cast(start, (aim - start).normalized())
    mark = box('head_eye', spot + normal * (proud - thick / 2), (across, across, thick), material)
    mark.rotation_mode = 'QUATERNION'
    mark.rotation_quaternion = normal.to_track_quat('Z', 'Y')
    return mark


def side_eye(skull, sign, y, z, across, **look):
    return eye(skull, ((sign, y, z), (0, y, z)), across, **look)


def leg(tag, x, y, top, knee, radius, coat, hoof='hoof', knee_y=0.0, foot=.05):
    """One stiff leg: an upper and a lower taper and a dark hoof, all on one bone."""
    beam(tag + '_upper', (x, y, top), (x, y + knee_y, knee), radius, coat, 5, .72)
    beam(tag + '_lower', (x, y + knee_y, knee + .02), (x, y, foot), radius * .66, coat, 5, .8)
    cone(tag + '_hoof', (x, y - .008, foot / 2), radius * .78, radius * .6, foot, hoof, 5)


def settle(bones, drop, top):
    """Shorten the legs by `drop` from a hip at `top`, lowering everything they carry."""
    bpy.context.view_layer.update()
    squash = (top - drop) / top
    for obj in parts:
        obj.data.transform(obj.matrix_world)
        obj.matrix_world = Matrix.Identity(4)
        carried = not obj.name.startswith('leg')
        for v in obj.data.vertices:
            v.co.z = v.co.z - drop if carried else v.co.z * squash
        obj.data.update()
    lowered = []
    for name, head, tail, parent in bones:
        head, tail = Vector(head), Vector(tail)
        if name.startswith('leg'):
            head.z -= drop
        elif name != 'root':
            head.z -= drop
            tail.z -= drop
        lowered.append((name, tuple(head), tuple(tail), parent))
    return lowered


def grow(bones, factor):
    """Scale a finished animal about the origin, bones and all."""
    bpy.context.view_layer.update()
    for obj in parts:
        obj.data.transform(obj.matrix_world)
        obj.matrix_world = Matrix.Identity(4)
        obj.data.transform(Matrix.Scale(factor, 4))
        obj.data.update()
    return [(name, tuple(Vector(head) * factor), tuple(Vector(tail) * factor), parent)
            for name, head, tail, parent in bones]


def quadruped_bones(shoulder, hip, height, neck, head, muzzle, tail, ears, stance):
    """root → body → neck → head (ears), four legs and a tail."""
    bones = [
        ('root', (0, 0, 0), (0, 0, .12), None),
        ('body', (0, hip, height), (0, shoulder, height), 'root'),
        ('neck', neck, head, 'body'),
        ('head', head, muzzle, 'neck'),
        ('tail', tail[0], tail[1], 'body'),
    ]
    for side, sign in (('l', -1), ('r', 1)):
        bones.append(('leg_f' + side, (sign * stance, shoulder + .04, height - .08),
                      (sign * stance, shoulder + .04, 0), 'body'))
        bones.append(('leg_b' + side, (sign * stance, hip - .04, height - .08),
                      (sign * stance, hip - .04, 0), 'body'))
        bones.append(('ear_' + side, (sign * ears[0].x, ears[0].y, ears[0].z),
                      (sign * ears[1].x, ears[1].y, ears[1].z), 'head'))
    return bones


def goat():
    rng = random.Random(4101)
    roughen(loft('body_barrel', [(-.31, .50, .07, .09), (-.24, .515, .125, .155), (-.02, .52, .15, .17),
                                 (.19, .515, .14, .155), (.29, .52, .095, .115), (.33, .53, .045, .06)],
                 'goat_coat'), rng, .006)
    loft('neck_column', [(-.21, .56, .08, .10), (-.31, .69, .066, .082), (-.365, .80, .056, .066)],
         'goat_coat', 6)
    skull = loft('head_skull', [(-.30, .845, .04, .045), (-.355, .86, .074, .078), (-.45, .825, .064, .064),
                                (-.545, .775, .042, .042)], 'goat_coat', 6)
    loft('head_muzzle', [(-.535, .78, .041, .04), (-.585, .757, .033, .03)], 'goat_light', 6)
    cone('head_beard', (0, -.50, .715), .004, .024, .11, 'goat_coat', 4)
    for sign in (-1, 1):
        beam('head_horn', (sign * .034, -.365, .915), (sign * .058, -.30, 1.02), .02, 'horn', 5, .7)
        beam('head_horn_tip', (sign * .058, -.30, 1.015), (sign * .082, -.215, 1.035), .014, 'horn', 5, .35)
        side_eye(skull, sign, -.40, .862, .024)
        ear = box('ear_l' if sign < 0 else 'ear_r', (sign * .092, -.345, .846), (.11, .055, .016), 'goat_light')
        tilt(ear, Y, sign * .6)
        for tag, y in (('leg_f', -.20), ('leg_b', .22)):
            leg(tag + ('l' if sign < 0 else 'r'), sign * .085, y, .47, .24, .052, 'goat_coat')
    beam('tail_tuft', (0, .32, .56), (0, .375, .67), .028, 'goat_coat', 4, .4)
    return settle(quadruped_bones(-.24, .24, .52, (0, -.21, .56), (0, -.34, .81), (0, -.585, .757),
                                  ((0, .32, .56), (0, .375, .67)),
                                  (Vector((.05, -.345, .875)), Vector((.137, -.345, .815))), .085), .06, .44)


def sheep():
    rng = random.Random(4203)
    roughen(loft('body_fleece', [(-.30, .51, .09, .11), (-.23, .53, .165, .185), (-.02, .545, .19, .20),
                                 (.20, .535, .18, .19), (.30, .52, .12, .14), (.34, .51, .06, .07)],
                 'wool'), rng, .016)
    roughen(ico('body_fleece_top', (0, -.02, .64), (.15, .25, .10), 'wool', 1), rng, .014)
    roughen(ico('body_fleece_chest', (0, -.25, .50), (.12, .09, .13), 'wool_shade', 1), rng, .01)
    loft('neck_column', [(-.22, .58, .09, .10), (-.31, .68, .072, .08), (-.355, .765, .06, .065)],
         'wool_shade', 6)
    skull = loft('head_skull', [(-.30, .80, .045, .05), (-.35, .82, .072, .074), (-.44, .785, .062, .06),
                                (-.53, .735, .043, .04), (-.565, .72, .034, .03)], 'sheep_face', 6)
    roughen(ico('head_poll', (0, -.33, .855), (.066, .055, .04), 'wool', 1), rng, .006)
    for sign in (-1, 1):
        side_eye(skull, sign, -.395, .822, .022)
        ear = box('ear_l' if sign < 0 else 'ear_r', (sign * .085, -.335, .806), (.10, .05, .016), 'sheep_face')
        tilt(ear, Y, sign * .7)
        for tag, y in (('leg_f', -.19), ('leg_b', .22)):
            leg(tag + ('l' if sign < 0 else 'r'), sign * .095, y, .46, .23, .05, 'sheep_face')
    # The broad Awassi tail hangs over the hocks.
    roughen(loft('tail_fat', [(.31, .56, .055, .05), (.365, .47, .075, .05), (.37, .36, .05, .035)],
                 'wool_shade', 6), rng, .006)
    return settle(quadruped_bones(-.23, .24, .53, (0, -.22, .58), (0, -.33, .78), (0, -.565, .72),
                                  ((0, .31, .56), (0, .37, .36)),
                                  (Vector((.047, -.335, .838)), Vector((.123, -.335, .774))), .095), .09, .45)


def donkey():
    rng = random.Random(4307)
    barrel = [(-.50, .78, .11, .15), (-.42, .80, .19, .24), (-.12, .785, .225, .255),
              (.22, .79, .22, .245), (.44, .81, .175, .21), (.52, .82, .09, .11)]
    roughen(loft('body_barrel', barrel, 'donkey'), rng, .007)
    loft('body_belly', [(-.40, .69, .09, .06), (-.30, .61, .135, .07), (-.05, .585, .165, .08),
                        (.26, .61, .14, .07), (.38, .70, .09, .06)],
         'donkey_pale', 6)
    # The dark stripe along the spine and across the shoulders that every donkey carries.
    ridge('body_stripe', barrel[1:5], 'donkey_dark')
    for sign in (-1, 1):
        tilt(box('body_cross', (sign * .132, -.37, .96), (.17, .05, .018), 'donkey_dark'), Y, sign * .897)
    loft('neck_column', [(-.36, .86, .14, .19), (-.52, 1.02, .105, .145), (-.62, 1.17, .088, .11)],
         'donkey', 6)
    loft('neck_mane', [(-.37, 1.05, .022, .05), (-.50, 1.185, .024, .06), (-.585, 1.30, .02, .045)],
         'donkey_dark', 4, 0, math.pi / 4)
    skull = loft('head_skull', [(-.55, 1.22, .06, .07), (-.62, 1.245, .11, .125), (-.77, 1.165, .10, .105),
                                (-.93, 1.055, .072, .072)], 'donkey', 6)
    loft('head_muzzle', [(-.915, 1.066, .072, .07), (-1.0, 1.008, .066, .058), (-1.03, .99, .046, .04)],
         'donkey_pale', 6)
    for sign in (-1, 1):
        side_eye(skull, sign, -.69, 1.235, .034)
        ear = loft('ear_l' if sign < 0 else 'ear_r',
                   [(-.60, 1.255, .034, .02), (-.565, 1.44, .058, .024), (-.535, 1.62, .014, .008)],
                   'donkey', 4, sign * .042, 0)
        tilt(ear, Y, sign * .26, (sign * .042, -.60, 1.255))
        for tag, y in (('leg_f', -.36), ('leg_b', .40)):
            leg(tag + ('l' if sign < 0 else 'r'), sign * .13, y, .70, .36, .078, 'donkey', 'donkey_dark', 0, .07)
    beam('tail_dock', (0, .52, .84), (0, .60, .50), .03, 'donkey', 5, .7)
    roughen(cone('tail_tuft', (0, .615, .39), .046, .012, .24, 'donkey_dark', 5), rng, .004)
    return settle(quadruped_bones(-.42, .44, .79, (0, -.36, .86), (0, -.58, 1.20), (0, -1.03, .99),
                                  ((0, .52, .84), (0, .61, .28)),
                                  (Vector((.042, -.60, 1.255)), Vector((.136, -.535, 1.61))), .13), .07, .71)


def hen():
    rng = random.Random(4409)
    roughen(loft('body_breast', [(-.13, .215, .035, .045), (-.085, .215, .078, .09), (.01, .225, .09, .10),
                                 (.09, .245, .07, .075), (.14, .275, .035, .04)], 'hen', 6, 0, 0), rng, .004)
    loft('body_front', [(-.142, .208, .026, .034), (-.10, .20, .06, .072), (-.05, .20, .06, .07)], 'hen_pale', 6, 0, 0)
    for sign in (-1, 1):
        wing = roughen(ico('wing_l' if sign < 0 else 'wing_r', (sign * .082, .01, .235), (.022, .095, .06),
                           'hen_wing', 1), rng, .003)
        tilt(wing, X, -.12)
    for lift, spread in ((.15, 0), (.125, -.032), (.125, .032)):
        feather = box('tail_feather', (spread, .15, .268 + lift * .4), (.03, .07, lift), 'hen_dark')
        tilt(feather, X, -.6)
        tilt(feather, Z, -spread * 9, (0, .13, .27))
    loft('neck_column', [(-.085, .26, .042, .046), (-.115, .33, .032, .034), (-.125, .385, .028, .03)],
         'hen_pale', 5)
    skull = roughen(ico('head_skull', (0, -.135, .405), (.034, .042, .036), 'hen', 1), rng, .002)
    cone_obj = cone('head_beak', (0, -.188, .398), .016, .002, .05, 'beak', 4)
    tilt(cone_obj, X, math.pi / 2)
    box('head_comb', (0, -.135, .448), (.012, .055, .028), 'comb')
    box('head_comb_front', (0, -.158, .44), (.012, .02, .02), 'comb')
    box('head_wattle', (0, -.157, .372), (.014, .018, .034), 'comb')
    for sign in (-1, 1):
        side_eye(skull, sign, -.148, .412, .012, proud=.002, thick=.008)
        side = 'l' if sign < 0 else 'r'
        beam('leg_' + side + '_shank', (sign * .04, .01, .14), (sign * .04, .0, .012), .009, 'beak', 4, .9)
        box('leg_' + side + '_foot', (sign * .04, -.03, .008), (.045, .075, .014), 'beak')
    bones = [
        ('root', (0, 0, 0), (0, 0, .06), None),
        ('body', (0, .10, .22), (0, -.10, .22), 'root'),
        ('neck', (0, -.085, .26), (0, -.125, .385), 'body'),
        ('head', (0, -.125, .385), (0, -.20, .398), 'neck'),
        ('tail', (0, .13, .27), (0, .20, .40), 'body'),
    ]
    for side, sign in (('l', -1), ('r', 1)):
        bones.append(('leg_' + side, (sign * .04, .01, .15), (sign * .04, .01, 0), 'root'))
        bones.append(('wing_' + side, (sign * .08, -.06, .27), (sign * .08, .10, .22), 'body'))
    return settle(bones, .05, .14)


def duck():
    """A drake afloat. Z = 0 is the waterline; the hull below it never shows."""
    rng = random.Random(5521)
    roughen(loft('body_hull', [(.235, .075, .028, .022), (.15, .05, .088, .062), (.02, .04, .118, .088),
                               (-.11, .045, .104, .084), (-.185, .055, .058, .058)], 'duck_body', 8), rng, .003)
    loft('body_breast', [(-.215, .058, .034, .04), (-.185, .05, .07, .066), (-.125, .042, .104, .084)],
         'duck_breast', 8)
    for sign in (-1, 1):
        side = 'l' if sign < 0 else 'r'
        wing = roughen(ico('wing_' + side, (sign * .092, .035, .088), (.03, .14, .058), 'duck_wing', 1),
                       rng, .003)
        tilt(wing, X, .1)
        box('wing_' + side + '_patch', (sign * .112, .075, .082), (.012, .06, .026), 'duck_patch')
        box('tail_edge', (sign * .034, .225, .078), (.028, .07, .012), 'duck_ring')
    feather = box('tail_feather', (0, .245, .092), (.05, .09, .018), 'duck_tail')
    tilt(feather, X, -.38, (0, .20, .08))
    curl = box('tail_curl', (0, .225, .118), (.022, .04, .02), 'duck_tail')
    tilt(curl, X, -.9, (0, .21, .10))
    loft('neck_ring', [(-.165, .105, .05, .05), (-.172, .126, .046, .046)], 'duck_ring', 6, 0, 0)
    loft('neck_column', [(-.172, .123, .044, .044), (-.186, .16, .04, .04), (-.195, .192, .038, .038)],
         'duck_head', 6, 0, 0)
    skull = roughen(ico('head_skull', (0, -.212, .222), (.05, .062, .047), 'duck_head', 1), rng, .002)
    bill = box('head_bill', (0, -.292, .206), (.038, .075, .016), 'beak')
    tilt(bill, X, .12, (0, -.255, .21))
    box('head_bill_tip', (0, -.33, .198), (.032, .012, .014), 'duck_tail')
    for sign in (-1, 1):
        side_eye(skull, sign, -.228, .236, .012, proud=.002, thick=.008)
    bones = [
        ('root', (0, 0, 0), (0, 0, .05), None),
        # The body pivots about its middle, so a dabble sends the breast down and the tail up.
        ('body', (0, .03, .03), (0, -.17, .03), 'root'),
        ('neck', (0, -.165, .105), (0, -.195, .192), 'body'),
        ('head', (0, -.195, .192), (0, -.29, .206), 'neck'),
        ('tail', (0, .20, .08), (0, .29, .10), 'body'),
    ]
    for side, sign in (('l', -1), ('r', 1)):
        bones.append(('wing_' + side, (sign * .09, -.08, .10), (sign * .09, .12, .08), 'body'))
    # A little larger than life, so it still reads as a duck from the far bank.
    return grow(bones, 1.3)


def dog():
    """A village dog: deep chest, tucked waist, pricked ears and a tail curled over its back."""
    rng = random.Random(6007)
    roughen(loft('body_barrel', [(-.27, .47, .06, .08), (-.20, .465, .105, .14), (-.03, .475, .105, .13),
                                 (.13, .495, .082, .098), (.24, .485, .092, .11), (.30, .475, .045, .055)],
                 'dog'), rng, .004)
    loft('body_chest', [(-.28, .437, .055, .05), (-.17, .395, .08, .055), (-.03, .40, .066, .045)],
         'dog_pale', 6)
    loft('neck_column', [(-.19, .52, .078, .09), (-.27, .615, .066, .076), (-.31, .685, .058, .064)],
         'dog', 6)
    skull = loft('head_skull', [(-.25, .705, .045, .05), (-.31, .722, .082, .08), (-.39, .705, .072, .066),
                                (-.43, .69, .052, .048)], 'dog', 6)
    loft('head_muzzle', [(-.42, .684, .046, .04), (-.50, .668, .036, .031), (-.53, .664, .024, .021)],
         'dog_pale', 6)
    box('head_nose', (0, -.534, .672), (.028, .022, .022), 'hoof')
    for sign in (-1, 1):
        side = 'l' if sign < 0 else 'r'
        side_eye(skull, sign, -.365, .732, .024)
        ear = cone('ear_' + side, (sign * .052, -.30, .815), .036, .003, .095, 'dog_dark', 4)
        tilt(ear, Y, sign * .22)
        for tag, y, top in (('leg_f', -.19, .43), ('leg_b', .22, .45)):
            leg(tag + side, sign * .072, y, top, .22, .05, 'dog', 'dog_pale', .03 if tag == 'leg_b' else 0, .05)
    beam('tail_base', (0, .29, .50), (0, .36, .63), .03, 'dog', 5, .8)
    beam('tail_curl', (0, .36, .625), (0, .315, .715), .024, 'dog', 5, .7)
    beam('tail_tip', (0, .318, .71), (0, .262, .725), .018, 'dog_pale', 4, .5)
    return settle(quadruped_bones(-.20, .22, .48, (0, -.19, .52), (0, -.30, .69), (0, -.53, .664),
                                  ((0, .29, .50), (0, .34, .70)),
                                  (Vector((.052, -.30, .77)), Vector((.062, -.30, .87))), .072), .11, .44)


# Drawn at life size and then grown, so it can be picked out from across a courtyard.
CAT_SIZE = 1.3


def cat():
    """A grey house cat with a white bib and socks, a dark stripe down its back and a long tail."""
    rng = random.Random(7411)
    barrel = [(-.17, .25, .036, .046), (-.12, .25, .06, .072), (.0, .255, .058, .068),
              (.11, .258, .064, .074), (.17, .255, .052, .06), (.20, .25, .026, .032)]
    roughen(loft('body_barrel', barrel, 'cat'), rng, .002)
    ridge('body_stripe', barrel[1:5], 'cat_dark', 0, .02, .006)
    loft('body_bib', [(-.177, .238, .032, .034), (-.11, .204, .044, .034), (-.02, .198, .034, .024)],
         'cat_pale', 6)
    loft('neck_column', [(-.12, .268, .046, .05), (-.165, .312, .042, .046), (-.19, .345, .04, .042)],
         'cat', 6)
    skull = roughen(ico('head_skull', (0, -.222, .366), (.058, .06, .052), 'cat', 1), rng, .002)
    box('head_muzzle', (0, -.262, .348), (.046, .05, .032), 'cat_pale')
    box('head_nose', (0, -.285, .36), (.014, .01, .01), 'comb')
    for sign in (-1, 1):
        side = 'l' if sign < 0 else 'r'
        eye(skull, ((sign * .06, -.5, .381), (sign * .026, -.25, .381)), .015, 'cat_eye', .002, .008)
        ear = cone('ear_' + side, (sign * .036, -.212, .43), .027, .002, .058, 'cat', 4)
        tilt(ear, Y, sign * .18)
        for tag, y in (('leg_f', -.12), ('leg_b', .14)):
            leg(tag + side, sign * .043, y, .225, .11, .027, 'cat', 'cat_pale',
                .02 if tag == 'leg_b' else 0, .034)
    beam('tail_base', (0, .19, .262), (0, .27, .30), .02, 'cat', 5, .85)
    beam('tail_mid', (0, .268, .298), (0, .33, .375), .017, 'cat', 5, .85)
    beam('tail_tip', (0, .329, .372), (0, .348, .455), .014, 'cat_dark', 4, .6)
    return grow(quadruped_bones(-.12, .14, .25, (0, -.12, .268), (0, -.19, .345), (0, -.295, .35),
                                ((0, .19, .262), (0, .30, .36)),
                                (Vector((.036, -.212, .405)), Vector((.042, -.212, .465))), .043),
                CAT_SIZE)


def narrow(obj, sign, factor):
    """Draw the outer end of a wing panel in toward its leading edge, so the wing tapers."""
    xs = [v.co.x * sign for v in obj.data.vertices]
    front = min(v.co.y for v in obj.data.vertices)
    for v in obj.data.vertices:
        if v.co.x * sign > (min(xs) + max(xs)) / 2:
            v.co.y = front + (v.co.y - front) * factor
    obj.data.update()
    return obj


def gull():
    """A gull on the wing, seen mostly from above: grey mantle, white head and tail, black tips."""
    loft('body_hull', [(-.21, .0, .026, .026), (-.12, .0, .058, .052), (.0, .0, .068, .058),
                       (.13, .006, .046, .036), (.21, .012, .022, .016)], 'gull', 6)
    box('body_mantle', (0, .01, .052), (.092, .2, .02), 'gull_back')
    ico('head_skull', (0, -.245, .02), (.044, .054, .042), 'gull', 1)
    bill = box('head_bill', (0, -.31, .008), (.017, .052, .018), 'beak')
    tilt(bill, X, .12, (0, -.285, .012))
    loft('tail_fan', [(.19, .012, .03, .012), (.27, .014, .062, .007), (.33, .014, .078, .005)],
         'gull', 4, 0, 0)
    bones = [
        ('root', (0, 0, 0), (0, 0, .05), None),
        ('body', (0, .05, 0), (0, -.15, 0), 'root'),
        ('head', (0, -.2, .012), (0, -.3, .012), 'body'),
        ('tail', (0, .19, .012), (0, .3, .012), 'body'),
    ]
    for side, sign in (('l', -1), ('r', 1)):
        # The arm sweeps a little forward and the hand back again, as a gull's wing does.
        arm = narrow(box('wing_' + side + '_arm', (sign * .2, -.004, .034), (.3, .17, .016),
                         'gull_back'), sign, .8)
        tilt(arm, Z, sign * .1, (sign * .06, 0, .034))
        hand = narrow(box('tip_' + side + '_hand', (sign * .45, -.012, .034), (.24, .136, .012),
                          'gull_back'), sign, .6)
        tilt(hand, Z, -sign * .2, (sign * .34, -.02, .034))
        end = narrow(box('tip_' + side + '_end', (sign * .6, -.039, .034), (.085, .082, .01),
                         'gull_tip'), sign, .45)
        tilt(end, Z, -sign * .2, (sign * .34, -.02, .034))
        bones.append(('wing_' + side, (sign * .06, 0, .034), (sign * .34, -.02, .034), 'body'))
        bones.append(('tip_' + side, (sign * .34, -.02, .034), (sign * .62, .03, .034), 'wing_' + side))
    return bones


def ease(t):
    t = max(0.0, min(1.0, t))
    return t * t * (3 - 2 * t)


def pulse(phase, start, end):
    """0 → 1 → 0 across [start, end], eased at both ends."""
    if phase <= start or phase >= end:
        return 0.0
    return math.sin((phase - start) / (end - start) * math.pi) ** 2


def quadruped_pose(turn, move, clip, phase, graze=(1.9, -1.1), stride=.42):
    """Pose a four-legged animal. `turn(bone, axis, angle)` and `move(bone, offset)`.

    `graze` is how far the neck drops and the head lifts back so the muzzle meets the grass.
    """
    wave = math.sin(phase * math.tau)
    if clip == 'Walk':
        for bone, sign in (('leg_fl', 1), ('leg_br', 1), ('leg_fr', -1), ('leg_bl', -1)):
            turn(bone, X, -sign * wave * stride)
        move('body', Z * (math.cos(phase * 2 * math.tau) * .008))
        turn('body', Y, wave * .02)
        turn('neck', X, .06 + math.sin(phase * 2 * math.tau + .6) * .05)
        turn('head', X, -math.sin(phase * 2 * math.tau + .6) * .04)
        turn('tail', X, math.sin(phase * math.tau + 1) * .12)
        for side, sign in (('l', -1), ('r', 1)):
            turn('ear_' + side, Y, sign * wave * .05)
        return
    if clip == 'Graze':
        down = ease(phase / .2) - ease((phase - .82) / .18)
        nibble = math.sin(phase * math.tau * 9) * .035 * down
        turn('neck', X, down * graze[0] + nibble)
        turn('head', X, down * graze[1] - nibble * 1.4)
        turn('body', X, down * .035)
        turn('tail', X, pulse(phase, .35, .55) * .5 - pulse(phase, .6, .72) * .3)
        turn('tail', Z, math.sin(phase * math.tau * 3) * .25 * pulse(phase, .3, .75))
        for side, sign in (('l', -1), ('r', 1)):
            turn('ear_' + side, Y, sign * pulse(phase, .44 if sign > 0 else .5, .56 if sign > 0 else .62) * .45)
        return
    # Idle: breathing, an unhurried look to one side and back, an ear flick and a tail swish.
    breath = math.sin(phase * math.tau * 2)
    move('body', Z * (breath * .003))
    look = pulse(phase, .12, .52) * .32 - pulse(phase, .58, .94) * .22
    turn('neck', Z, look * .6)
    turn('head', Z, look * .7)
    turn('neck', X, breath * .012 + pulse(phase, .58, .94) * .06)
    turn('tail', Z, math.sin(phase * math.tau * 4) * .35 * pulse(phase, .62, .88))
    turn('tail', X, pulse(phase, .62, .88) * .25)
    for side, sign in (('l', -1), ('r', 1)):
        turn('ear_' + side, Y, sign * pulse(phase, .30 if sign > 0 else .72, .38 if sign > 0 else .80) * .55)


def hen_pose(turn, move, clip, phase):
    wave = math.sin(phase * math.tau)
    if clip == 'Walk':
        turn('leg_l', X, -wave * .7)
        turn('leg_r', X, wave * .7)
        move('root', Z * (abs(math.cos(phase * math.tau)) * .006))
        # The head holds still, then darts forward with each step.
        dart = (abs(wave) ** .5) * .022
        move('neck', -Y * dart + Z * (dart * .25))
        turn('body', X, .04 + math.cos(phase * 2 * math.tau) * .03)
        turn('tail', X, -math.cos(phase * 2 * math.tau) * .08)
        for side, sign in (('l', -1), ('r', 1)):
            turn('wing_' + side, Y, sign * abs(wave) * .05)
        return
    if clip == 'Graze':
        # Two quick pecks, a pause to look about, then a third.
        peck = max(pulse(phase, .08, .22), pulse(phase, .26, .40), pulse(phase, .68, .84))
        turn('body', X, peck * .3)
        move('body', Z * (peck * .022))
        turn('neck', X, peck * 1.05)
        turn('head', X, peck * .3)
        turn('tail', X, -peck * .3)
        look = pulse(phase, .44, .62)
        turn('head', Z, look * .7)
        turn('neck', Z, look * .25)
        return
    # Idle: a hen never looks at anything for long.
    yaw = 0.0
    for start, end, angle in ((.06, .26, .55), (.30, .46, -.4), (.56, .70, .3), (.76, .92, -.6)):
        if start <= phase < end:
            yaw = angle * min(1.0, (phase - start) / .03, (end - phase) / .03)
    turn('head', Z, yaw)
    turn('neck', Z, yaw * .3)
    turn('neck', X, pulse(phase, .30, .46) * .12)
    turn('tail', X, -pulse(phase, .48, .56) * .35)
    for side, sign in (('l', -1), ('r', 1)):
        turn('wing_' + side, Y, sign * pulse(phase, .94, 1.0) * .12)
    move('body', Z * (math.sin(phase * math.tau * 3) * .0015))


def duck_pose(turn, move, clip, phase):
    wave = math.sin(phase * math.tau)
    if clip == 'Walk':
        # Paddling: the body wags over the unseen feet and the head nods with each stroke.
        turn('body', Z, wave * .07)
        turn('body', Y, wave * .05)
        turn('body', X, -.03 + math.cos(phase * 2 * math.tau) * .02)
        nod = (abs(wave) ** .6) * .014
        move('neck', -Y * (nod * 1.3))
        turn('neck', Z, -wave * .05)
        turn('tail', Z, math.sin(phase * 2 * math.tau) * .22)
        move('root', Z * (math.cos(phase * 2 * math.tau) * .003))
        return
    if clip == 'Graze':
        # Dabbling: tip forward until only the tail shows, paddle to hold it, then right again.
        down = ease((phase - .1) / .14) - ease((phase - .72) / .14)
        hold = pulse(phase, .22, .74)
        turn('body', X, down * 1.22 + math.sin(phase * math.tau * 7) * .05 * hold)
        move('body', Z * (-down * .045))
        turn('neck', X, down * 1.1)
        turn('head', X, down * .35)
        turn('tail', Z, math.sin(phase * math.tau * 9) * .3 * hold)
        turn('tail', X, -down * .2)
        # A shake of the head and tail once it is upright again.
        shake = pulse(phase, .86, .98)
        turn('head', Z, math.sin(phase * math.tau * 16) * .35 * shake)
        turn('tail', Z, math.sin(phase * math.tau * 16) * .4 * shake)
        return
    # Idle: riding the ripples, a look about, a wag of the tail and a settle of the wings.
    move('root', Z * (math.sin(phase * math.tau * 2) * .004))
    turn('body', Y, math.sin(phase * math.tau * 2 + .8) * .03)
    turn('body', X, math.sin(phase * math.tau) * .02)
    look = pulse(phase, .10, .42) * .7 - pulse(phase, .50, .78) * .55
    turn('head', Z, look * .7)
    turn('neck', Z, look * .3)
    turn('tail', Z, math.sin(phase * math.tau * 6) * .4 * pulse(phase, .80, .96))
    for side, sign in (('l', -1), ('r', 1)):
        turn('wing_' + side, Y, sign * pulse(phase, .44, .54) * .16)


def dog_pose(turn, move, clip, phase):
    """A quadruped that sniffs where the others graze, and whose tail is seldom still."""
    quadruped_pose(turn, move, clip, phase, graze=(1.45, -.6), stride=.5)
    if clip == 'Idle':
        turn('tail', Z, math.sin(phase * math.tau * 8) * .4 * (1 - pulse(phase, .62, .88)))
    elif clip == 'Walk':
        turn('tail', Z, math.sin(phase * math.tau * 2) * .3)


def cat_pose(turn, move, clip, phase):
    """A cat walks like the rest, but it rests sitting down and spends its Graze washing a paw."""
    if clip == 'Walk':
        quadruped_pose(turn, move, clip, phase, stride=.5)
        # Tail carried high, its tip swaying.
        turn('tail', X, .22)
        turn('tail', Z, math.sin(phase * math.tau) * .18)
        return
    # Sitting: rump on the ground, back sloping up to the shoulders, forelegs straight under
    # them and the hind legs folded flat beneath, their paws showing beside the forepaws.
    sit = .75
    breath = math.sin(phase * math.tau * 2)
    turn('body', X, -sit)
    move('body', Z * ((-.172 + breath * .002) * CAT_SIZE))
    for side, sign in (('l', -1), ('r', 1)):
        turn('leg_f' + side, X, sit)
        # Folded: the thigh is drawn up into the haunch and the shin slants down and forward
        # from it, so the paw rests just behind the forepaw. Offsets are in the body's tilted frame.
        turn('leg_b' + side, X, sit - 1.1)
        move('leg_b' + side, (X * (sign * .014) + Y * .006 + Z * .067) * CAT_SIZE)
    turn('neck', X, sit * .4)
    turn('head', X, sit * .6)
    # The tail lies on the ground and curls round the left flank: rolled so its curve lies
    # flat, swept forward, then the body's tilt undone.
    flick = 0.0
    if clip == 'Idle':
        flick = math.sin(phase * math.tau * 5) * .2 * pulse(phase, .6, .86)
    turn('tail', Y, -math.pi / 2)
    turn('tail', Z, 1.45 + flick)
    turn('tail', X, sit - .06)
    if clip == 'Graze':
        # Washing: one forepaw comes up and the head dips to it, licking, three times over.
        up = ease(phase / .12) - ease((phase - .86) / .12)
        lick = math.sin(phase * math.tau * 6) * up
        turn('leg_fl', X, -up * 1.05)
        turn('leg_fl', Z, up * .3)
        turn('neck', X, up * .55 + lick * .1)
        turn('head', X, up * .5 + lick * .16)
        turn('head', Z, up * .32)
        return
    # Idle: watching, with a slow look round, an ear turned to a sound and a flick of the tail.
    look = pulse(phase, .10, .46) * .5 - pulse(phase, .54, .90) * .42
    turn('neck', Z, look * .5)
    turn('head', Z, look * .7)
    for side, sign in (('l', -1), ('r', 1)):
        turn('ear_' + side, Y, sign * pulse(phase, .26 if sign > 0 else .7, .34 if sign > 0 else .78) * .5)


def gull_pose(turn, move, clip, phase):
    wave = math.sin(phase * math.tau)

    def wings(arm, hand):
        # Positive lifts a wing; the hand follows the arm.
        for side, sign in (('l', -1), ('r', 1)):
            turn('wing_' + side, Y, -sign * arm)
            turn('tip_' + side, Y, -sign * hand)

    if clip == 'Walk':
        # One beat: the arm leads, the hand lags, and the body rides up as the wings come down.
        wings(.1 + wave * .5, -.1 + math.sin(phase * math.tau - .9) * .55)
        turn('body', X, math.cos(phase * math.tau) * .07)
        move('root', Z * (-wave * .018))
        return
    if clip == 'Graze':
        # Watching the water on set wings: the head drops and turns, one side, then the other.
        wings(.16, -.3)
        down = ease(phase / .15) - ease((phase - .8) / .15)
        turn('head', X, down * .75)
        turn('head', Y, down * math.sin(phase * math.tau) * .5)
        turn('body', Y, down * math.sin(phase * math.tau) * .1)
        return
    # Gliding: arms raised and hands drooped into a shallow M, the hands and tail trimming.
    wings(.16, -.3 + math.sin(phase * math.tau * 2) * .04)
    turn('tail', Z, math.sin(phase * math.tau * 2 + 1) * .07)


def bone_for(part_name):
    """Parts are named for the bone that carries them: `leg_fl_upper` follows `leg_fl`."""
    for prefix in ('leg_fl', 'leg_fr', 'leg_bl', 'leg_br', 'leg_l', 'leg_r', 'ear_l', 'ear_r',
                   'wing_l', 'wing_r', 'tip_l', 'tip_r', 'head', 'neck', 'tail', 'body'):
        if part_name.startswith(prefix):
            return prefix
    raise ValueError('No bone for part ' + part_name)


def export_creature(name, bones, pose, scene, index, shaded, clips=CLIPS):
    bpy.ops.object.select_all(action='DESELECT')
    arm = bpy.data.armatures.new(name + '_skeleton')
    rig = bpy.data.objects.new(name + '_rig', arm)
    scene.collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig
    rig.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    for bone_name, head, tail, parent in bones:
        bone = arm.edit_bones.new(bone_name)
        bone.head, bone.tail = head, tail
        bone.roll = 0
        if parent:
            bone.parent = arm.edit_bones[parent]
    bpy.ops.object.mode_set(mode='OBJECT')
    bpy.context.view_layer.update()
    for obj in parts:
        group = obj.vertex_groups.new(name=bone_for(obj.name.split('.')[0]))
        group.add(list(range(len(obj.data.vertices))), 1, 'REPLACE')
        for poly in obj.data.polygons:
            poly.use_smooth = False
    bpy.ops.object.select_all(action='DESELECT')
    for obj in parts:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    skin = bpy.context.object
    skin.name = name + '_skin'
    # A long-lived workshop session must not leak numbered datablock names into the export.
    stale = bpy.data.meshes.get(name + '_mesh')
    if stale is not None and stale is not skin.data and stale.users == 0:
        bpy.data.meshes.remove(stale)
    skin.data.name = name + '_mesh'
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    skin.parent = rig
    kit_common.palette_colors(skin)
    shaded.append(bake_vertex_shading(skin, name, reach=.22, strength=.3, grounded=False, jitter=.02))
    modifier = skin.modifiers.new('Creature skeleton', 'ARMATURE')
    modifier.object = rig
    rest = {bone.name: bone.bone.matrix_local.to_3x3().inverted() for bone in rig.pose.bones}
    for bone in rig.pose.bones:
        bone.rotation_mode = 'QUATERNION'

    def turn(bone, axis, angle):
        # Axes are the animal's own: X to its right side, Y toward the tail, Z up.
        local = (rest[bone] @ axis).normalized()
        target = rig.pose.bones[bone]
        target.rotation_quaternion = Quaternion(local, angle) @ target.rotation_quaternion

    def move(bone, offset):
        rig.pose.bones[bone].location += rest[bone] @ offset

    def reset():
        for bone in rig.pose.bones:
            bone.rotation_quaternion = Quaternion()
            bone.location = (0, 0, 0)
            bone.scale = (1, 1, 1)

    scene.render.fps = 30
    rig.animation_data_create()
    for clip, duration in clips.items():
        rig.animation_data.action = None
        for track in rig.animation_data.nla_tracks:
            track.mute = True
        action = None
        # A key on every other frame; the export samples the same frames.
        for step in range(duration // 2 + 1):
            rig.animation_data.action = None
            reset()
            pose(turn, move, clip, (step * 2 / duration) % 1.0)
            rig.animation_data.action = action
            for bone in rig.pose.bones:
                bone.keyframe_insert('rotation_quaternion', frame=1 + step * 2, group=bone.name)
                bone.keyframe_insert('location', frame=1 + step * 2, group=bone.name)
            action = rig.animation_data.action
        action.name = name + '_' + clip
        slot = getattr(rig.animation_data, 'action_slot', None)
        track = rig.animation_data.nla_tracks.new()
        track.name = clip
        strip = track.strips.new(clip, 1, action)
        if slot is not None:
            strip.action_slot = slot
        rig.animation_data.action = None
    reset()
    for track in rig.animation_data.nla_tracks:
        track.mute = False
    scene.frame_set(1)
    bpy.ops.object.select_all(action='DESELECT')
    for obj in (rig, skin):
        obj.select_set(True)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.export_scene.gltf(
        filepath=str(OUT / (name + '.glb')), export_format='GLB', use_selection=True,
        use_active_scene=True, export_cameras=False, export_lights=False, export_yup=True,
        export_animations=True, export_animation_mode='NLA_TRACKS', export_force_sampling=True,
        export_frame_step=2,
    )
    rig.location = (index * 2.5, 0, 0)
    parts.clear()
    return rig


CREATURES = (
    ('goat', goat, lambda t, m, c, p: quadruped_pose(t, m, c, p, graze=(1.9, -1.1), stride=.42)),
    ('sheep', sheep, lambda t, m, c, p: quadruped_pose(t, m, c, p, graze=(1.85, -1.05), stride=.36)),
    ('donkey', donkey, lambda t, m, c, p: quadruped_pose(t, m, c, p, graze=(1.75, -.88), stride=.34)),
    ('hen', hen, hen_pose),
    ('duck', duck, duck_pose),
    ('dog', dog, dog_pose),
    ('gull', gull, gull_pose, FLIGHT_CLIPS),
    ('cat', cat, cat_pose),
)


def build(names=None):
    """Build every creature into one workshop scene; `names` limits the exported GLBs."""
    for folder in (OUT, REPORT):
        folder.mkdir(parents=True, exist_ok=True)
    prior = bpy.context.window.scene
    original = sorted(o.name for o in prior.objects)
    built, shaded = [], []
    try:
        scene = kit_common.begin('The Way - animals workshop')
        for key, (name, color) in ANIMAL_PALETTE.items():
            kit_common.M[key] = kit_common.mat(name, color)
        for index, (name, shape, pose, *clips) in enumerate(CREATURES):
            if names and name not in names:
                continue
            export_creature(name, shape(), pose, scene, index, shaded, *clips)
            built.append(name)
        bpy.data.libraries.write(str(ROOT / 'assets/source/animals-kit.blend'), {scene},
                                 fake_user=True, compress=True)
        report = {
            'blender': bpy.app.version_string,
            'exports': [{'id': n, 'bytes': (OUT / (n + '.glb')).stat().st_size,
                         'sha256': hashlib.sha256((OUT / (n + '.glb')).read_bytes()).hexdigest()}
                        for n in built],
            'shading': shaded,
        }
        (REPORT / 'animals.json').write_text(json.dumps(report, indent=2) + '\n')
    finally:
        bpy.context.window.scene = prior
        assert sorted(o.name for o in prior.objects) == original
    return built


if __name__ == '__main__':
    print(json.dumps(build()))
