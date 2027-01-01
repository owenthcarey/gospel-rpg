"""RFC-011 characters: individual people on the shared base rig.

Run through Blender MCP (with GOSPEL_RPG_ROOT set) or `npm run assets:build`. The
recipe builds each actor from a declarative spec: build, face, hair, beard, head
cover and garments. Arm, hand, seat and foot positions are identical for everyone,
because contact tests measure the imported poses of rowing, seated, carrying and
procession work. Individuality comes from girth, shoulders, heads, hair, colour
and clothing silhouettes instead. Portraits are rendered from the exported files.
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
PORTRAITS = Path(os.environ.get('GOSPEL_PORTRAIT_OUTPUT', ROOT / 'public/assets/portraits'))
REPORT = ROOT / 'artifacts/rfc011'
for folder in (OUT, PORTRAITS, REPORT):
    folder.mkdir(parents=True, exist_ok=True)
sys.path.insert(0, str(ROOT / 'tools/blender'))
import kit_common
import rigging
import shading
import villager_stance
for module in (kit_common, shading, rigging, villager_stance):
    importlib.reload(module)
from kit_common import box, ico, beam, cone, lathe, smooth, drape, parts, M, finish, STATE


def faceted(obj):
    """Keep the broad polygon planes readable at the game's elevated camera."""
    return smooth(obj, False)


def skull(hx, hy, hz, skin):
    """A compact angular head with a flat face and a distinct jaw, rather than a sphere."""
    rings = [(-.19, .065, .07), (-.14, .115, .105), (-.06, .155, .145),
             (.09, .16, .145), (.16, .12, .11), (.195, .065, .06)]
    verts, faces = [], []
    for z, rx, ry in rings:
        for side in range(8):
            angle = (side + .5) * math.tau / 8
            verts.append((math.cos(angle) * rx * hx, math.sin(angle) * ry * hy - .012,
                          1.63 + z * hz))
    for ring in range(len(rings) - 1):
        for side in range(8):
            a, b = ring * 8 + side, ring * 8 + (side + 1) % 8
            faces.append((a, b, b + 8, a + 8))
    faces.extend([tuple(reversed(range(8))), tuple(range(40, 48))])
    mesh = bpy.data.meshes.new('head')
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    obj = bpy.data.objects.new('head', mesh)
    STATE['scene'].collection.objects.link(obj)
    return finish(obj, 'head', skin)


def temple(hx, hy, x):
    """Where the slanted plane beside the face's flat front lies at `x`, and which way it turns."""
    rx, ry = .158 * hx, .145 * hy
    x *= hx
    near, far = (.3827 * rx, -.9239 * ry), (.9239 * rx, -.3827 * ry)
    slope = (far[1] - near[1]) / (far[0] - near[0])
    return x, near[1] + (x - near[0]) * slope - .012, math.atan(slope)


# name: garment, mantle, skin, hair colour, hair style, beard, build, cover, extras
SPECS = [
    ('traveler', dict(robe='teal', mantle='cloth', skin='skin', hair='hair', style='short',
                      beard=None, girth=1.0, shoulders=1.0, head=(1, 1, 1), extras=['satchel'])),
    ('simon', dict(robe='rope', mantle='teal', skin='skin_deep', hair='hair_black', style='curly',
                   beard='full', girth=1.08, shoulders=1.1, head=(1.04, 1, .98), extras=['sash'])),
    ('miriam', dict(robe='red', mantle='cloth', skin='skin', hair='hair', style='bound',
                    beard=None, girth=.96, shoulders=.92, head=(.97, .97, 1), cover='mantle')),
    ('jesus', dict(robe='cloth', mantle='rope', skin='skin', hair='hair', style='long',
                   beard='trim', girth=1.0, shoulders=1.0, head=(1, 1, 1))),
    ('villager', dict(robe='umber', mantle='rope', skin='skin_deep', hair='hair_grey', style='receding',
                      beard='grey', girth=1.1, shoulders=.98, head=(1.02, 1.02, .97), extras=['sash'])),
    ('james', dict(robe='teal', mantle='red', skin='skin', hair='hair_black', style='short',
                   beard='full', girth=1.04, shoulders=1.06, head=(1.02, 1, 1), extras=['sash'])),
    ('john', dict(robe='terra', mantle='cloth', skin='skin_light', hair='hair_auburn', style='curly',
                  beard=None, girth=.94, shoulders=.95, head=(.96, .98, 1.02))),
    ('hannah', dict(robe='cloth', mantle='red', skin='skin', hair='hair', style='bound',
                    beard=None, girth=1.06, shoulders=.94, head=(1.02, 1, .98), cover='mantle',
                    extras=['apron'], apron='rope')),
    ('amos', dict(robe='teal', mantle='rope', skin='skin_deep', hair='hair_grey', style='receding',
                  beard='grey', girth=1.02, shoulders=.96, head=(1, 1, .98), extras=['sash'])),
    ('ruth', dict(robe='red', mantle='teal', skin='skin_light', hair='hair_black', style='bound',
                  beard=None, girth=.95, shoulders=.93, head=(.96, .97, 1), cover='scarf')),
    ('bearer', dict(robe='rope', mantle='cloth', skin='skin_deep', hair='hair_black', style='short',
                    beard='short', girth=1.1, shoulders=1.12, head=(1.04, 1.02, .98))),
    ('healed_man', dict(robe='cloth', mantle='teal', skin='skin', hair='hair', style='short',
                        beard='short', girth=.92, shoulders=.96, head=(.98, .98, 1))),
    ('widow', dict(robe='slate_cloth', mantle='indigo', skin='skin', hair='hair_grey', style='bound',
                   beard=None, girth=.98, shoulders=.92, head=(.98, .97, 1), cover='mantle')),
    ('young_man', dict(robe='cloth', mantle='lightwood', skin='skin_light', hair='hair', style='curly',
                       beard=None, girth=.93, shoulders=.97, head=(.97, .98, 1.02))),
    ('leah', dict(robe='ochre_wrap', mantle='teal', skin='skin', hair='hair_auburn', style='bound',
                  beard=None, girth=1.0, shoulders=.93, head=(.98, .98, 1), cover='scarf',
                  extras=['apron'])),
]


def outline(g, sw):
    """The surface a person's clothes lie on, as (height, half breadth, half depth), foot to neck.

    The robe is near-circular, because reclining and seated supports rest on its back, and the
    tunic above it is flatter. The robe slopes in to meet it, so no flat lid shows at the chest.
    """
    return [(.225, .37 * g, .355 * g), (.55, .32 * g, .31 * g), (.868, .282 * g, .27 * g),
            (1.135, .25 * g, .25 * g), (1.205, .247 * g * sw, .166 * g), (1.3, .235 * sw, .155),
            (1.38, .15 * sw, .11), (1.41, .09, .07)]


def girdle(rings, z, off=0):
    """Half breadth and half depth of that surface at a height, stood `off` meters clear of it."""
    for (z0, x0, y0), (z1, x1, y1) in zip(rings, rings[1:]):
        if z <= z1:
            t = (z - z0) / (z1 - z0)
            return x0 + (x1 - x0) * t + off, y0 + (y1 - y0) * t + off
    return rings[-1][1] + off, rings[-1][2] + off


def front(rings, x, z, off=0):
    """Where the front of the clothes is at `x` and a height: the eight-sided cloth itself."""
    rx, ry = girdle(rings, z, off)
    corners = [(math.cos(k * math.pi / 4) * rx, math.sin(k * math.pi / 4) * ry) for k in range(4, 9)]
    for (x0, y0), (x1, y1) in zip(corners, corners[1:]):
        if x0 <= x <= x1:
            return y0 + (y1 - y0) * (x - x0) / (x1 - x0)
    return 0


def band(name, rings, points, radius, material, vertices, off):
    """A strap from point to point (x, height), lying on the front of the clothes all the way."""
    laid = [(x, front(rings, x, z, off), z) for x, z in points]
    for a, b in zip(laid, laid[1:]):
        beam(name, a, b, radius, material, vertices, 1)
    return laid[-1]


def person(spec, seed, source_roles=None):
    """One person in the shared rest pose. Part names select their rig bone."""
    rng = random.Random(seed)
    skin, hair, robe, mantle = spec['skin'], spec['hair'], spec['robe'], spec['mantle']
    g, sw = spec['girth'], spec['shoulders']
    hx, hy, hz = spec['head']
    # Feet: shaped sandals with a toe line, same footprint and floor contact as before.
    for side, x in [('left', -.13), ('right', .13)]:
        foot_parts = [
            ('sandals', box('sandals', (x, -.06, .03), (.19, .34, .05), 'wood', .02)),
            ('sandals_foot', box('sandals_foot', (x, -.075, .085), (.14, .26, .07), skin, .025)),
            ('sandals_strap', box('sandals_strap', (x, -.10, .1), (.15, .03, .03), 'wood', .006)),
            ('lower_leg', cone('lower_leg', (x, 0, .28), .07, .062, .36, skin, 6)),
        ]
        if source_roles is not None:
            source_roles.extend((name, side, obj) for name, obj in foot_parts)
    # Robe: a folded surface of revolution, flaring at the hem.
    folds = lambda a, r: (.018 * math.sin(a * 4 + seed) if r == 0 else .006 * math.sin(a * 4 + seed))
    cloth = outline(g, sw)
    lathe('robe', cloth[:4] + [(1.205, .23 * g * min(1, sw), .15 * g)], robe, 8, False, False,
          wobble=folds)
    lathe('robe_hem', [(.215, .376 * g, .361 * g), (.255, .374 * g, .359 * g)], mantle, 8, False)
    # Broad shoulder planes over the robe: what of the tunic is inside it is never seen, nor made.
    lathe('tunic', [(1.15, .255 * g * sw, .17 * g), (1.3, .235 * sw, .155),
                    (1.38, .15 * sw, .11), (1.41, .09, .07)], robe, 8, False, True, False)
    # The belt goes right round the robe, and what is tied or slung lies on the cloth. Laid out
    # for a flatter body, they ran inside it: the sash went in at the chest and its end came out
    # below like a blade.
    lathe('belt', [(z, *girdle(cloth, z, off)) for z, off in
                   ((.872, -.004), (.884, .013), (.938, .013), (.95, -.004))],
          'wood', 8, False, False, False)
    # Close behind, where the back lies on a cushion or the boards of a boat.
    for v in parts[-1].data.vertices:
        v.co.y = min(v.co.y, girdle(cloth, max(.9, v.co.z), .004)[1])
    parts[-1].data.update()
    box('belt_knot', (.10, front(cloth, .10, .91, .02), .91), (.06, .04, .06), mantle, .01)
    beam('belt_tail', (.10, front(cloth, .10, .89, .028), .89),
         (.125, front(cloth, .125, .76, .014), .76), .011, mantle, 4, 1)
    for x in [-.31, .31]:
        side = 1 if x > 0 else -1
        ico('sleeve_shoulder', (x * .8, 0, 1.3), (.09 * sw, .085, .08), robe, 1)
        beam('sleeve', (x * .77, 0, 1.3), (x, 0, .95), .09, robe, 6, 1.22)
        beam('forearm', (x, 0, .98), (x, -.045, .76), .052, skin, 6, .9)
        # Mitten hand and thumb at the forearm tip; rigid to the forearm joint.
        ico('hand', (x, -.052, .715), (.048, .04, .068), skin, 1)
        box('hand_thumb', (x - side * .035, -.07, .74), (.025, .03, .05), skin, .008)
    cone('neck', (0, 0, 1.43), .07, .08, .16, skin, 6)
    skull(hx, hy, hz, skin)
    nose = box('nose', (0, -.16 * hy, 1.615), (.035, .05, .07), skin)
    nose.rotation_euler.x = -.18
    for x in [-.075, .075]:
        # Eyes and brows lie on the slant of the face, just past its flat front. Set square to
        # the front there, they stood out beside it like pegs.
        for part, height, size, tint in (
                ('head_eye', 1.665, (.032, .01, .012), 'eye'),
                ('head_brow', 1.695, (.05, .01, .01), 'brow' if hair != 'hair_grey' else 'hair_grey')):
            across, back, turn = temple(hx, hy, .08)
            mark = box(part, (math.copysign(across, x), back, height), size, tint)
            mark.rotation_euler.z = math.copysign(turn, x)
            if part == 'head_brow':
                # All but level: a brow that comes down toward the nose reads as a scowl.
                mark.rotation_euler.y = -.05 if x < 0 else .05
        ico('head_ear', (math.copysign(.151 * hx, x), .008, 1.62), (.024, .025, .046), skin, 1)
    if not spec['beard']:
        box('head_lip', (0, -.129 * hy, 1.54), (.039, .01, .009), 'lip')
    style = spec['style']
    # Hair styles give silhouettes that read from the play camera. Every cap sits
    # clear of the skull so no scalp shows through at the crown.
    cap = (0, .028, 1.755)
    cap_size = (.17 * hx, .16 * hy, .125)
    if style in ('short', 'bound'):
        ico('hair', cap, cap_size, hair, 1)
    elif style == 'curly':
        ico('hair', cap, cap_size, hair, 1)
        # A few irregular locks read as hair at game scale without a bubbly outline.
        for i in range(5):
            a = (i + .15) * math.tau / 5
            ico('hair_lock', (math.cos(a) * .115 * hx, math.sin(a) * .11 * hy + .025,
                              1.77 + (i % 2) * .025), (.07, .065, .08), hair, 1)
    elif style == 'long':
        # The reclining storm composition rests this exact back-of-head extent on the cushion.
        faceted(ico('hair', (0, .025, 1.74), (.198, .175, .16), hair, 1))
        box('hair_back', (0, .135, 1.58), (.30, .08, .31), hair, .035)
        for x in [-.15, .15]:
            box('hair_side', (x * hx, .05, 1.56), (.06, .13, .26), hair, .02)
    elif style == 'receding':
        faceted(ico('hair', (0, .075, 1.715), (.19 * hx, .15 * hy, .135), hair, 2))
        for x in [-.155, .155]:
            faceted(ico('hair_side', (x * hx, .05, 1.63), (.05, .1, .085), hair, 1))
        # The fringe runs round the back from ear to ear, as a receding hairline keeps it:
        # without it the head showed bare skin below the crown from behind.
        faceted(ico('hair_nape', (0, .11 * hy, 1.6), (.155 * hx, .06, .1), hair, 1))
    if style in ('short', 'curly'):
        # Cropped hair still covers the back of the skull down to the nape. With the cap alone,
        # the head from behind (as the play camera mostly sees the traveler) was a bare blank.
        faceted(ico('hair_nape', (0, .09 * hy, 1.635), (.16 * hx, .068, .12), hair, 1))
    # A scarf is tied over the crown, bun and temples, so only its fringe of hair shows.
    scarf = spec.get('cover') == 'scarf'
    # A bun under a mantle is hidden by it; drawn anyway it pushed out through the back.
    if style == 'bound' and not spec.get('cover'):
        faceted(ico('hair_bun', (0, .18, 1.68), (.075, .06, .065), hair, 1))
    for x in [-.14, .14]:
        if style not in ('receding',) and not scarf:
            # Under a mantle the hair only frames the face: reaching as far back as it does
            # bare, it showed through the veil's flat sides as two brown flecks.
            veiled = spec.get('cover') == 'mantle'
            faceted(ico('hair_temple', (x * hx, 0 if veiled else .035, 1.69),
                        (.06, .09 if veiled else .12, .12 if spec['beard'] else .09), hair, 1))
    beard = spec['beard']
    if beard:
        colour = 'hair_grey' if beard == 'grey' else hair
        size = {'full': (.16, .13, .16), 'trim': (.145, .12, .13), 'short': (.14, .11, .1), 'grey': (.155, .13, .16)}[beard]
        faceted(ico('beard', (0, -.075, 1.5), size, colour, 1))
        # On the lip: a short beard does not reach out as far as the others, and its moustache
        # hung in front of the face.
        box('beard_moustache', (0, (-.158 if beard == 'short' else -.176) * hy, 1.565), (.09, .025, .022),
            colour, .006)
    # Head coverings fall from the crown over the shoulders, open at the face.
    cover = spec.get('cover')
    if cover == 'mantle':
        faceted(ico('head_cover', (0, .045, 1.765), (.19 * hx, .18 * hy, .14), mantle, 1))
        # The veil starts inside the crown cap and falls out from beneath it: a top ring wider
        # than the cap at its height stood up past the crown as a flat rim, like a pail, and one
        # as wide as the round cap still showed two points between its flat facets.
        drape('head_cover_veil', [(1.79, .15 * hx, .14 * hy), (1.68, .222 * hx, .214 * hy),
                                  (1.52, .205, .19), (1.4, .27 * sw, .21), (1.14, .29 * g, .22 * g)],
              (-.75, math.pi + .75), mantle, 8, .02, False)
    elif cover == 'scarf':
        # Wrapped close over the whole crown and down behind the ears, the hair cap inside it;
        # the face is left open from the brow, where a fringe of hair shows beneath its edge.
        faceted(ico('head_scarf', (0, .035, 1.755), (.19 * hx, .185 * hy, .14), mantle, 1))
        # It lies on the brow facet for facet, up under the scarf. As a lump of its own it left
        # skin showing above it, and read as one long eyebrow.
        fringe = drape('hair_fringe', [(1.8, .12 * hx, .11 * hy), (1.742, .152 * hx, .138 * hy)],
                       (math.pi * 1.125, math.pi * 1.875), hair, 3, .006, False)
        fringe.location.y = -.012
        # Its tail starts inside the crown and falls from beneath it past the cheeks to the
        # nape. Begun wider than the crown, it stood up round the head like a pail's rim.
        drape('head_scarf_tail', [(1.74, .15 * hx, .16 * hy), (1.6, .195, .185), (1.44, .15, .14)],
              (-.1, math.pi + .1), mantle, 8, .018, False)
    # Mantle over the left shoulder, lying on the chest and back down to the hip. Behind, it
    # stops short of the middle, so that it reaches no further back than the robe does. Its ends
    # hang above a seat, not into it.
    # Under a veil it lies closer, or a sliver of it came out through the back.
    faceted(ico('shoulder_wrap', (-.17, -.03 if cover == 'mantle' else 0, 1.31),
                (.14 * sw, (.15 if cover == 'mantle' else .19) * g, .1), mantle, 1))
    for name, low, arc in (('draped_wrap', .872, (math.pi + .15, math.pi + 1.05)),
                           ('draped_wrap_back', .872, (math.pi * .64, math.pi - .1))):
        # The top is well inside the fold on the shoulder, or its corner showed as a fleck there.
        drape(name, [(1.335, .19 * sw, .13), (1.205, .27 * g * sw, .19 * g)] +
              [(z, *girdle(cloth, z, .012)) for z in (1.135, low)], arc, mantle, 3, .012, False)
    extras = spec.get('extras', [])
    if 'sash' in extras:
        band('sash', cloth, [(-.19 * sw, 1.3), (-.09 * sw, 1.205), (-.02 * g, 1.135), (.19 * g, .945)],
             .025, mantle, 4, .008)
    if 'mantle' in extras:
        box('mantle_back', (0, .17 * g, 1.08), (.46 * g, .05, .56), mantle, .03)
    if 'apron' in extras:
        # Cut at the skirt's own fold, so that it lies on a lap and does not stand off it.
        drape('apron', [(z, *girdle(cloth, z, .01)) for z in (.89, .55, .5)],
              (math.pi * 1.5 - .62, math.pi * 1.5 + .62), spec.get('apron', 'cloth'), 4, .012, False)
    if 'satchel' in extras:
        box('satchel', (.24, .16, .86), (.29, .19, .32), 'lightwood', .04)
        box('satchel_flap', (.24, .269, .92), (.29, .018, .15), 'wood', .015)
        # Down across the chest and round the hip to the bag.
        hip = band('satchel_strap', cloth, [(-.17 * sw, 1.32), (-.07 * sw, 1.205), (0, 1.135), (.2 * g, .95)],
                   .014, 'wood', 4, .008)
        beam('satchel_strap', hip, (.29 * g, .07, .93), .014, 'wood', 4, 1)
    return rng


def build(names=None, report=None):
    """Keep a complete source workshop; names scopes only the exported GLBs."""
    prior = bpy.context.window.scene
    original = sorted(o.name for o in prior.objects)
    scene = kit_common.begin('The Way - RFC-011 people workshop')
    built = []
    try:
        for index, (name, spec) in enumerate(SPECS):
            selected = not names or name in names
            source_roles = [] if name == 'villager' and selected and report is not None else None
            person(spec, index * 7 + 3, source_roles)
            membership = None
            if source_roles is not None:
                from villager_stance import capture_membership
                bpy.context.view_layer.update()
                membership = capture_membership(parts, source_roles, index * 7 + 3)
            rigging.export_character(name, parts, scene, str(OUT), index,
                                     export_file=selected, source_report=membership)
            if membership is not None:
                report['villager'] = membership
            if selected:
                built.append(name)
        bpy.data.libraries.write(str(ROOT / 'assets/source/people-kit.blend'), {scene},
                                 fake_user=True, compress=True)
    finally:
        bpy.context.window.scene = prior
        assert sorted(o.name for o in prior.objects) == original
    return built


# Chatheads render small and display at twice their size, pixel for pixel, with the
# classic outline, as conversation heads did in browser RPGs of the era.
PORTRAIT_SIZE = (96, 112)


def own_dress(mesh, parts):
    """Recolour a mesh's cloth by hue, keeping each vertex's share of light, as the game does."""
    for attribute in mesh.color_attributes:
        for element in attribute.data:
            r, g, b, a = element.color
            if max(r, g, b) < .1:
                continue
            green, blue = g / r, b / r
            for part in parts.values():
                if part['green'][0] <= green < part['green'][1] and part['blue'][0] < blue < part['blue'][1]:
                    light = (r + g + b) / sum(part['from'])
                    element.color = (*(min(1, c * light) for c in part['to']), a)
                    break


def portraits(names=None):
    """Render head-and-shoulders chatheads from the exported GLBs, not source meshes."""
    from item_icons import classic_edge
    prior = bpy.context.window.scene
    review = bpy.data.scenes.new('The Way - RFC-011 portrait review')
    bpy.context.window.scene = review
    try:
        review.render.engine = 'BLENDER_EEVEE'
        review.world = bpy.data.worlds.new('Portrait backdrop')
        review.world.use_nodes = True
        bg = next(n for n in review.world.node_tree.nodes if n.type == 'BACKGROUND')
        bg.inputs['Color'].default_value = (.56, .6, .58, 1)
        bg.inputs['Strength'].default_value = .7
        review.render.resolution_x, review.render.resolution_y = PORTRAIT_SIZE
        review.render.resolution_percentage = 100
        review.render.film_transparent = True
        review.render.image_settings.file_format = 'WEBP'
        review.render.image_settings.color_mode = 'RGBA'
        # Lossless: at 82 the picture came back with pink and green smudged over flat skin and
        # cloth, and soft eyes, and the outline step then kept them all exactly.
        review.render.image_settings.quality = 100
        review.view_settings.view_transform = 'Standard'
        camera_data = bpy.data.cameras.new('Portrait camera')
        camera = bpy.data.objects.new('Portrait camera', camera_data)
        review.collection.objects.link(camera)
        camera.location = (.62, -3.6, 1.72)
        camera.rotation_euler = (Vector((0, 0, 1.52)) - camera.location).to_track_quat('-Z', 'Y').to_euler()
        camera_data.type = 'ORTHO'
        camera_data.ortho_scale = 1.02
        review.camera = camera
        for label, pos, power, size, colour in [('Key', (-2.6, -3.4, 3.4), 150, 4, (1, .96, .9)),
                                                ('Fill', (2.8, -2.2, 1.6), 35, 4, (.9, .93, 1))]:
            light = bpy.data.lights.new(label, 'AREA')
            light.energy, light.shape, light.size, light.color = power, 'DISK', size, colour
            obj = bpy.data.objects.new(label, light)
            review.collection.objects.link(obj)
            obj.location = pos
            obj.rotation_euler = (Vector((0, 0, 1.5)) - obj.location).to_track_quat('-Z', 'Y').to_euler()
        # People drawn on another's model are rendered in their own clothes, as the game
        # recolours them (`src/content/crowd-dress.ts`, whose test keeps this file in step).
        own = json.loads((ROOT / 'tools/blender/own_dresses.json').read_text())
        rendered = []
        sitters = [(name, name, None) for name, _ in SPECS]
        sitters += [(person, o['asset'], o['parts']) for person, o in own.items()]
        for name, model, parts in sitters:
            if names and name not in names and model not in names:
                continue
            before = set(review.objects)
            bpy.ops.import_scene.gltf(filepath=str(OUT / (model + '.glb')))
            imported = set(review.objects) - before
            if parts:
                for obj in imported:
                    if obj.type == 'MESH':
                        own_dress(obj.data, parts)
            rig = next(o for o in imported if o.type == 'ARMATURE')
            if rig.animation_data:
                rig.animation_data.action = None
                for track in rig.animation_data.nla_tracks:
                    track.mute = True
            for bone in rig.pose.bones:
                bone.rotation_mode = 'XYZ'
                bone.rotation_euler = (0, 0, 0)
                bone.location = (0, 0, 0)
                bone.scale = (1, 1, 1)
            review.frame_set(1)
            review.render.filepath = str(PORTRAITS / (name + '.webp'))
            bpy.ops.render.render(write_still=True, scene=review.name)
            classic_edge(PORTRAITS / (name + '.webp'))
            rendered.append(name)
            for obj in imported:
                obj.hide_render = True
        return rendered
    finally:
        bpy.context.window.scene = prior


def run(names=None):
    source_report = {}
    built = build(names, source_report)
    from pack_palette import pack_palette
    from prune_channels import prune_channels
    for name in built:
        pack_palette(OUT / (name + '.glb'))
        prune_channels(OUT / (name + '.glb'))
    stance = None
    if 'villager' in built:
        if os.environ.get('GOSPEL_DEFER_VILLAGER_STANCE') == '1':
            # Full builds apply the same recipe after their final catalog compaction.
            membership_path = Path(os.environ['GOSPEL_VILLAGER_MEMBER_OUTPUT'])
            with membership_path.open('x') as output:
                json.dump(source_report['villager'], output, allow_nan=False)
        else:
            from compact_glb import compact
            from villager_stance import finalize_villager
            compact(OUT / 'villager.glb')
            stance = finalize_villager(OUT / 'villager.glb', source_report['villager'])
    rendered = portraits(names)
    report = {
        'blender': bpy.app.version_string,
        'exports': [{'id': n, 'bytes': (OUT / (n + '.glb')).stat().st_size,
                     'sha256': hashlib.sha256((OUT / (n + '.glb')).read_bytes()).hexdigest()} for n in built],
        'portraits': rendered,
        'villagerStance': stance,
        'portraitBytes': sum(p.stat().st_size for p in PORTRAITS.glob('*.webp')),
    }
    (REPORT / 'people.json').write_text(json.dumps(report, indent=2) + '\n')
    return report


if __name__ == '__main__' or os.environ.get('GOSPEL_RUN_CHARACTERS'):
    print(json.dumps(run()))
