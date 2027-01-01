"""What the land and the lake yield, and how a household keeps it.

Fifty-eight static props. `wheat` is one short length of a sown row, which the game repeats along
its furrows as thin instances to make a field; `sheaf` is three bound sheaves leaned
together to dry, as a reaper leaves them; `vine` is one vine of a vineyard row, trained
along the row and held off the ground on forked props. `straw_heap`, `grain_heap` and
`threshing_sledge` furnish a threshing floor, `reed_bundle` is reeds cut at the shore and
bound to dry, `fig_tree` is a fig in leaf with its early fruit, `beehive` is a stack of
clay hives under thatch, `fish_rack` is the catch split and hung to dry, and `olive_mill` is
a basalt basin and crushing stone of the kind Capernaum is known for, `hand_mill` is the
household's pair of grinding stones, `loom` is an upright loom leaned on a wall, its warp
held taut by clay weights, `flour_sack` is a full sack of flour tied at the neck, `shrub`
is a low bush of the hillside, which the game scatters with the grass, `landing_mat` is a
mat of split reed to sit on, `olive` is an old olive tree and `cypress` a Mediterranean cypress,
`worktable` and `bench` are a household's furniture, planked on a frame, `stool` a round on three legs, `crate` is
a slatted crate, `palm` a date palm, `market` a market stall with the day's goods on it and
`courtyard_planter` a stone trough of herbs and
`door_awning` a striped cloth over a doorway, laid on two poles, and `shelf` the household's
shelves with its bowls and jars on them; `mending_cloth` is Ruth's mending folded on a tray,
`sewing_pouch` her pouch drawn shut under a blue cuff, `lashing_cord` a coil of spare cord, and
`basket_empty`, `basket_fish` and `bread_basket` close-woven baskets, empty, of fish and of bread, and `mooring` a post with its rope hitched and
coiled; `jug` and `amphora` are pots thrown on the wheel, `bread_bundle` loaves tied up in a
cloth for the road and `net_folded` a fishing net folded in three for the boat; `bread_board` is
Hannah's board, floured, with dough on it and the day's first loaves, and `split_olive` an old
olive split in two by age; `mat_rolled` is a reed mat rolled and tied, and `net_cast` and
`net_full` the net let down into the lake and hauled up full; `nets` is the drying rack by the
shore, with the mended net hung over its pole, and `net_workbench` the bench where a torn net
is mended; `reed_screen` is cut reeds twined into a screen against the wind, and `harbor_bollard` a pierced
mooring stone of the harbour with a boat's line through it, `supply_rack` a rack of rough
poles lashed together, its top split poles laid side by side, `channel_scoop` a bowl carved
from one piece of wood on a long handle, `oar` a round loom with a leather sleeve and a broad
ridged blade, `landing_pier` a low jetty of weathered boards nailed across bearers on four
rough piles, `procession_frame` the bier carried out of Nain, a pall of madder wool laced
between two long poles, `boat_cushion` the leather cushion in a boat's stern, `thread_clue` the low stone by
the lanes' water point with a blue thread caught on it, `wood_brace` a spare brace of
adzed oak with a tenon at one end and a cleat pegged on the other, `cart_handle` the
handcart's handle, two ash shafts with a worn grip and iron-bound ends, `mat_flat` the reed
mat lashed between two poles that is let down through the roof, and `resting_mat` the reed mat,
banded teal, carried out to a resting place on the road.
Run through Blender MCP or `npm run assets:build:crops`. Existing user scenes are preserved.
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
from mathutils import Matrix, Vector

ROOT = Path(os.environ.get('GOSPEL_RPG_ROOT') or Path(__file__).resolve().parents[2])
OUT = Path(os.environ.get('GOSPEL_MODEL_OUTPUT', ROOT / 'public/assets/models'))
REPORT = ROOT / 'artifacts/crops'
sys.path.insert(0, str(ROOT / 'tools/blender'))
import kit_common
import shading
for module in (shading, kit_common):
    importlib.reload(module)
from kit_common import STATE, beam, box, cone, finish, lathe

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
    # The threshing floor: trodden straw, clean grain, and wood gone grey in the sun.
    'chaff': ('threshed_straw', (.64, .50, .22)),
    'chaff_pale': ('threshed_straw_pale', (.76, .63, .32)),
    'grain': ('threshed_grain', (.74, .50, .16)),
    'grain_pale': ('threshed_grain_pale', (.84, .62, .24)),
    'tool': ('threshing_wood', (.42, .31, .19)),
    'tool_dark': ('threshing_wood_dark', (.27, .19, .11)),
    'rope': ('threshing_rope', (.63, .52, .33)),
    # Reeds cut at the shore and bound to dry: still green at the butt, paler where the sun
    # has had them, with the dark plumes left on.
    'reed_cut': ('cut_reed', (.44, .47, .19)),
    'reed_cut_pale': ('cut_reed_pale', (.62, .58, .29)),
    'reed_plume': ('cut_reed_plume', (.30, .20, .11)),
    # A fig: smooth pale bark, broad dark leaves, and the early fruit turning from green.
    'fig_bark': ('fig_bark', (.37, .33, .28)),
    'fig_leaf': ('fig_leaf', (.10, .25, .07)),
    'fig_leaf_pale': ('fig_leaf_pale', (.21, .37, .10)),
    'fig_fruit': ('fig_fruit', (.40, .20, .30)),
    # Hives of clay with paler lids, on a bench of mud brick.
    'hive_clay': ('hive_clay', (.46, .28, .15)),
    'hive_lid': ('hive_lid', (.80, .70, .50)),
    'hive_hole': ('hive_hole', (.07, .05, .03)),
    'hive_stone': ('hive_mud', (.52, .45, .33)),
    # Fish split and salted: silver where the skin shows, amber where the flesh has dried.
    'fish_skin': ('fish_skin', (.62, .66, .66)),
    'fish_flesh': ('fish_flesh', (.80, .58, .34)),
    'rack_pole': ('rack_pole', (.36, .27, .17)),
    # An olive mill of the black basalt Capernaum is built on, its beam of olive wood, and
    # the fruit it crushes: ripe and black, a few still green, and the dark mash they make.
    'basalt': ('mill_basalt', (.13, .13, .14)),
    'basalt_pale': ('mill_basalt_pale', (.21, .21, .22)),
    'mill_wood': ('mill_wood', (.34, .24, .13)),
    'olive_black': ('olive_black', (.07, .04, .07)),
    'olive_green': ('olive_green', (.33, .36, .10)),
    'olive_mash': ('olive_mash', (.17, .11, .08)),
    'wicker': ('mill_basket', (.55, .40, .20)),
    # A hand mill's cloth, the flour gathered on it and the grain waiting in a bowl.
    'quern_cloth': ('quern_cloth', (.62, .55, .42)),
    'flour': ('quern_flour', (.86, .82, .72)),
    # A sack of flour: coarse linen, a shade darker where it folds under, a woven band round it.
    'sack': ('flour_sack_linen', (.76, .70, .56)),
    'sack_shade': ('flour_sack_linen_shade', (.64, .58, .45)),
    'sack_band': ('flour_sack_band', (.46, .33, .19)),
    'bowl': ('quern_bowl', (.46, .25, .13)),
    # A loom of plain wood: the undyed wool of the warp, the cloth woven down from the beam
    # with its one band of dear blue, and the fired clay of the weights that hold it taut.
    'loom_wood': ('loom_wood', (.40, .28, .16)),
    'warp': ('loom_warp', (.78, .72, .58)),
    'cloth': ('loom_cloth', (.70, .63, .48)),
    'cloth_blue': ('loom_cloth_blue', (.10, .18, .42)),
    'loom_weight': ('loom_weight', (.52, .30, .17)),
    # A shrub of the hillside: deep green in its heart, its new leaves paler in the sun.
    'shrub_leaf': ('shrub_leaf', (.12, .26, .07)),
    'shrub_leaf_pale': ('shrub_leaf_pale', (.24, .40, .10)),
    # A mat of split reed in two shades, bound round in older reed, with a band dyed red.
    'mat_reed': ('mat_reed', (.56, .43, .21)),
    'mat_reed_pale': ('mat_reed_pale', (.70, .58, .33)),
    'mat_binding': ('mat_binding', (.42, .30, .15)),
    'mat_dye': ('mat_dye', (.42, .12, .07)),
    # An old olive: grey-brown bark, leaves dark green above and silver beneath, so a crown in
    # the wind shows both, and a deeper shade where the leaves crowd in under the others.
    'olive_bark': ('olive_bark', (.30, .23, .15)),
    'olive_crown': ('olive_canopy', (.22, .32, .12)),
    'olive_crown_silver': ('olive_silver_canopy', (.29, .39, .18)),
    'olive_crown_deep': ('olive_canopy_deep', (.15, .23, .09)),
    # A cypress: near-black green in its depths, a little lighter on the tufts the sun finds.
    'cypress_green': ('cypress_green', (.21, .35, .13)),
    'cypress_deep': ('cypress_deep', (.14, .26, .09)),
    # A date palm: its trunk the grey-brown of old leaf bases, its fronds a bright feathered green,
    # the oldest hung dead and straw-coloured below them, and its dates ripening orange.
    'palm_bark': ('palm_bark', (.47, .37, .23)),
    'palm_bark_dark': ('palm_bark_dark', (.30, .22, .13)),
    'palm_leaf': ('palm_leaf', (.25, .43, .11)),
    'palm_leaf_deep': ('palm_leaf_deep', (.14, .30, .07)),
    'palm_dead': ('palm_dead', (.58, .47, .26)),
    'palm_dates': ('palm_dates', (.66, .32, .09)),
    # A market stall: the first stall's linen and ochre stripes, its poles, and the day's goods.
    'stall_linen': ('stall_linen', (.86, .78, .57)),
    'stall_ochre': ('stall_ochre', (.57, .23, .12)),
    'stall_pole': ('stall_pole', (.30, .20, .11)),
    'pomegranate': ('pomegranate', (.58, .10, .08)),
    'loaf': ('loaf', (.75, .49, .21)),
    # A planter: a trough cut from limestone, dark soil, and three herbs in it.
    'trough': ('planter_trough', (.58, .50, .37)),
    'trough_shade': ('planter_trough_shade', (.49, .42, .31)),
    'trough_joint': ('planter_trough_joint', (.22, .20, .16)),
    'soil': ('planter_soil', (.20, .14, .08)),
    'sage': ('planter_sage', (.38, .44, .30)),
    'mint': ('planter_mint', (.20, .40, .10)),
    'hyssop': ('planter_hyssop', (.13, .27, .08)),
    # Household furniture: planks of medium timber in two shades, darker legs and rails.
    'plank': ('furniture_top', (.36, .24, .13)),
    'plank_light': ('furniture_plank_light', (.42, .29, .16)),
    'frame': ('furniture_frame', (.27, .17, .09)),
    # A slatted crate: sun-bleached slats, darker corner posts, and the shadow inside between them.
    'crate_slat': ('crate_slat', (.50, .36, .20)),
    'crate_post': ('crate_post', (.34, .23, .12)),
    'crate_dark': ('crate_inside', (.12, .08, .05)),
    'ware': ('shelf_ware', (.58, .32, .17)),
    'ware_pale': ('shelf_ware_pale', (.74, .56, .38)),
    'ware_dark': ('shelf_ware_dark', (.36, .20, .11)),
    # The pouch's blue, from the main kit: the edging is the evidence that ties cloth and pouch.
    'mend_blue': ('pouch_blue', (.08, .23, .48)),
    'mend_thread': ('mend_thread', (.90, .86, .74)),
    'wicker_light': ('basket_wicker_light', (.7, .54, .3)),
    'wicker_dark': ('basket_inside', (.26, .18, .09)),
    'wicker_rim': ('basket_rim', (.42, .29, .14)),
    'fish_back': ('fish_back', (.36, .41, .41)),
    'fish_heap': ('fish_heap', (.14, .16, .16)),
    'loaf_crust': ('loaf_crust', (.6, .36, .14)),
    'net_ground': ('net_wet', (.3, .25, .17)),
    'net_float': ('net_float', (.66, .4, .16)),
    'dough': ('dough', (.87, .78, .58)),
    'catch': ('net_catch', (.15, .19, .22)),
    'fish_belly': ('fish_belly', (.8, .82, .79)),
    'net_mended': ('net_mended', (.95, .9, .72)),
    # A jetty: boards gone grey-brown in sun and spray, each its own shade, on darker bearers,
    # its piles black where the lake laps them, and the nails that hold it.
    'jetty_board': ('jetty_board', (.50, .40, .27)),
    'jetty_board_light': ('jetty_board_light', (.60, .50, .35)),
    'jetty_board_dark': ('jetty_board_dark', (.40, .31, .20)),
    'jetty_beam': ('jetty_beam', (.31, .23, .14)),
    'jetty_wet': ('jetty_wet', (.19, .16, .12)),
    'jetty_nail': ('jetty_nail', (.15, .12, .09)),
    # A bier: poles of dark wood, a pall of madder wool under the dead with pale bands woven in
    # near its ends, and the cord that laces it to the poles.
    'bier_pole': ('bier_pole', (.33, .23, .13)),
    'bier_pole_worn': ('bier_pole_worn', (.42, .31, .19)),
    'bier_pall': ('bier_pall', (.36, .15, .11)),
    'bier_pall_fold': ('bier_pall_fold', (.28, .12, .09)),
    'bier_band': ('bier_band', (.80, .72, .55)),
    # The stern cushion: leather gone dark with spray, paler where it has been sat and slept on,
    # its seam piped in darker hide.
    'cushion_leather': ('cushion_leather', (.46, .29, .16)),
    'cushion_worn': ('cushion_worn', (.56, .38, .22)),
    'cushion_seam': ('cushion_seam', (.25, .15, .08)),
    # The low stone by the water point in the lanes: limestone, darker where it is bedded.
    'clue_stone': ('clue_stone', (.50, .45, .36)),
    'clue_stone_foot': ('clue_stone_foot', (.37, .33, .26)),
    # A brace of oak, adzed square: its faces a shade apart, its end grain darker.
    'brace_wood': ('brace_wood', (.52, .38, .22)),
    'brace_wood_shade': ('brace_wood_shade', (.45, .32, .18)),
    'brace_end': ('brace_end', (.34, .23, .13)),
    # The handcart's handle: ash shafts, the grip worn pale by hands, iron at the ends.
    'cart_ash': ('cart_ash', (.50, .37, .22)),
    'cart_ash_shade': ('cart_ash_shade', (.41, .29, .17)),
    'cart_worn': ('cart_worn', (.64, .52, .35)),
    'cart_iron': ('cart_iron', (.20, .19, .18)),
    # Its wheels are of older, darker wood, so they stand out from the road under them.
    'cart_wheel': ('cart_wheel', (.25, .165, .09)),
    'cart_spoke': ('cart_spoke', (.34, .23, .13)),
}
# One length of a row: this long and this wide, so rows a stride apart leave earth between.
ROW_LENGTH = .9
ROW_WIDTH = .3

# One vine fills this much of its row; its leaves stay this far either side of the row.
VINE_LENGTH = 1.2
VINE_WIDTH = .62

EXPORTS = ('wheat', 'sheaf', 'vine', 'straw_heap', 'grain_heap', 'threshing_sledge', 'reed_bundle',
           'fig_tree', 'beehive', 'fish_rack', 'olive_mill', 'hand_mill', 'loom', 'flour_sack',
           'shrub', 'landing_mat', 'olive', 'cypress', 'worktable', 'bench', 'stool',
           'crate', 'palm', 'market', 'courtyard_planter', 'door_awning', 'shelf', 'mending_cloth', 'sewing_pouch', 'lashing_cord',
           'basket_empty', 'basket_fish', 'bread_basket', 'mooring', 'jug', 'amphora', 'bread_bundle',
           'net_folded', 'bread_board', 'split_olive',
           'mat_rolled', 'net_cast', 'net_full', 'nets', 'net_workbench', 'reed_screen', 'harbor_bollard', 'supply_rack', 'channel_scoop', 'oar',
           'landing_pier', 'procession_frame', 'boat_cushion',
           'thread_clue', 'wood_brace', 'cart_handle', 'handcart', 'mat_flat',
           'resting_mat', 'low_shelf')
# The mat is as long and as wide as the first one, so the places laid for it still fit.
MAT_LENGTH = 1.45
MAT_WIDTH = 1.05
# The olive mill's beam reaches this far out from the middle of its basin, along +X.
MILL_BEAM = 1.42
# The loom's uprights stand this far either side of its middle, their feet this far in front
# and leaning back this much over their height, to rest against a wall behind (+Y).
LOOM_HALF = .6
LOOM_FOOT = -.3
LOOM_LEAN = .2
LOOM_HEIGHT = 1.9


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
    middles = []
    for i, (x, z, r) in enumerate(lumps):
        y = rng.uniform(-.05, .05)
        middles.append(y)
        leaf_mass('vine_leaves', (x, y, z), (r * 1.15, r * rng.uniform(1.05, 1.2), r * .62),
                  'vine_leaf' if i % 2 else 'vine_leaf_pale', rng)
    # Single leaves hanging off the bank all round, so the outline is leaves and not stones.
    for i in range(14):
        x = -.62 + i * 1.24 / 13 + rng.uniform(-.03, .03)
        side = 1 if i % 2 else -1
        z = rng.uniform(.66, .8)
        out = (rng.uniform(-.5, .5), side, rng.uniform(-.25, .2))
        # Its stalk starts inside the nearest lump: past the bank's end, or above where it falls
        # away, a leaf set by its place along the row hung in the air by itself.
        near = min(range(len(lumps)), key=lambda k: abs(x - lumps[k][0]))
        lx, lz, r = lumps[near]
        across, up = max(-.5, min(.5, (x - lx) / (r * 1.15))), max(-.5, min(.5, (z - lz) / (r * .62)))
        deep = r * .75 * math.sqrt(1 - across * across - up * up)
        stem = (lx + across * r * 1.15, side * min(rng.uniform(.12, .18), deep) + middles[near], lz + up * r * .62)
        vine_leaf('vine_leaf', stem, out, rng.uniform(.19, .25),
                  'vine_leaf_pale' if i % 3 == 0 else 'vine_leaf')
    # This year's shoots reaching up out of the top.
    for i in range(4):
        x = -.42 + i * .28 + rng.uniform(-.04, .04)
        foot = Vector((x, rng.uniform(-.05, .05), .82))
        tip = foot + Vector((rng.uniform(-.12, .12), rng.uniform(-.08, .08), rng.uniform(.14, .24)))
        ribbon('vine_shoot', [foot, foot.lerp(tip, .55) + Vector((.02, 0, 0)), tip], [.02, .014, .002],
               (0, 1, 0), 'vine_leaf_pale')
        vine_leaf('vine_shoot_leaf', foot.lerp(tip, .55) + Vector((.02, 0, 0)), (rng.uniform(-1, 1), rng.uniform(-1, 1), .3),
                  .13, 'vine_leaf_pale')
    # The fruit is set but small: tight green bunches hanging under the arms.
    for x, y in ((-.34, .11), (-.12, -.12), (.2, .12), (.4, -.1)):
        # Each from inside the leaves: with its top level with the arms it hung from nothing.
        top = Vector((x + rng.uniform(-.03, .03), y, .66))
        ear('vine_bunch', top, top - Vector((0, 0, rng.uniform(.18, .22))), .048, 'vine_fruit')


def mound(name, rings, material, segments, rng, rough=.12):
    """A heap: a lathe with every ring knocked a little out of round, flat-faced."""
    offsets = {}

    def wobble(angle, ring):
        key = (round(angle, 3), ring)
        if key not in offsets:
            offsets[key] = rng.uniform(-rough, rough)
        return offsets[key]

    return lathe(name, rings, material, segments, False, True, False, wobble)


def straw_heap():
    """Threshed straw forked into a heap, and the winnowing fork left standing in it."""
    rng = random.Random(7703)
    mound('heap_straw', [(0, .7, .62), (.16, .66, .58), (.4, .48, .43), (.6, .27, .24), (.7, .09, .08)],
          'chaff', 9, rng)
    # A paler cap where the last forkfuls were thrown on.
    cap = mound('heap_straw_cap', [(.4, .36, .32), (.58, .25, .22), (.7, .1, .09), (.73, .02, .02)],
                'chaff_pale', 7, rng, .08)
    cap.location = (.05, -.03, .02)
    # Loose stalks standing out of it all round, and a skirt of them trodden flat at its foot.
    for i in range(16):
        a = i * math.tau / 16 + rng.uniform(-.15, .15)
        h = rng.uniform(.08, .52)
        r = .7 - h * .78
        foot = Vector((math.cos(a) * r * .95, math.sin(a) * r * .86, h))
        out = Vector((math.cos(a), math.sin(a), rng.uniform(.2, .9))).normalized()
        tip = foot + out * rng.uniform(.16, .28)
        ribbon('heap_stalk', [foot, tip], [.018, .004], (math.sin(a), -math.cos(a), 0),
               'chaff_pale' if i % 2 else 'ear_pale')
    for i in range(9):
        a = i * math.tau / 9 + rng.uniform(-.2, .2)
        r = rng.uniform(.74, .92)
        at = Vector((math.cos(a) * r, math.sin(a) * r * .9, .012))
        along = Vector((math.cos(a + 1.3), math.sin(a + 1.3), 0)) * rng.uniform(.1, .17)
        ribbon('heap_litter', [at - along, at + along], [.03, .03], (along.y, -along.x, 0),
               'chaff_pale' if i % 3 else 'chaff')
    # The fork: a long ash shaft split into three tines, each bent up a little at the tip.
    foot, neck = Vector((.5, -.34, .2)), Vector((.14, -.08, 1.34))
    beam('fork_shaft', foot, neck, .022, 'tool', 5, .9)
    along = (neck - foot).normalized()
    across = along.cross(Vector((0, 0, 1))).normalized()
    for side in (-1, 0, 1):
        knee = neck + along * .2 + across * side * .1
        tip = knee + along * .2 + across * side * .03 + Vector((0, 0, .03))
        beam('fork_tine', neck, knee, .013, 'tool', 4, .85)
        beam('fork_tine', knee, tip, .011, 'tool', 4, .5)
    beam('fork_binding', neck - along * .03, neck + along * .03, .028, 'rope', 5, 1)


def grain_heap():
    """Winnowed grain in a clean heap, with the measure and a scoop beside it."""
    rng = random.Random(7817)
    mound('grain', [(0, .5, .47), (.07, .45, .42), (.2, .26, .24), (.29, .1, .09), (.32, .015, .015)],
          'grain', 10, rng, .06)
    cap = mound('grain_top', [(.2, .2, .18), (.29, .1, .09), (.325, .012, .012)], 'grain_pale', 8, rng, .05)
    cap.location = (.01, .01, .012)
    # The measure: a wooden tub, banded, filled level.
    at = Vector((.62, -.2, 0))
    tub = lathe('measure', [(0, .15, .15), (.02, .165, .165), (.24, .185, .185), (.24, .16, .16), (.21, .16, .16)],
                'tool', 8, False, False, True)
    band = lathe('measure_band', [(.15, .188, .188), (.19, .191, .191)], 'tool_dark', 8, False, False, False)
    fill = lathe('measure_grain', [(.21, .16, .16), (.235, .1, .1), (.245, .01, .01)], 'grain_pale', 8, False)
    for o in (tub, band, fill):
        o.location = at
    # A scoop dropped at the foot of the heap, half full.
    box('scoop_blade', (-.5, -.36, .03), (.2, .26, .03), 'tool').rotation_euler = (0, 0, .6)
    beam('scoop_handle', (-.56, -.44, .04), (-.75, -.7, .07), .018, 'tool', 4, .9)
    for i in range(7):
        a = rng.uniform(0, math.tau)
        r = rng.uniform(.52, .68)
        ear('spilt_grain', (math.cos(a) * r, math.sin(a) * r, .004),
            (math.cos(a) * (r + .07), math.sin(a) * (r + .07), .01), .035, 'grain_pale')


def threshing_sledge():
    """A threshing board: heavy planks turned up at the nose, dragged round the floor."""
    rng = random.Random(7919)
    planks = 4
    width = .2
    for i in range(planks):
        x = (i - (planks - 1) / 2) * (width + .012)
        tone = 'tool' if i % 2 else 'tool_dark'
        box('sledge_plank', (x, .1, .075), (width, 1.3, .05), tone)
        # The nose of each plank, cut and pegged on at a rise so it rides over the straw.
        nose = box('sledge_nose', (x, -.68, .13), (width, .34, .05), tone)
        nose.rotation_euler = (math.radians(-24), 0, 0)
    for y in (-.3, .5):
        box('sledge_batten', (0, y, .12), (planks * (width + .012) + .04, .1, .045), 'tool_dark')
    # Flints set in the underside show along the edges where the board has worn.
    for i in range(6):
        y = -.4 + i * .22 + rng.uniform(-.03, .03)
        for side in (-1, 1):
            ear('sledge_flint', (side * .43, y, .05), (side * .44, y + .02, .0), .028, 'band')
    # The draw rope: from a peg at each side of the nose to a loop thrown down ahead.
    loop = Vector((rng.uniform(-.05, .05), -1.5, .015))
    for side in (-1, 1):
        peg = Vector((side * .3, -.8, .2))
        slack = Vector((side * .2, -1.15, .02))
        beam('sledge_rope', peg, slack, .014, 'rope', 4, 1)
        beam('sledge_rope', slack, loop, .014, 'rope', 4, 1)
    beam('sledge_yoke_bar', loop + Vector((-.24, -.02, .02)), loop + Vector((.24, .02, .02)), .024, 'tool', 5, 1)


def cut_reeds(at, heading, length, material, rng, lift=0.0):
    """One bundle of cut reeds laid down: square butts, two bands, plumes at the far end."""
    r = .1
    # Laid down, the first radius is its height and the second its width: it sags a little.
    rings = [(0, r * .96, r * 1.04), (length * .24, r * .8, r * .84), (length * .28, r * .8, r * .84),
             (length * .62, r * .8, r * .84), (length * .66, r * .8, r * .84),
             (length, r * 1.02, r * 1.12)]
    made = [lathe('reed_stalks', rings, material, 6, False)]
    for k in (.24, .62):
        made.append(lathe('reed_band', [(length * k - .008, r * .85, r * .89),
                                        (length * (k + .04) + .008, r * .85, r * .89)],
                          'band', 6, False, False, False))
    # The plumes: dark, soft and ragged past the end of the stalks, fattest toward their tips
    # and hanging a little. Before the bundle is laid down, +X is the way that will be down.
    for i in range(7):
        a = i * math.tau / 7 + rng.uniform(-.3, .3)
        out = rng.uniform(.015, .08)
        stalk = Vector((math.cos(a) * out, math.sin(a) * out * .9, length - .04))
        reach = rng.uniform(.2, .34)
        tip = stalk + Vector((math.cos(a) * rng.uniform(.02, .07) + reach * rng.uniform(.18, .42),
                              math.sin(a) * rng.uniform(.03, .1), reach))
        # None hangs into the ground the bundle lies on.
        tip.x = min(tip.x, r * .8 + lift - .035)
        made.append(ear('reed_plume', tip, stalk, rng.uniform(.04, .055), 'reed_plume'))
    # A few stalks have slipped the bands and stand out past the butt, along its upper side.
    for i in range(2):
        a = rng.uniform(math.pi * .6, math.pi * 1.4)
        made.append(beam('reed_stray', (math.cos(a) * .05, math.sin(a) * .05, -rng.uniform(.03, .12)),
                         (math.cos(a) * .06, math.sin(a) * .06, .2), .012, material, 3, 1))
    # Lay it over on its side, plumes toward `heading`, resting on the ground or on `lift`.
    turn = (Matrix.Translation(Vector((at[0], at[1], r * .8 + lift)))
            @ Matrix.Rotation(heading, 4, 'Z') @ Matrix.Rotation(math.radians(90), 4, 'Y')
            @ Matrix.Translation(Vector((0, 0, -length / 2))))
    for o in made:
        # A beam carries its own turn: fold it into the mesh before laying the bundle down.
        o.data.transform(o.matrix_basis)
        o.matrix_basis = Matrix.Identity(4)
        o.data.transform(turn)
        o.data.update()


def reed_bundle():
    """Reeds cut for mats and screens: two bundles laid side by side and a third across them."""
    rng = random.Random(8101)
    cut_reeds((-.02, -.13, 0), .06, 1.5, 'reed_cut', rng)
    cut_reeds((.05, .13, 0), -.05, 1.42, 'reed_cut', rng)
    cut_reeds((0, 0, 0), .16, 1.46, 'reed_cut_pale', rng, lift=.15)


def fig_leaf(name, stem, out, size, material):
    """One fig leaf, big as a hand with the fingers spread: three lobes cut deep between."""
    stem, out = Vector(stem), Vector(out).normalized()
    side = out.cross(Vector((0, 0, 1)))
    side = (side if side.length > 1e-4 else Vector((1, 0, 0))).normalized()
    droop = Vector((0, 0, -size * .34))

    def at(along, across, sag):
        return stem + out * size * along + side * size * across + droop * sag

    verts = [stem, at(.22, .34, .15), at(.62, .56, .7), at(.5, .2, .3), at(1, 0, 1), at(.5, -.2, .3),
             at(.62, -.56, .7), at(.22, -.34, .15)]
    return mesh(name, verts, [(0, 1, 3), (1, 2, 3), (0, 3, 5), (3, 4, 5), (0, 5, 7), (5, 6, 7)], material)


def fig_tree():
    """A fig: a smooth trunk forking at the shoulder, and a crown broader than it is tall."""
    rng = random.Random(9203)
    knots = [Vector((0, 0, 0)), Vector((.05, -.03, .5)), Vector((-.03, .04, 1.0)), Vector((.02, 0, 1.42))]
    for a, b, r in zip(knots, knots[1:], (.2, .175, .155)):
        beam('fig_trunk', a, b + (b - a).normalized() * .03, r, 'fig_bark', 7, .9)
    kit_common.cone('fig_root_flare', (0, 0, .09), .31, .19, .18, 'fig_bark', 7)
    fork = knots[-1]
    # Four limbs that go out as they go up, as a fig's do, each holding up a bank of leaves:
    # high enough that whoever walks round the trunk passes under them.
    banks = []
    for i in range(4):
        angle = i * math.tau / 4 + .5 + rng.uniform(-.25, .25)
        reach = rng.uniform(.92, 1.12)
        out = Vector((math.cos(angle), math.sin(angle), 0))
        elbow = fork + out * reach * .5 + Vector((0, 0, .44))
        end = fork + out * reach + Vector((0, 0, .76 + rng.uniform(-.06, .1)))
        beam('fig_limb', fork - Vector((0, 0, .06)), elbow, .1, 'fig_bark', 6, .82)
        beam('fig_limb', elbow, end, .078, 'fig_bark', 5, .7)
        # The early figs sit up on the bare wood below the leaves.
        for k in range(3):
            foot = elbow.lerp(end, .3 + k * .26)
            side = Matrix.Rotation(rng.uniform(0, math.tau), 3, (end - elbow).normalized()) @ Vector((0, 0, 1))
            side.z = abs(side.z)
            ear('fig', foot + side * .25, foot, .08, 'fig_fruit')
        banks.append((end + out * .18 + Vector((0, 0, .3)), rng.uniform(.78, .9)))
    # The top closes over the fork, lower than an olive's and flatter.
    banks.append((fork + Vector((.06, -.04, 1.44)), .98))
    for i, (at, r) in enumerate(banks):
        leaf_mass('fig_leaves', at, (r, r * .95, r * .5), 'fig_leaf' if i % 2 else 'fig_leaf_pale', rng)
        # Whole leaves hung out round each bank's edge, so the outline is hands and not stones.
        for k in range(7):
            angle = k * math.tau / 7 + rng.uniform(-.25, .25)
            out = Vector((math.cos(angle), math.sin(angle), 0))
            # Only where the bank faces away from the tree: inside, they would be lost in leaves.
            if (at + out * r - fork).xy.length < (at - fork).xy.length + r * .1 and i < 4:
                continue
            # From well inside: a lump's flat sides fall short of its reach, and a stalk begun
            # near the edge of it touched nothing.
            stem = at + out * r * .64 + Vector((0, 0, rng.uniform(-.2, .12) * r))
            fig_leaf('fig_leaf', stem, out + Vector((0, 0, rng.uniform(-.15, .25))), rng.uniform(.58, .72),
                     'fig_leaf' if (i + k) % 3 else 'fig_leaf_pale')
    leaf_mass('fig_leaves', fork + Vector((-.1, .12, 1.06)), (.76, .72, .4), 'fig_leaf_pale', rng)


def beehive():
    """Five clay hives laid in a stack on a mud bench, lids to the front, under a thatch."""
    rng = random.Random(9401)
    box('hive_bench', (0, .02, .1), (1.3, .8, .2), 'hive_stone')
    radius = .17
    rows = [(.37, (-.38, 0, .38)), (.68, (-.19, .19))]
    for z, columns in rows:
        for x in columns:
            x += rng.uniform(-.012, .012)
            back, front = Vector((x, .36, z)), Vector((x, -.33, z + rng.uniform(-.01, .01)))
            # The pipe widens to its mouth, and the lid is set inside the rim: a pale disc of
            # clay daubed on, with the bees' door low in it. The game sends its bees to these
            # doors (`HIVE_DOORS` in src/scene/environment/bees.ts): move one and move the other.
            beam('hive', back, front, radius * .9, 'hive_clay', 8, 1.14)
            beam('hive_lid', front + Vector((0, .01, 0)), front - Vector((0, .03, 0)), radius * .8,
                 'hive_lid', 8, 1)
            hole = front + Vector((0, -.032, -radius * .4))
            w, h = Vector((.04, 0, 0)), Vector((0, 0, .022))
            mesh('hive_door', [hole - w - h, hole + w - h, hole + w + h, hole - w + h], [(0, 1, 2, 3)],
                 'hive_hole')
    # Mud and straw packed between the pipes holds the stack together.
    box('hive_daub', (0, .05, .47), (.96, .56, .16), 'hive_stone')
    # A stick at each corner of the bench holds the roof up, clear of the pipes.
    for x in (-.6, .6):
        for y in (-.32, .35):
            beam('hive_post', (x, y, .18), (x * .98, y, .86), .022, 'rack_pole', 5, .85)
    # A little roof of thatch against the sun, pitched from a ridge along the stack, its
    # eaves ragged, with a stone on each slope to hold it down.
    for side in (-1, 1):
        slope = box('hive_thatch', (side * .31, 0, .95), (.7, .9, .07), 'chaff' if side < 0 else 'chaff_pale')
        slope.rotation_euler = (0, side * .3, 0)
        for i in range(3):
            y = -.3 + i * .3 + rng.uniform(-.06, .06)
            eave = Vector((side * .62, y, .85))
            ribbon('hive_straw', [eave, eave + Vector((side * rng.uniform(.05, .1), 0, -rng.uniform(.04, .08)))],
                   [rng.uniform(.07, .11), rng.uniform(.04, .07)], (0, -side, 0),
                   'chaff_pale' if side < 0 else 'chaff')
        top = Vector((side * .3, -side * .16, 1.0))
        ear('hive_weight', top - Vector((0, 0, .05)), top + Vector((side * .02, 0, .07)), .085, 'hive_stone')


def split_fish(at, facing, length, material):
    """One fish hung by the tail: the forked fin above, a narrow wrist, and the body below
    it broadening to the shoulders and rounding off at the head."""
    at = Vector(at)
    wide = Vector((math.cos(facing), math.sin(facing), 0)) * length * .2
    thick = Vector((-math.sin(facing), math.cos(facing), 0)) * length * .055
    down = Vector((0, 0, -length))
    wrist = at + down * .2
    ring = [wrist, at + down * .5 + wide * .72, at + down * .8 + wide, at + down,
            at + down * .8 - wide, at + down * .5 - wide * .72]
    front, back = at + down * .68 + thick, at + down * .68 - thick
    verts = [*ring, front, back, at + wide * .8 + down * .02, at - wide * .8 + down * .02]
    faces = []
    for i in range(6):
        j = (i + 1) % 6
        faces += [(i, j, 6), (j, i, 7)]
    # The tail fin, forked, with the cord round the wrist below it.
    faces += [(0, 8, 9)]
    return mesh('fish', verts, faces, material)


def fish_rack():
    """A drying rack: two forked trestles, two poles across them, and the catch hung in rows."""
    rng = random.Random(9601)
    half = .95
    for side in (-1, 1):
        x = side * half
        # Each trestle is two poles crossed and lashed near the top, feet apart on the ground.
        beam('rack_leg', (x, -.4, 0), (x + side * .03, .11, 1.7), .036, 'rack_pole', 5, .7)
        beam('rack_leg', (x, .4, 0), (x + side * .03, -.11, 1.7), .036, 'rack_pole', 5, .7)
        box('rack_lashing', (x + side * .025, 0, 1.33), (.09, .12, .08), 'rope')
    # The upper pole lies in the crotch of the trestles; the lower is tied to their near legs.
    for z, y, count, size in ((1.47, 0, 6, .4), (.96, -.13, 5, .36)):
        beam('rack_rail', (-half - .16, y, z), (half + .16, y, z + rng.uniform(-.02, .02)), .026,
             'rack_pole', 5, .9)
        for i in range(count):
            x = -half + .2 + i * (2 * half - .4) / (count - 1) + rng.uniform(-.03, .03)
            split_fish((x, y, z - .015), rng.uniform(-.45, .45), size * rng.uniform(.9, 1.08),
                       'fish_flesh' if (i + count) % 3 == 0 else 'fish_skin')


def olive_mill():
    """A basalt olive mill: a round basin, a crushing stone on edge in it, and the beam that turns it."""
    rng = random.Random(9801)
    rough = lambda a, i: .025 * math.sin(a * 3 + i * 1.7) + .015 * math.sin(a * 7 + i)
    # The basin: a low drum of rough black stone round a trough, its floor a hand below the rim.
    lathe('mill_basin', [(0, .92, .92), (.34, .88, .88), (.43, .82, .82), (.41, .7, .7),
                         (.26, .66, .66), (.25, .2, .2)], 'basalt', 12, smooth=False, wobble=rough)
    # The pillar the stone turns about, rising out of the middle of the trough, and the
    # wooden collar the beam is pinned through.
    kit_common.cone('mill_post', (0, 0, .5), .17, .12, .5, 'basalt_pale', 8)
    box('mill_collar', (0, 0, .72), (.2, .2, .12), 'mill_wood')
    # The crushing stone stands on its edge in the trough, the beam through its middle.
    stone = lathe('mill_stone', [(-.14, .36, .36), (-.12, .42, .42), (.12, .42, .42), (.14, .36, .36)],
                  'basalt_pale', 12, smooth=False)
    stone.rotation_euler = (0, math.pi / 2, 0)
    stone.location = (.42, 0, .67)
    beam('mill_beam', (-.2, 0, .7), (MILL_BEAM, 0, .67), .055, 'mill_wood', 6, .8)
    # A yoke across the end of the beam, where the donkey is put to it.
    beam('mill_yoke', (MILL_BEAM - .06, -.3, .67), (MILL_BEAM - .06, .3, .67), .035, 'mill_wood', 5, .9)
    # Fruit heaped in the trough ahead of the stone, and the dark mash it leaves behind.
    for k in range(3):
        a = math.pi * (.3 + k * .22)
        at = Vector((math.cos(a) * .44, math.sin(a) * .44, .27))
        kit_common.ico('mill_fruit', at, (.15, .12, .06), 'olive_black')
        for j in range(2):
            o = at + Vector((rng.uniform(-.08, .08), rng.uniform(-.06, .06), .04))
            ear('mill_olive', o, o + Vector((rng.uniform(-.04, .04), rng.uniform(-.04, .04), .06)), .045,
                'olive_green' if (k + j) % 3 == 0 else 'olive_black')
    for k in range(2):
        a = -math.pi * (.35 + k * .3)
        kit_common.ico('mill_mash', (math.cos(a) * .44, math.sin(a) * .44, .26), (.17, .13, .03),
                       'olive_mash')
    # A basket of the day's olives waiting beside the basin.
    basket = Vector((-1.12, .52, 0))
    lathe('mill_basket', [(0, .19, .19), (.05, .24, .24), (.26, .28, .28), (.28, .29, .29),
                          (.28, .27, .27), (.2, .24, .24)],
          'wicker', 10, smooth=False, cap_top=False).location = basket
    kit_common.ico('mill_heap', basket + Vector((0, 0, .27)), (.285, .285, .09), 'olive_black')
    for k in range(4):
        a = k * math.tau / 4 + .4
        at = basket + Vector((math.cos(a) * .13, math.sin(a) * .13, .32))
        ear('mill_olive', at, at + Vector((.04, -.03, .05)), .045, 'olive_green' if k == 1 else 'olive_black')


def flour_sack():
    """A sack of flour, full and heavy: coarse linen bulging unevenly, slumped wide at its foot
    and over to one side, broad in the shoulder and gathered in sharply at the neck, tied with
    cord, the cloth above the tie flopping over in folds, a woven band round its belly and a
    little flour spilled round it. It replaces the base kit's sack (`neighborhood.py`), a round
    ball with a cone on it, within that one's reach and height."""
    rng = random.Random(9907)
    lathe('sack_flour', [(0, .4, .34), (.006, .38, .33)], 'flour', 9, smooth=False,
          wobble=lambda a, i: .12 * math.sin(a * 3 + .6) + .06 * math.sin(a * 5))
    # Broad and squat, rounded over the shoulder and gathered in quickly at the neck.
    rings = [(-.02, .26, .24), (.06, .31, .29), (.2, .315, .295), (.36, .3, .28), (.47, .26, .24),
             (.54, .17, .16), (.59, .075, .07)]
    body = lathe('sack_body', rings, 'sack', 10, smooth=False, cap_top=False)
    for v in body.data.vertices:
        # Bulging unevenly where the flour pushes the cloth, and sagging forward and to one side.
        z = v.co.z
        out = 1 + (rng.uniform(-.09, .09) if .03 < z < .56 else rng.uniform(-.03, .03))
        v.co.x *= out
        v.co.y *= out
        sag = math.sin(min(max(z, 0), .55) / .55 * math.pi)
        v.co.x += .045 * sag
        v.co.y -= .035 * sag
        if .03 < z < .56:
            v.co.z += rng.uniform(-.025, .025)
    body.data.update()
    for key in ('sack_shade', 'sack_band'):
        body.data.materials.append(kit_common.M[key])
    for index, poly in enumerate(body.data.polygons):
        ring = index // 10
        if ring == 0:
            poly.material_index = 1
        elif ring == 2:
            poly.material_index = 2
        elif rng.random() < .3:
            poly.material_index = 1
    # The cord round its neck, and the cloth above it flopping over to one side in folds.
    lathe('sack_tie', [(.56, .095, .09), (.62, .095, .09)], 'rope', 7, smooth=False)
    mouth = lathe('sack_mouth', [(.59, .07, .065), (.66, .11, .1), (.72, .14, .12), (.76, .07, .06)], 'sack', 7,
                  smooth=False, cap_bottom=False, wobble=lambda a, i: .3 * math.sin(a * 3 + 1) if i in (1, 2) else 0)
    for v in mouth.data.vertices:
        lean = max(v.co.z - .59, 0) / .17
        v.co.x += .07 * lean
        v.co.z -= .03 * lean * lean
    mouth.data.update()


def shrub_sprig(stem, out, size, material, rng):
    """Three narrow pointed leaves fanned from one stalk, as a shrub's twig ends in."""
    stem, out = Vector(stem), Vector(out).normalized()
    side = out.cross(Vector((0, 0, 1)))
    side = (side if side.length > 1e-4 else Vector((1, 0, 0))).normalized()
    for spread in (-.55, 0, .55):
        way = (out + side * spread + Vector((0, 0, rng.uniform(-.1, .2)))).normalized()
        across = way.cross(Vector((0, 0, 1)))
        across = (across if across.length > 1e-4 else side).normalized() * size * .3
        length = size * (1 if spread == 0 else .8)
        # One face a leaf: from the stalk out to a broad shoulder, then to the drooping tip.
        mid = stem + way * length * .45 + Vector((0, 0, length * .08)) + across * (1 if spread >= 0 else -1)
        tip = stem + way * length - Vector((0, 0, length * .12))
        mesh('shrub_leaf', [stem, mid, tip], [(0, 1, 2)], material)


def shrub():
    """A low bush: lumps of leaf, sprigs of leaves standing out round them and up through the top."""
    rng = random.Random(7711)
    # The heart of the bush, then three lumps round it, lower, so it sits wider than it stands.
    lumps = [(Vector((.02, -.01, .28)), (.23, .21, .18), 'shrub_leaf_pale')]
    for i in range(3):
        angle = i * math.tau / 3 + .4 + rng.uniform(-.2, .2)
        reach = rng.uniform(.17, .21)
        at = Vector((math.cos(angle) * reach, math.sin(angle) * reach, rng.uniform(.08, .1)))
        lumps.append((at, (.19, .17, .15), 'shrub_leaf' if i % 2 == 0 else 'shrub_leaf_pale'))
    for at, size, material in lumps:
        # Upright, turned only about the vertical, so its five underside faces meet in one
        # point that can be pressed flat and left out: nobody sees under a bush.
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=1, location=at)
        lump = bpy.context.object
        lump.scale = size
        lump.rotation_euler = (0, 0, rng.uniform(0, math.tau))
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
        finish(lump, 'shrub_leaves', material)
        bm = bmesh.new()
        bm.from_mesh(lump.data)
        pole = min(bm.verts, key=lambda v: v.co.z)
        bmesh.ops.delete(bm, geom=list(pole.link_faces), context='FACES')
        # Its crown pressed down, so it is a dome of leaves and not a cut stone's point.
        max(bm.verts, key=lambda v: v.co.z).co.z *= .62
        # Knocked out of true, so its faces are uneven leafage.
        for v in bm.verts:
            v.co += Vector((rng.uniform(-.04, .04), rng.uniform(-.04, .04), rng.uniform(-.03, .03)))
        bm.to_mesh(lump.data)
        bm.free()
        lump.data.update()
    # Sprigs rooted inside the lumps, standing out round the edge and up through the top.
    for k in range(9):
        angle = k * math.tau / 9 + rng.uniform(-.2, .2)
        out = Vector((math.cos(angle), math.sin(angle), 0))
        if k % 3 == 2:
            stem, way = out * .08 + Vector((0, 0, .38)), out * .5 + Vector((0, 0, 1))
        else:
            stem, way = out * .26 + Vector((0, 0, rng.uniform(.1, .24))), out + Vector((0, 0, rng.uniform(.2, .6)))
        shrub_sprig(stem, way, rng.uniform(.16, .2), 'shrub_leaf_pale' if k % 2 else 'shrub_leaf', rng)


def landing_mat():
    """A mat of split reed to sit on: strips in two shades, a dyed band at each end, a bound edge, the ends left."""
    reed_mat(MAT_LENGTH / 2, MAT_WIDTH / 2, 9, (-.42, .42), 'mat_dye', random.Random(6121))


def resting_mat():
    """The mat the traveller carries out to a resting place on the road: split reed as the
    landing's mats are, its bands dyed the teal of the resting place's screen."""
    reed_mat(.75, .675, 11, (-.5, .5), 'teal', random.Random(6427))


def reed_mat(half_x, half_y, rows, bands, dye, rng, top=.03):
    """A mat of split reed: strips its length in two shades, a band dyed across near each end,
    a bound edge, and the reed ends left long past the binding."""
    edge = .035
    inner_x, inner_y = half_x - edge, half_y - edge
    # Strips of split reed laid the length of the mat, each its own shade, creased along its
    # middle so the light tells them apart, and two bands of dyed reed woven across.
    band_half = .022
    cuts = [(-inner_x, bands[0] - band_half), (bands[0] + band_half, bands[1] - band_half),
            (bands[1] + band_half, inner_x)]
    strips = {'mat_reed': [], 'mat_reed_pale': []}
    for r in range(rows):
        y0 = -inner_y + 2 * inner_y * r / rows
        y1 = -inner_y + 2 * inner_y * (r + 1) / rows
        ridge = (y0 + y1) / 2
        crest = top + rng.uniform(.003, .006)
        material = 'mat_reed_pale' if rng.random() < .6 else 'mat_reed'
        for x0, x1 in cuts:
            strips[material] += [[(x0, y0, top), (x1, y0, top), (x1, ridge, crest), (x0, ridge, crest)],
                                 [(x0, ridge, crest), (x1, ridge, crest), (x1, y1, top), (x0, y1, top)]]
    for material, quads in strips.items():
        verts = [v for q in quads for v in q]
        mesh('mat_weave', verts, [tuple(range(i * 4, i * 4 + 4)) for i in range(len(quads))], material)
    verts = []
    for at in bands:
        verts += [(at - band_half, -inner_y, top + .004), (at + band_half, -inner_y, top + .004),
                  (at + band_half, inner_y, top + .004), (at - band_half, inner_y, top + .004)]
    mesh('mat_band', verts, [(0, 1, 2, 3), (4, 5, 6, 7)], dye)
    # The binding: a dark band round the edge, its outer side down to the ground.
    band_top = top + .006
    outer = [(-half_x, -half_y), (half_x, -half_y), (half_x, half_y), (-half_x, half_y)]
    inner = [(-inner_x, -inner_y), (inner_x, -inner_y), (inner_x, inner_y), (-inner_x, inner_y)]
    verts, faces = [], []
    for i in range(4):
        j = (i + 1) % 4
        base = len(verts)
        verts += [(*outer[i], band_top), (*outer[j], band_top), (*inner[j], band_top), (*inner[i], band_top)]
        faces.append((base, base + 1, base + 2, base + 3))
        base = len(verts)
        verts += [(*outer[i], 0), (*outer[j], 0), (*outer[j], band_top), (*outer[i], band_top)]
        faces.append((base, base + 1, base + 2, base + 3))
    mesh('mat_binding', verts, faces, 'mat_binding')
    # The reed ends left long past the binding at either end, uneven as they were cut.
    for side in (-1, 1):
        verts, faces = [], []
        for k in range(rows):
            y0 = -inner_y + 2 * inner_y * k / rows
            y1 = -inner_y + 2 * inner_y * (k + 1) / rows
            reach = rng.uniform(.035, .06)
            base = len(verts)
            verts += [(side * half_x, y0 + .006, band_top - .004), (side * (half_x + reach), (y0 + y1) / 2, .006),
                      (side * half_x, y1 - .006, band_top - .004)]
            faces.append((base, base + 1, base + 2) if side > 0 else (base, base + 2, base + 1))
        mesh('mat_fringe', verts, faces, 'mat_reed_pale')


# The rolled mat is as long and as thick as the first one, which is carried and set on shelves.
ROLL_HALF = .45
ROLL_RADIUS = .165


def mat_rolled():
    """A reed mat rolled up for the day: its strips wound round the roll, a shade apart, the
    rolled layers showing at its ends, its outer edge lying along the roll with the red band
    woven across it, and two cords tied round it."""
    rng = random.Random(6131)
    sides, rows = 8, 7
    ring = lambda x, r, k, shift=0.0: Vector((x, math.cos(k * math.tau / sides) * r + shift,
                                              math.sin(k * math.tau / sides) * r))
    # Each strip of the mat winds round the roll; they lie side by side along it.
    strips = {'mat_reed': [], 'mat_reed_pale': []}
    for r in range(rows):
        x0 = -ROLL_HALF + 2 * ROLL_HALF * r / rows
        x1 = -ROLL_HALF + 2 * ROLL_HALF * (r + 1) / rows
        material = 'mat_reed_pale' if rng.random() < .6 else 'mat_reed'
        for k in range(sides):
            strips[material].append([ring(x0, ROLL_RADIUS, k), ring(x0, ROLL_RADIUS, k + 1),
                                     ring(x1, ROLL_RADIUS, k + 1), ring(x1, ROLL_RADIUS, k)])
    # The rolled layers at each end, one inside the next, a little off centre as a roll winds.
    radii = (ROLL_RADIUS, .115, .06)
    for end in (-1, 1):
        x = end * ROLL_HALF
        for n, (outer, inner) in enumerate(zip(radii, radii[1:] + (0,))):
            material = 'mat_reed_pale' if n % 2 == 0 else 'mat_binding'
            for k in range(sides):
                a0, a1 = ring(x, outer, k, .004 * n), ring(x, outer, k + 1, .004 * n)
                if inner:
                    b0, b1 = ring(x, inner, k, .004 * (n + 1)), ring(x, inner, k + 1, .004 * (n + 1))
                    strips.setdefault(material, []).append([a0, a1, b1, b0])
                else:
                    strips.setdefault(material, []).append([a0, a1, Vector((x, .004 * (n + 1), 0))])
    # Wind every face to look out from the roll.
    for material, polys in strips.items():
        verts, faces = [], []
        for poly in polys:
            mid = sum(poly, Vector()) / len(poly)
            normal = (poly[1] - poly[0]).cross(poly[2] - poly[0])
            on_end = abs(abs(mid.x) - ROLL_HALF) < 1e-6
            out = Vector((math.copysign(1, mid.x), 0, 0)) if on_end else Vector((0, mid.y, mid.z))
            if normal.dot(out) < 0:
                poly = list(reversed(poly))
            faces.append(tuple(range(len(verts), len(verts) + len(poly))))
            verts += poly
        mesh('rolled_mat', verts, faces, material)
    # The mat's outer edge, lying along the roll: a lip of reed with the red band woven across it.
    # It lies on one face of the roll, from just past that face's edge to its middle and on.
    face = 2 * math.tau / sides
    lip, lip_end = face + .05, face + math.tau / sides - .07
    on_face = lambda t: ROLL_RADIUS * math.cos(math.pi / sides) / math.cos(t - face - math.pi / sides)
    edge = lambda x, t, lift: Vector((x, math.cos(t) * (on_face(t) + lift), math.sin(t) * (on_face(t) + lift)))
    for t0, t1, material, raised in ((lip, lip_end, 'mat_reed_pale', .01), (lip + .03, lip + .09, 'mat_dye', .0115)):
        quad = [edge(-ROLL_HALF + .005, t0, raised), edge(ROLL_HALF - .005, t0, raised),
                edge(ROLL_HALF - .005, t1, .002), edge(-ROLL_HALF + .005, t1, .002)]
        if t0 > lip:
            # The band follows the lip's slope down to the roll.
            slope = lambda t: .01 - .008 * (t - lip) / (lip_end - lip)
            quad = [edge(-ROLL_HALF + .005, t0, slope(t0) + .0015), edge(ROLL_HALF - .005, t0, slope(t0) + .0015),
                    edge(ROLL_HALF - .005, t1, slope(t1) + .0015), edge(-ROLL_HALF + .005, t1, slope(t1) + .0015)]
        if (quad[1] - quad[0]).cross(quad[2] - quad[0]).dot(Vector((0, *quad[0].yz))) < 0:
            quad.reverse()
        mesh('rolled_mat_lip', quad, [(0, 1, 2, 3)], material)
    step = [edge(-ROLL_HALF + .005, lip, 0), edge(ROLL_HALF - .005, lip, 0),
            edge(ROLL_HALF - .005, lip, .01), edge(-ROLL_HALF + .005, lip, .01)]
    if (step[1] - step[0]).cross(step[2] - step[0]).dot(Vector((0, math.cos(lip - math.pi / 2),
                                                                 math.sin(lip - math.pi / 2)))) < 0:
        step.reverse()
    mesh('rolled_mat_lip', step, [(0, 1, 2, 3)], 'mat_binding')
    # Two cords tied round it.
    for x in (-.22, .22):
        tube('rolled_mat_cord', (x - .014, 0, 0), (x + .014, 0, 0), ROLL_RADIUS + .016, ROLL_RADIUS + .016, sides,
             'mat_binding')


def tube(name, a, b, r0, r1, sides, material, twist=0.0, turn=0.0):
    """An open tube from a to b, tapering: wood whose ends are hidden needs no caps."""
    a, b = Vector(a), Vector(b)
    axis = (b - a).normalized()
    side = axis.cross(Vector((0, 0, 1)))
    side = (side if side.length > 1e-4 else Vector((1, 0, 0))).normalized()
    other = axis.cross(side)
    verts = []
    for centre, radius, at in ((a, r0, turn), (b, r1, turn + twist)):
        for k in range(sides):
            angle = k * math.tau / sides + at
            verts.append(centre + (side * math.cos(angle) + other * math.sin(angle)) * radius)
    faces = [(k, (k + 1) % sides, sides + (k + 1) % sides, sides + k) for k in range(sides)]
    return mesh(name, verts, faces, material)


def olive():
    """An old olive: a short gnarled trunk, limbs going out low, and a crown of many clumps."""
    rng = random.Random(1101)
    trunk = [Vector((0, 0, 0))]
    for i in range(5):
        trunk.append(trunk[-1] + Vector((rng.uniform(-.07, .09), rng.uniform(-.06, .06), .38)))
    # The leader runs on up into the top clump, so no cut end shows under it.
    trunk[-1] = trunk[-1] + Vector((0, 0, .78))
    for i in range(5):
        tube('olive_trunk', trunk[i], trunk[i + 1], .24 - i * .03, .24 - (i + 1) * .03, 7, 'olive_bark',
             twist=.35, turn=.35 * i)
    flare = cone('olive_root_flare', (0, 0, .1), .36, .2, .2, 'olive_bark', 7)
    bm = bmesh.new()
    bm.from_mesh(flare.data)
    # Neither of its ends shows: one is in the ground, the other inside the trunk.
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if abs(f.normal.z) > .9], context='FACES_ONLY')
    for v in bm.verts:
        if v.co.z < 0:
            v.co += Vector((rng.uniform(-.03, .03), rng.uniform(-.03, .03), 0))
    bm.to_mesh(flare.data)
    bm.free()
    top = trunk[-1] - Vector((0, 0, .78))
    # Each limb ends in a clump of leaves, three with a smaller one hung out beside them lower
    # down, so the crown is many clumps and not a few great stones.
    for branch in range(5):
        a = branch * math.tau / 5 + rng.uniform(-.2, .2)
        out = Vector((math.cos(a), math.sin(a), 0))
        mid = trunk[3] + out * .45 + Vector((0, 0, .35))
        end = mid + out * .55 + Vector((0, 0, .45 + rng.uniform(0, .25)))
        tube('olive_branch', trunk[3], mid, .1, .085, 5, 'olive_bark', twist=.3)
        tube('olive_branch', mid, end, .085, .06, 5, 'olive_bark')
        leaf = end + out * .16 + Vector((0, 0, .27))
        jitter_lump(ico_lump('olive_leaves', leaf, (.6, .56, .4), 'olive_crown' if branch % 2 else 'olive_crown_silver',
                             rng), rng, .09)
        beside = Matrix.Rotation(rng.choice((-1, 1)) * .7, 3, 'Z') @ out
        if branch != 1 and branch != 3:
            jitter_lump(ico_lump('olive_leaves', leaf + beside * .52 - Vector((0, 0, .22)), (.44, .42, .31),
                                 'olive_crown_deep', rng), rng, .07)
    jitter_lump(ico_lump('olive_leaves', top + Vector((.08, -.05, .95)), (.62, .58, .38), 'olive_crown_silver', rng),
                rng, .09)
    jitter_lump(ico_lump('olive_leaves', top + Vector((-.3, .25, .7)), (.46, .44, .32), 'olive_crown', rng), rng, .07)


def split_olive():
    """An old olive split down its trunk by age: two halves leaning apart from one root, each
    still carrying its limbs and its clumps of leaf, the sky showing between them."""
    rng = random.Random(1171)
    tube('split_root', (0, 0, 0), (0, 0, .62), .27, .25, 7, 'olive_bark', twist=.3)
    flare = cone('split_root_flare', (0, 0, .1), .4, .24, .2, 'olive_bark', 7)
    bm = bmesh.new()
    bm.from_mesh(flare.data)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if abs(f.normal.z) > .9], context='FACES_ONLY')
    bm.to_mesh(flare.data)
    bm.free()
    for sign in (-1, 1):
        # Each half leans out from the split and twists as it climbs.
        half = [Vector((sign * .1, 0, .5)), Vector((sign * .3, .04, 1.0)), Vector((sign * .5, .1, 1.5)),
                Vector((sign * .62, .1, 1.95))]
        for i in range(3):
            tube('split_half', half[i], half[i + 1], .17 - i * .025, .17 - (i + 1) * .025, 6, 'olive_bark',
                 twist=.4, turn=.4 * i + (sign > 0))
        top = half[-1]
        limbs = ((Vector((sign * .95, -.1, 2.42)), Vector((sign * 1.06, -.1, 2.76)), (.6, .52, .42)),
                 (Vector((sign * .55, .22, 2.65)), Vector((sign * .6, .25, 3.0)), (.62, .55, .42)),
                 (Vector((sign * .9, .36, 2.2)), Vector((sign * .95, .4, 2.45)), (.48, .44, .34)))
        for k, (end, clump, size) in enumerate(limbs):
            tube('split_limb', top, end, .09, .055, 5, 'olive_bark', twist=.3)
            material = ('olive_crown_silver', 'olive_crown', 'olive_crown_deep')[(k + (sign > 0)) % 3]
            jitter_lump(ico_lump('split_leaves', clump, size, material, rng), rng, .08)
        # A low limb from the half's shoulder, its clump hung out under the crown, clear of the split.
        low = Vector((sign * .62, -.32, 1.82))
        # On into the middle of its clump, which once stood clear of the end of it.
        tube('split_limb', half[1], low + Vector((sign * .06, -.03, .14)), .08, .05, 5, 'olive_bark')
        jitter_lump(ico_lump('split_leaves', low + Vector((sign * .12, -.06, .24)), (.42, .38, .3),
                             'olive_crown_deep' if sign < 0 else 'olive_crown_silver', rng), rng, .07)
    # The split: the root closes over where the halves part.
    cone('split_crotch', (0, 0, .68), .25, .1, .14, 'olive_bark', 7)


def cypress():
    """A cypress: one dense column of foliage, fullest low down, drawn up to a point, lumpy with tufts."""
    rng = random.Random(3307)
    tube('cypress_trunk', (0, 0, -.02), (0, 0, .75), .13, .1, 5, 'olive_bark')
    sides = 7
    # (height, radius): the column swells a little above the trunk and narrows slowly to its tip.
    profile = [(.55, .22), (.95, .55), (1.6, .62), (2.35, .56), (3.0, .44), (3.6, .3), (4.05, .15)]
    rings = []
    for i, (z, r) in enumerate(profile):
        # Each ring turned half a step from the last, so the faces lie as tufts and not as staves.
        turn = (i % 2) * math.pi / sides + rng.uniform(-.08, .08)
        ring = []
        for k in range(sides):
            angle = turn + k * math.tau / sides
            reach = r * rng.uniform(.84, 1.12)
            ring.append(Vector((math.cos(angle) * reach, math.sin(angle) * reach, z + rng.uniform(-.06, .06))))
        rings.append(ring)
    tip = Vector((rng.uniform(-.03, .03), rng.uniform(-.03, .03), 4.5))
    faces = {'cypress_green': [], 'cypress_deep': []}
    for i in range(len(rings) - 1):
        low, high = rings[i], rings[i + 1]
        for k in range(sides):
            nxt = (k + 1) % sides
            # Odd rings sit half a step on, so each band is a strip of triangles pointing up and down.
            pair = [(low[k], low[nxt], high[k if i % 2 == 0 else nxt]),
                    (high[nxt], high[k], low[nxt]) if i % 2 == 0 else (high[nxt], high[k], low[k])]
            for tri in pair:
                faces['cypress_deep' if rng.random() < .4 else 'cypress_green'].append(tri)
    for k in range(sides):
        faces['cypress_green' if k % 2 else 'cypress_deep'].append((rings[-1][k], rings[-1][(k + 1) % sides], tip))
    for material, tris in faces.items():
        verts = [v for t in tris for v in t]
        mesh('cypress_foliage', verts, [(i * 3, i * 3 + 1, i * 3 + 2) for i in range(len(tris))], material)


# The palm's trunk is as tall, and leans as far toward the water, as the first palm's did.
PALM_HEIGHT = 3.76


def palm_spine(z):
    return Vector(((z / 4) ** 2 * .45, 0, z))


def facing_up(a, b, c):
    """A triangle wound so its face looks up: the camera sees the tops of the fronds."""
    return (a, b, c) if (b - a).cross(c - a).z >= 0 else (a, c, b)


def palm():
    """A date palm: a trunk ridged by the bases of old leaves, a crown of feathered fronds, the
    oldest hung dead below them, and dates hanging in it."""
    rng = random.Random(2203)
    sides = 6
    # Each year's leaf bases leave a ridge: every band of the trunk swells to a lip under the next.
    rings = [(palm_spine(-.04), .27, 0.0), (palm_spine(.18), .21, 0.0)]
    bands = 8
    for i in range(bands):
        z0 = .18 + i * (PALM_HEIGHT - .18) / bands
        z1 = z0 + (PALM_HEIGHT - .18) / bands
        r = .2 - .045 * i / bands
        rings.append((palm_spine(z0 + (z1 - z0) * .78), r * 1.12, i * .3))
        rings.append((palm_spine(z1), r * .9, (i + 1) * .3))
    tris = {'palm_bark': [], 'palm_bark_dark': []}
    loops = []
    for centre, radius, turn in rings:
        loops.append([centre + Vector((math.cos(turn + k * math.tau / sides) * radius,
                                       math.sin(turn + k * math.tau / sides) * radius, 0))
                      for k in range(sides)])
    for i in range(len(loops) - 1):
        low, high = loops[i], loops[i + 1]
        # The face of each band is lit bark; the short underside of its lip is in shadow.
        material = 'palm_bark_dark' if i % 2 == 0 and i > 0 else 'palm_bark'
        for k in range(sides):
            nxt = (k + 1) % sides
            tris[material] += [(low[k], low[nxt], high[nxt]), (low[k], high[nxt], high[k])]
    crown = palm_spine(PALM_HEIGHT) + Vector((0, 0, .06))
    # The heart the fronds spring from is green; from above it shows between them.
    boss = ico_lump('palm_crown', crown - Vector((0, 0, .02)), (.2, .2, .16), 'palm_leaf_deep', rng)
    jitter_lump(boss, rng, .03)
    up = Vector((0, 0, 1))

    def frond(angle, reach, rise, droop, width, fold, material, segments=10):
        out = Vector((math.cos(angle), math.sin(angle), 0))
        start = crown + out * .12
        rib = [start + out * reach * (s / segments)
               + up * (rise * math.sin(s / segments * math.pi * .8) - droop * (s / segments) ** 2)
               for s in range(segments + 1)]
        for s in range(1, segments + 1):
            t = s / segments
            a, b = rib[s - 1], rib[s]
            along = (b - a).normalized()
            side = along.cross(up).normalized()
            lift = side.cross(along)
            lift = lift if lift.z >= 0 else -lift
            # Leaflets are short near the stalk, longest in the middle and short again at the tip,
            # swept forward along the rib and folded up into a V that droops toward the tip.
            length = width * math.sin(math.pi * (.14 + .78 * t)) * (.55 if s == segments else 1)
            bend = fold - .75 * t
            for hand in (1, -1):
                across = side * hand * math.cos(bend) + lift * math.sin(bend)
                tip = b + across * length + along * length * .5
                # Each leaflet springs from its whole length of rib, a little into the one before.
                # From the outer part alone the rib was broken between every pair, and a frond
                # seen from below came apart into arrowheads. Their tips stand well apart.
                tris[material].append(facing_up(a.lerp(b, -.08 if s > 1 else 0), b, tip))

    tris.update({'palm_leaf': [], 'palm_leaf_deep': [], 'palm_dead': []})
    # The young fronds stand up out of the crown; the grown ones arch out and down past it.
    for k in range(4):
        frond(k * math.tau / 4 + .4 + rng.uniform(-.2, .2), rng.uniform(1.2, 1.45), .75, .25, .42, .5,
              'palm_leaf')
    for k in range(7):
        frond(k * math.tau / 7 + rng.uniform(-.15, .15), rng.uniform(1.95, 2.3), .4, rng.uniform(1.0, 1.3),
              .58, .4, 'palm_leaf_deep' if k % 2 else 'palm_leaf')
    # The oldest fronds hang dead against the trunk under the crown, as nobody has cut them yet.
    for angle in (1.1, 2.9, 4.6):
        frond(angle + rng.uniform(-.2, .2), .55, .05, 1.35, .36, -.2, 'palm_dead', segments=7)
    for material, faces in tris.items():
        verts = [v for t in faces for v in t]
        mesh('palm_' + material, verts, [(i * 3, i * 3 + 1, i * 3 + 2) for i in range(len(faces))], material)
    # Two strings of dates hang out of the crown between the fronds.
    for angle in (.75, 3.6):
        out = Vector((math.cos(angle), math.sin(angle), 0))
        jitter_lump(ico_lump('palm_dates', crown + out * .26 - up * .32, (.13, .13, .19), 'palm_dates', rng),
                    rng, .025)


# The stall stands on the first one's four poles, which the walking grid keeps clear round, and
# its awning stays as high, above a grown man's head and where the wind moves it.
STALL_HALF_X = 1.5
STALL_HALF_Y = .9
STALL_BACK = 2.3
STALL_FRONT = 2.5
STALL_COUNTER = .93


def stall_awning(x, y):
    """The awning's height: high over the buyer, falling to the back to shed the rain behind the
    stall, sagging between the poles."""
    t = (y + STALL_HALF_Y) / (2 * STALL_HALF_Y)
    sag = (.05 + .09 * (1 - (x / 1.65) ** 2)) * math.sin(math.pi * t)
    return STALL_FRONT + (STALL_BACK - STALL_FRONT) * t - sag


def market():
    """A market stall: a striped awning tied over four poles, a planked counter, and the day's
    goods on it in baskets and heaps, no two alike."""
    rng = random.Random(4417)
    for x in (-STALL_HALF_X, STALL_HALF_X):
        for y in (-STALL_HALF_Y, STALL_HALF_Y):
            # The cloth is tied to the pole tops and sags free between them.
            tube('stall_pole', (x, y, 0), (x, y, stall_awning(x, y) + .04), .06, .05, 5, 'stall_pole')
    # The cloth: eight stripes from back to front, and a valance cut in points along its front.
    stripes = 8
    tris = {'stall_linen': [], 'stall_ochre': []}
    for k in range(stripes):
        x0 = -1.65 + 3.3 * k / stripes
        x1 = x0 + 3.3 / stripes
        cloth = 'stall_linen' if k % 2 == 0 else 'stall_ochre'
        rows = [-.98, 0, .98]
        edge = [[Vector((x, y, stall_awning(x, y))) for y in rows] for x in (x0, x1)]
        for i in range(len(rows) - 1):
            a, b, c, d = edge[0][i], edge[1][i], edge[1][i + 1], edge[0][i + 1]
            tris[cloth] += [facing_up(a, b, c), facing_up(a, c, d)]
        top0, top1 = edge[0][0], edge[1][0]
        low0, low1 = top0 - Vector((0, 0, .18)), top1 - Vector((0, 0, .18))
        point = (top0 + top1) / 2 - Vector((0, 0, .3 + rng.uniform(-.02, .02)))
        tris[cloth] += [(top0, top1, low1), (top0, low1, low0), (low0, low1, point)]
    for material, faces in tris.items():
        verts = [v for t in faces for v in t]
        mesh('stall_awning', verts, [(i * 3, i * 3 + 1, i * 3 + 2) for i in range(len(faces))], material)
    # The counter: three planks on four legs, a board along its front.
    top = STALL_COUNTER
    for k in range(3):
        y = -.3 + k * .3
        open_box('stall_plank', (-1.45 + rng.uniform(-.03, 0), y - .145, top - .06),
                 (1.45 + rng.uniform(0, .03), y + .145, top), 'plank' if k % 2 else 'plank_light')
    for x in (-1.25, 1.25):
        for y in (-.36, .36):
            open_box('stall_leg', (x - .05, y - .05, 0), (x + .05, y + .05, top - .06), 'frame')
    open_box('stall_apron', (-1.4, -.47, top - .34), (1.4, -.43, top - .06), 'frame')

    def basket(x, y, radius, fill):
        lathe('stall_basket', [(top, radius * .82, radius * .82), (top + .17, radius, radius)], 'wicker', 7,
              smooth=False, cap_top=False, cap_bottom=False).location = (x, y, 0)
        lathe('stall_basket_fill', [(top + .14, radius * .95, radius * .95), (top + .2, radius * .55, radius * .55)],
              fill, 7, smooth=False, cap_bottom=False).location = (x, y, 0)

    # Pomegranates heaped in a basket at one end.
    basket(-1.0, .02, .32, 'pomegranate')
    for i, (dx, dy) in enumerate(((-.1, -.07), (.11, -.04), (0, .11))):
        jitter_lump(ico_lump('pomegranate', (-1.0 + dx, .02 + dy, top + .27), (.1, .1, .09),
                             'pomegranate', rng), rng, .01)
    # Round loaves in the middle, two flat and one leaned up on them.
    for x, y, z, tilt in ((-.42, -.1, .05, 0), (-.06, .08, .05, 0), (-.26, .12, .14, .5)):
        loaf = ico_lump('loaf', (x, y, top + z), (.2, .2, .075), 'loaf', rng)
        loaf.rotation_euler = (tilt, 0, 0)
    # Figs in a second basket, and a jar of oil at the far end.
    basket(.4, .06, .28, 'fig_fruit')
    lathe('stall_jar', [(top, .09, .09), (top + .2, .2, .2), (top + .44, .14, .14), (top + .54, .06, .06),
                        (top + .6, .085, .085)], 'hive_clay', 6, smooth=False, cap_bottom=False)\
        .location = (1.08, .14, 0)
    # A length of blue cloth folded at the near corner, for sale or to cover the goods at night.
    open_box('stall_cloth', (.74, -.43, top), (1.34, -.08, top + .09), 'cloth_blue')
    # The first stall stood with its front to the house behind it; this one is turned to the street.
    turn = Matrix.Rotation(math.pi, 4, 'Z')
    for o in STATE['scene'].collection.objects:
        if o.name.startswith(('stall_', 'pomegranate', 'loaf')):
            o.matrix_world = turn @ o.matrix_world


# The door awning keeps the first one's reach: from the wall at +Y out over the threshold at -Y,
# its cloth above a grown man's head, where the wind moves it.
AWNING_HALF_X = .84
AWNING_WALL = .14
AWNING_FRONT = -.72
AWNING_HIGH = 2.3
AWNING_LOW = 2.06


def door_awning_height(x, y):
    """The cloth's height: nailed level along the wall, falling to the front to shed the rain, and
    sagging between the two poles the further it gets from the wall."""
    t = (AWNING_WALL - y) / (AWNING_WALL - AWNING_FRONT)
    sag = .09 * (1 - (x / AWNING_HALF_X) ** 2) * t
    return AWNING_HIGH + (AWNING_LOW - AWNING_HIGH) * t - sag


def door_awning():
    """A length of striped cloth nailed along a lath over the door and laid over two poles that
    jut from the wall on struts, its front edge cut in points."""
    rng = random.Random(2209)
    pole = AWNING_HALF_X - .06
    for x in (-pole, pole):
        # The pole runs under the cloth from the wall to past its edge; a strut props it from below.
        top = lambda y: door_awning_height(x, y) - .035
        tube('awning_pole', (x, AWNING_WALL + .02, top(AWNING_WALL)), (x, AWNING_FRONT - .06, top(AWNING_FRONT) - .02),
             .035, .03, 5, 'stall_pole')
        tube('awning_strut', (x, AWNING_WALL, 1.62), (x, -.42, top(-.42)), .03, .028, 5, 'stall_pole')
        # The cloth is tied down to the pole's end.
        jitter_lump(ico_lump('awning_tie', (x, AWNING_FRONT + .03, top(AWNING_FRONT) + .02), (.05, .05, .04),
                             'rope', rng), rng, .006)
    open_box('awning_lath', (-AWNING_HALF_X - .02, AWNING_WALL, AWNING_HIGH - .05),
             (AWNING_HALF_X + .02, AWNING_WALL + .05, AWNING_HIGH + .02), 'stall_pole')
    stripes = 6
    tris = {'stall_linen': [], 'stall_ochre': []}
    rows = [AWNING_WALL, (AWNING_WALL + AWNING_FRONT) / 2, AWNING_FRONT]
    for k in range(stripes):
        x0 = -AWNING_HALF_X + 2 * AWNING_HALF_X * k / stripes
        x1 = x0 + 2 * AWNING_HALF_X / stripes
        cloth = 'stall_linen' if k % 2 == 0 else 'stall_ochre'
        # Each stripe is cut across in two so the sag shows between the poles.
        for xa, xb in ((x0, (x0 + x1) / 2), ((x0 + x1) / 2, x1)):
            edge = [[Vector((x, y, door_awning_height(x, y))) for y in rows] for x in (xa, xb)]
            for i in range(len(rows) - 1):
                a, b, c, d = edge[0][i], edge[1][i], edge[1][i + 1], edge[0][i + 1]
                tris[cloth] += [facing_up(a, b, c), facing_up(a, c, d)]
        # The hem hangs a hand's breadth below the front edge and ends in a point.
        top0 = Vector((x0, AWNING_FRONT, door_awning_height(x0, AWNING_FRONT)))
        top1 = Vector((x1, AWNING_FRONT, door_awning_height(x1, AWNING_FRONT)))
        low0, low1 = top0 - Vector((0, 0, .1)), top1 - Vector((0, 0, .1))
        point = (top0 + top1) / 2 - Vector((0, .01, .22 + rng.uniform(-.02, .02)))
        tris[cloth] += [(top0, top1, low1), (top0, low1, low0), (low0, low1, point)]
    for material, faces in tris.items():
        verts = [v for t in faces for v in t]
        mesh('awning_cloth', verts, [(i * 3, i * 3 + 1, i * 3 + 2) for i in range(len(faces))], material)


# The shelves are as long, as deep and as high as the first ones, and their boards stand where
# they did: the game sets the bread, the jug and a rolled mat on their middles.
SHELF_HALF_X = .82
SHELF_HALF_Y = .26
SHELF_BOARDS = (.40, .95, 1.50)


def shelf():
    """Rough shelves on four posts against a wall, each board two planks, with the household's
    bowls, jars, olives and a folded cloth kept at their ends, clear of their middles."""
    rng = random.Random(6113)
    post = SHELF_HALF_X - .05
    for x in (-post, post):
        for y in (-SHELF_HALF_Y + .04, SHELF_HALF_Y - .04):
            # Unbarked poles, not squared, each a little out of true.
            tube('shelf_post', (x, y, 0), (x + rng.uniform(-.015, .015), y, 1.62), .045, .038, 5, 'frame',
                 turn=rng.uniform(0, 1))
        # Each end is tied across with a rail under every board.
        for z in SHELF_BOARDS:
            open_box('shelf_rail', (x - .03, -SHELF_HALF_Y + .02, z - .1), (x + .03, SHELF_HALF_Y - .02, z - .06),
                     'frame')
    for k, z in enumerate(SHELF_BOARDS):
        for j, (y0, y1) in enumerate(((-SHELF_HALF_Y, -.01), (.01, SHELF_HALF_Y))):
            # Planks cut by hand: not quite the same length, not quite the same shade.
            open_box('shelf_board', (-SHELF_HALF_X - rng.uniform(0, .05), y0, z - .055),
                     (SHELF_HALF_X + rng.uniform(0, .05), y1, z),
                     'plank_light' if (j + k) % 2 else 'plank')

    def pot(name, x, y, z, rings, material, sides=7):
        lathe(name, [(z + dz, r, r) for dz, r in rings], material, sides, smooth=False,
              cap_bottom=False).location = (x, y, 0)

    def bowls(x, y, z, count, inside='ware_dark'):
        """Bowls stacked one in another: only the top one shows its hollow."""
        for i in range(count):
            r = .13 - i * .008
            last = i == count - 1
            lathe('shelf_bowl', [(z + i * .035 + dz, r * f, r * f) for dz, f in ((0, .5), (.05, 1), (.065, .96))],
                  'ware_pale' if i % 2 else 'ware', 7, smooth=False, cap_top=not last,
                  cap_bottom=False).location = (x + rng.uniform(-.01, .01), y, 0)
        lathe('shelf_bowl_hollow', [(z + (count - 1) * .035 + .045, r * .9, r * .9)], inside, 7, smooth=False,
              cap_bottom=False).location = (x, y, 0)

    low, middle, top = SHELF_BOARDS
    # Bottom: a stack of bowls in the middle, between where the gathering house keeps two jugs.
    bowls(0, .02, low, 3)
    # Middle: two juglets at one end; at the other, olives in a bowl set in another.
    pot('shelf_juglet', -.64, .06, middle, [(0, .05), (.1, .08), (.18, .045), (.24, .03), (.26, .04)], 'ware')
    pot('shelf_juglet', -.48, -.04, middle, [(0, .04), (.08, .065), (.15, .035), (.2, .025), (.22, .033)],
        'ware_pale')
    bowls(.56, .04, middle, 2, 'olive_black')
    # Top: a lidded store jar at one end, a folded cloth at the other.
    pot('shelf_jar', .62, .04, top, [(0, .07), (.12, .12), (.25, .1), (.3, .06), (.33, .065)], 'ware')
    pot('shelf_jar_lid', .62, .04, top + .33, [(0, .075), (.02, .04)], 'ware_pale', 6)
    for i, (h, w) in enumerate(((.05, .34), (.045, .3))):
        z = top + i * .05
        open_box('shelf_cloth', (-.7 + i * .02, -.16 + i * .015, z), (-.7 + i * .02 + w, .14 - i * .015, z + h),
                 'cloth_blue' if i == 0 else 'cloth')


# The low shelf stands against a wall at knee height; what is laid on it lies at LOW_SHELF_TOP.
LOW_SHELF_HALF_X = .66
LOW_SHELF_HALF_Y = .24
LOW_SHELF_TOP = .52


def low_shelf():
    """A low shelf against a wall: two boards on four pole legs, the upper one left clear for
    what is being kept, and under it a pair of bowls at one end and a folded sack at the other."""
    rng = random.Random(5209)
    post = LOW_SHELF_HALF_X - .07
    reach = LOW_SHELF_HALF_Y - .045
    lower = .2
    for x in (-post, post):
        for y in (-reach, reach):
            tube('low_shelf_leg', (x, y, 0), (x + rng.uniform(-.012, .012), y, LOW_SHELF_TOP - .03), .044, .038, 5,
                 'frame', turn=rng.uniform(0, 1))
        # A rail ties each pair of legs under either board.
        for z in (lower, LOW_SHELF_TOP):
            open_box('low_shelf_rail', (x - .028, -LOW_SHELF_HALF_Y + .02, z - .1),
                     (x + .028, LOW_SHELF_HALF_Y - .02, z - .045), 'frame')
    for k, z in enumerate((lower, LOW_SHELF_TOP)):
        for j, (y0, y1) in enumerate(((-LOW_SHELF_HALF_Y, -.008), (.008, LOW_SHELF_HALF_Y))):
            open_box('low_shelf_board', (-LOW_SHELF_HALF_X - rng.uniform(0, .035), y0, z - .05),
                     (LOW_SHELF_HALF_X + rng.uniform(0, .035), y1, z), 'plank_light' if (j + k) % 2 else 'plank')
    for i in range(2):
        r = .115 - i * .01
        lathe('low_shelf_bowl', [(lower + i * .035 + dz, r * f, r * f) for dz, f in ((0, .5), (.05, 1), (.065, .96))],
              'ware_pale' if i else 'ware', 7, smooth=False, cap_top=not i, cap_bottom=False).location = (-.34, -.05, 0)
    lathe('low_shelf_bowl_hollow', [(lower + .08, .095, .095)], 'ware_dark', 7, smooth=False,
          cap_bottom=False).location = (-.34, -.05, 0)
    for i, (h, w) in enumerate(((.05, .32), (.045, .27))):
        z = lower + i * .05
        open_box('low_shelf_sack', (.16 + i * .02, -.16 + i * .015, z), (.16 + i * .02 + w, .13 - i * .015, z + h),
                 'sack_shade' if i == 0 else 'cloth')


# Ruth's mending keeps the first one's tray footprint, 0.78 m by 0.6 m.
MEND_HALF_X = .38
MEND_HALF_Y = .29


def mending_cloth():
    """Ruth's mending, folded on a low wicker tray: a cloth bordered in blue thread with her two
    short stitches and a space along its hem, one corner fallen over the rim, a needle on top."""
    rng = random.Random(3307)
    # The tray: low, woven, a little oval.
    lathe('mend_tray', [(0, MEND_HALF_X * .9, MEND_HALF_Y * .9), (.06, MEND_HALF_X, MEND_HALF_Y),
                        (.075, MEND_HALF_X - .015, MEND_HALF_Y - .015),
                        (.02, MEND_HALF_X * .9, MEND_HALF_Y * .9)], 'wicker', 10, smooth=False,
          cap_top=False, cap_bottom=False)
    lathe('mend_tray_floor', [(.02, MEND_HALF_X * .9, MEND_HALF_Y * .9)], 'mat_binding', 10, smooth=False,
          cap_bottom=False)
    # The folds beneath the top layer, their edges showing a shade apart.
    box('mend_fold', (0, .01, .06), (.5, .36, .07), 'sack_shade', .015)
    box('mend_fold', (-.01, 0, .1), (.52, .35, .03), 'cloth', .01)
    # The top layer: a sheet draped over the folds, its hem hanging over their edges and bound in
    # blue, one corner pulled loose over the tray's rim.
    xs = (-.29, -.25, -.15, -.05, .05, .15, .25, .29)
    ys = (-.21, -.17, -.06, .06, .17, .21)

    def at(i, j):
        x, y = xs[i], ys[j]
        rim = i in (0, len(xs) - 1) or j in (0, len(ys) - 1)
        # The top layer lies in soft waves where it was folded.
        z = (.085 if rim else .125 + .008 * math.cos(x * 15)) + rng.uniform(-.004, .004)
        if (i, j) == (len(xs) - 1, 0):
            return Vector((.35, -.265, .065))
        return Vector((x, y, z))

    grid = [[at(i, j) for j in range(len(ys))] for i in range(len(xs))]
    tris = {'cloth': [], 'mend_blue': []}
    for i in range(len(xs) - 1):
        for j in range(len(ys) - 1):
            edge = i in (0, len(xs) - 2) or j in (0, len(ys) - 2)
            a, b, c, d = grid[i][j], grid[i + 1][j], grid[i + 1][j + 1], grid[i][j + 1]
            tris['mend_blue' if edge else 'cloth'] += [facing_up(a, b, c), facing_up(a, c, d)]
    for material, faces in tris.items():
        verts = [v for t in faces for v in t]
        mesh('mend_sheet', verts, [(i * 3, i * 3 + 1, i * 3 + 2) for i in range(len(faces))], material)
    # Her stitches across the blue along the near hem: two short ones together, then a space.
    for x in (-.19, -.05, .09):
        for dx in (0, .03):
            beam('mend_stitch', (x + dx, -.165, .129), (x + dx, -.205, .093), .007, 'mend_thread', 4, 1)
    # A needle laid on the cloth, its blue thread trailing off over the fold.
    beam('mend_needle', (-.16, .05, .13), (.02, .11, .13), .005, 'mend_thread', 4, .5)
    thread = [(-.16, .05, .13), (-.2, .0, .129), (-.21, -.07, .128), (-.25, -.12, .12)]
    for a, b in zip(thread, thread[1:]):
        beam('mend_thread', a, b, .006, 'mend_blue', 4, 1)


def sweep(name, points, radius, material, sides=5):
    """A rope or cord: a tube swept along a path of points, one piece from end to end."""
    points = [Vector(p) for p in points]
    verts, faces = [], []
    for k, p in enumerate(points):
        ahead = points[min(k + 1, len(points) - 1)] - points[max(k - 1, 0)]
        ahead.normalize()
        side = ahead.cross(Vector((0, 0, 1)))
        side = (side if side.length > 1e-4 else Vector((1, 0, 0))).normalized()
        up = side.cross(ahead)
        for n in range(sides):
            angle = n * math.tau / sides
            verts.append(p + (side * math.cos(angle) + up * math.sin(angle)) * radius)
    for k in range(len(points) - 1):
        for n in range(sides):
            # Wound so that each face looks out of the cord, for the light and the baked shade.
            a, b = k * sides + n, k * sides + (n + 1) % sides
            faces.append((b, a, a + sides, b + sides))
    return mesh(name, verts, faces, material)


def sewing_pouch():
    """Ruth's sewing pouch: a soft linen bag drawn shut on a cord under a cuff of the blue edging
    she sews, her two short stitches and a space round it in pale thread."""
    rng = random.Random(5521)
    # Flattened a little, as a bag full of soft things sits where it is put down, and creased.
    body = [(0, .13, .09), (.06, .2, .13), (.18, .21, .14), (.27, .15, .1), (.305, .085, .06)]
    lathe('pouch_body', body, 'sack', 10, smooth=False, cap_top=False,
          wobble=lambda a, r: .07 * math.cos(3 * a + r) if 0 < r < 4 else 0)
    lathe('pouch_base', [(0, .13, .09)], 'sack_shade', 10, smooth=False, cap_bottom=False)
    # The cuff above the drawstring, its mouth gathered shut in a frill.
    cuff = [(.305, .085, .06), (.34, .12, .085), (.385, .15, .1), (.37, .04, .03)]
    lathe('pouch_cuff', cuff, 'mend_blue', 10, smooth=False, cap_bottom=False,
          wobble=lambda a, r: .13 * math.cos(5 * a) if r == 2 else 0)
    sweep('pouch_cord', [(math.cos(a) * .09, math.sin(a) * .064, .305) for a in
                         [k * math.tau / 10 for k in range(11)]], .012, 'rope', 4)
    # The ends of the drawstring hang down the front, knotted.
    for dx in (-.025, .025):
        end = (dx * 2.4, -.17, .16 + rng.uniform(-.01, .01))
        sweep('pouch_cord', [(dx, -.065, .305), (dx * 1.8, -.12, .25), end], .012, 'rope', 4)
        jitter_lump(ico_lump('pouch_knot', end, (.022, .022, .022), 'rope', rng), rng, .003)
    # Her stitches round the front of the cuff: two short ones together, then a space.
    for centre in (-.85, -.1, .65):
        for d in (0, .2):
            a = -math.pi / 2 + centre + d
            x, y = math.cos(a), math.sin(a)
            beam('pouch_stitch', (x * .118, y * .084, .337), (x * .138, y * .094, .367), .007, 'mend_thread', 4, 1)


def lashing_cord():
    """A coil of spare cord, laid down in a few loose turns, one end left free to tie."""
    path = []
    turns = 2.93
    for k in range(int(turns * 14) + 1):
        t = k / 14
        a = t * math.tau
        r = .16 + .035 * t
        path.append((math.cos(a) * r, math.sin(a) * r, .025 + .02 * t))
    # The free end runs on from the last turn, off along the ground.
    path += [(.3, -.03, .03), (.37, .07, .025)]
    sweep('spare_cord', path, .022, 'rope', 5)


# The baskets keep the first ones' shape: 0.25 m across the foot flaring to 0.36 m at a rim
# 0.54 m up, which the hands that carry them and the boats that hold them were fitted to.
BASKET_RINGS = ((0, .25), (.06, .258), (.12, .267), (.185, .283), (.25, .3), (.325, .315), (.4, .33),
                (.47, .345), (.54, .36))
BASKET_SIDES = 16


def woven_basket(prefix, rim=True):
    """A basket woven close: rows of withies over and under, which read as a check of two
    shades, dark inside, its rim bound round."""
    tris = {'wicker': [], 'wicker_light': [], 'wicker_dark': []}

    def ring(z, r, k):
        a = k * math.tau / BASKET_SIDES
        return Vector((math.cos(a) * r, math.sin(a) * r, z))

    for row in range(len(BASKET_RINGS) - 1):
        (z0, r0), (z1, r1) = BASKET_RINGS[row], BASKET_RINGS[row + 1]
        for k in range(BASKET_SIDES):
            a, b = ring(z0, r0, k), ring(z0, r0, k + 1)
            c, d = ring(z1, r1, k + 1), ring(z1, r1, k)
            tris['wicker' if (k + row) % 2 else 'wicker_light'] += [(a, b, c), (a, c, d)]
    # The inside, in its own shade, down to the floor.
    top, foot = BASKET_RINGS[-1], (.06, BASKET_RINGS[1][1] * .92)
    for k in range(BASKET_SIDES):
        a, b = ring(foot[0], foot[1], k), ring(foot[0], foot[1], k + 1)
        c, d = ring(top[0], top[1] * .95, k + 1), ring(top[0], top[1] * .95, k)
        tris['wicker_dark'] += [(a, c, b), (a, d, c)]
        tris['wicker_dark'].append(facing_up(Vector((0, 0, foot[0])), a, b))
    for material, faces in tris.items():
        verts = [v for t in faces for v in t]
        mesh(prefix + '_weave', verts, [(i * 3, i * 3 + 1, i * 3 + 2) for i in range(len(faces))], material)
    if rim:
        z, r = top
        lathe(prefix + '_rim', [(z - .015, r + .012, r + .012), (z + .02, r + .02, r + .02), (z + .035, r - .01, r - .01),
                                (z + .01, r * .95, r * .95)], 'wicker_rim', BASKET_SIDES, smooth=False,
              cap_top=False, cap_bottom=False)


def basket_empty():
    """An empty basket, woven close, its rim bound."""
    woven_basket('basket')


def fish(at, heading, length, material, tilt=0.0, lying=None):
    """A fish as the camera sees it lying in a heap: a ridged back, a forked tail. `lying`, a
    direction, lays its back toward it, as on the side of a net bulging with the catch."""
    turn = Matrix.Rotation(heading, 4, 'Z') @ Matrix.Rotation(tilt, 4, 'X')
    if lying is not None:
        turn = Vector((0, 0, 1)).rotation_difference(Vector(lying).normalized()).to_matrix().to_4x4() @ turn
    at = Vector(at)
    half, wide, high = length / 2, length * .17, length * .14
    nose, root = Vector((half, 0, 0)), Vector((-half * .75, 0, 0))
    back, left, right = Vector((.05 * length, 0, high)), Vector((0, wide, 0)), Vector((0, -wide, 0))
    fork = [root + Vector((-length * .25, side * length * .14, .01)) for side in (1, -1)]
    body = [(nose, left, back), (nose, back, right), (root, back, left), (root, right, back)]
    place = lambda t: tuple(at + turn @ v for v in t)
    mesh('fish', [v for t in body for v in place(t)], [(i * 3, i * 3 + 1, i * 3 + 2) for i in range(4)], material)
    tail = place((root, fork[1], fork[0]))
    up = turn @ Vector((0, 0, 1))
    mesh('fish_tail', list(tail), [(0, 1, 2) if (tail[1] - tail[0]).cross(tail[2] - tail[0]).dot(up) > 0 else (0, 2, 1)],
         'fish_back')


def basket_fish():
    """The morning's catch heaped in a basket, silver musht with darker backs."""
    rng = random.Random(1907)
    woven_basket('basket')
    # The heap beneath, more fish than the top layer shows.
    lathe('fish_heap', [(.47, .34, .34), (.52, .26, .26), (.55, .1, .1)], 'fish_heap', 10, smooth=False,
          cap_bottom=False)
    for i in range(11):
        angle = i * 2.4
        r = .08 + .2 * ((i * 5) % 11) / 11
        x, y = math.cos(angle) * r, math.sin(angle) * r
        z = .565 - .1 * (r / .32) ** 2
        fish((x, y, z), angle + 1.2 + rng.uniform(-.4, .4), .3 + rng.uniform(-.03, .04),
             'fish_skin' if i % 3 else 'fish_back', rng.uniform(-.25, .25))


def bread_basket():
    """Round loaves in a basket lined with a linen cloth, its corners turned out over the rim."""
    rng = random.Random(6007)
    woven_basket('bread', rim=False)
    z, r = BASKET_RINGS[-1]
    # The cloth folds over the rim all round, unevenly, and two corners hang down outside. Drawn
    # from its outer hem in, so that its linen faces the light and not the wicker.
    lathe('bread_cloth', [(z - .03, r + .035, r + .035), (z + .025, r + .01, r + .01), (z - .04, r * .93, r * .93)],
          'sack', BASKET_SIDES, smooth=False, cap_top=False, cap_bottom=False,
          wobble=lambda a, k: .05 * math.sin(3 * a + 2 - k))
    for a in (.7, 3.6):
        out = Vector((math.cos(a), math.sin(a), 0))
        side = Vector((-out.y, out.x, 0))
        lip = out * (r + .03) + Vector((0, 0, z))
        corner = [lip + side * .1, lip - side * .1, out * (r + .06) + Vector((0, 0, z - .2))]
        mesh('bread_cloth_corner', corner, [(0, 1, 2) if out.dot((corner[1] - corner[0]).cross(corner[2] - corner[0])) > 0
                                            else (0, 2, 1)], 'sack')
    for i in range(5):
        angle = i * 2.4
        x, y = math.sin(angle) * .17, math.cos(angle) * .17
        loaf = lathe('bread_loaf', [(0, .15, .12), (.045, .155, .125), (.085, .105, .085), (.1, .03, .025)],
                     'loaf' if i % 2 else 'loaf_crust', 7, smooth=False, cap_bottom=False)
        loaf.location = (x, y, z - .06 + (i % 3) * .025)
        loaf.rotation_euler = (rng.uniform(-.25, .25), rng.uniform(-.25, .25), rng.uniform(0, math.tau))


def mooring():
    """A weathered post with the mooring rope hitched round it in two turns, run down its side
    and coiled flat round its foot, as the coil of the first one lay."""
    tube('mooring_post', (0, 0, 0), (0, 0, .7), .1, .085, 7, 'rack_pole', turn=.3)
    lathe('mooring_post_top', [(.7, .085, .085), (.73, .06, .06)], 'rack_pole', 7, smooth=False,
          cap_bottom=False).rotation_euler.z = .3
    path = []
    # Two turns hitched round the post, a hand's breadth under its top.
    for k in range(17):
        a = k * math.tau / 8
        path.append((math.cos(a) * .118, math.sin(a) * .118, .5 + .045 * k / 8))
    # Down the post's side to the ground...
    path += [(.13, .02, .34), (.16, .03, .1), (.2, .0, .035)]
    # ...and coiled flat round its foot, outward.
    turns = 2.6
    for k in range(1, int(turns * 16) + 1):
        t = k / 16
        a = t * math.tau
        r = .21 + .045 * t
        path.append((math.cos(a) * r, math.sin(a) * r, .035 + .008 * math.sin(a * 3)))
    sweep('mooring_rope', path, .022, 'rope', 5)


# The mooring stone stands this high, the hole for the rope bored through it this far up.
STONE_HEIGHT = .56
STONE_HOLE = .37


def smoothed(points, passes=2):
    """A path with its corners cut, twice over, so a rope swept along it bends and does not kink."""
    points = [Vector(p) for p in points]
    for _ in range(passes):
        cut = [points[0]]
        for p, q in zip(points, points[1:]):
            cut += [p.lerp(q, .25), p.lerp(q, .75)]
        points = cut + [points[-1]]
    return points


def harbor_bollard():
    """A mooring stone of the harbour: a squat block of basalt with a hole bored through it,
    a boat's line run out through it toward the water, round its back and coiled at its foot."""
    rough = lambda a, k: .016 * math.sin(a * 2 + k * 1.3) + .01 * math.sin(a * 5 + k)
    # Squared off but not sharp: six sides, a little wider at the foot, the top rounded over.
    lathe('mooring_stone', [(0, .27, .23), (.3, .26, .22), (STONE_HEIGHT - .07, .23, .2),
                            (STONE_HEIGHT, .15, .13)], 'stone', 6, smooth=False, wobble=rough)
    # The hole: its dark mouth on either face, where the rope goes in and out.
    for side in (-1, 1):
        mouth = [Vector((side * .262, math.cos(k * math.tau / 7) * .065, STONE_HOLE + math.sin(k * math.tau / 7) * .06))
                 for k in range(7)]
        mesh('mooring_hole', mouth, [tuple(range(7)) if side < 0 else tuple(reversed(range(7)))], 'basalt')
    # The line comes off a boat on the water (-X), through the stone, round its side and down
    # to a coil at its foot.
    path = [(-.62, .02, .12), (-.42, .01, .3), (-.27, 0, STONE_HOLE), (.27, 0, STONE_HOLE), (.34, .1, .3),
            (.32, .24, .12), (.24, .32, .04)]
    for k in range(1, 25):
        a = math.atan2(.32, .24) + k / 16 * math.tau
        r = .36 + .05 * k / 16
        path.append((math.cos(a) * r, math.sin(a) * r, .035))
    # Shaded round, so the rope bends where its path turns and does not show its corners.
    kit_common.smooth(sweep('mooring_line', smoothed(path[:8]) + path[8:], .027, 'rope', 5))


def oar():
    """An oar: a round loom tapering from a worn grip to the blade, a leather sleeve where it
    rides the thole, and a broad blade with a ridge down its middle, darker toward its tip where
    the lake has wetted it. Its loom lies along the first one's line, the grip where the rower's
    hands find it."""
    kit_common.smooth(beam('oar_grip', (0, .86, 0), (0, 1.1, 0), .031, 'tool_dark', 6, .95))
    kit_common.smooth(beam('oar_loom', (0, -1.1, 0), (0, .86, 0), .03, 'tool', 6, 1.2))
    lathe('oar_sleeve', [(.3, .041, .041), (.34, .043, .043), (.5, .043, .043), (.54, .04, .04)],
          'mat_binding', 6, smooth=True).rotation_euler = (-math.pi / 2, 0, 0)
    # The blade: its outline from the loom to the rounded tip, each half drawn up to the ridge.
    outline = [(-1.03, .035), (-1.12, .075), (-1.24, .1), (-1.4, .108), (-1.54, .1), (-1.62, .07),
               (-1.66, .0)]
    for k, ((y0, w0), (y1, w1)) in enumerate(zip(outline, outline[1:])):
        key = 'tool' if y1 > -1.36 else 'tool_dark'
        ridge0, ridge1 = (.017 if w0 else .006), (.017 if w1 else .006)
        for side in (-1, 1):
            for face in (-1, 1):
                quad = [(0, y0, face * ridge0), (0, y1, face * ridge1),
                        (side * w1, y1, face * .006), (side * w0, y0, face * .006)]
                if side * face < 0:
                    quad = quad[::-1]
                mesh('oar_blade', quad, [(0, 1, 2, 3)], key)


def channel_scoop():
    """The scoop for clearing silt from the channel: a shallow bowl carved from one piece of wood,
    its inside darker and a little wet silt left in it, on a long round handle set into its
    back. It lies where the first one's box did, its handle along the same line."""
    # The outside, rounded under; a flat lip; then the inside, darker, down to its floor.
    lathe('scoop_bowl', [(.01, .07, .1), (.04, .12, .17), (.09, .145, .205), (.12, .15, .215)],
          'tool', 7, smooth=True, cap_top=False)
    lathe('scoop_lip', [(.12, .15, .215), (.12, .128, .19)], 'tool', 7, smooth=False, cap_top=False,
          cap_bottom=False)
    # Its rings run from the lip down, so its faces look up out of the bowl; the last is its floor.
    lathe('scoop_inside', [(.12, .128, .19), (.07, .11, .16), (.035, .06, .09)], 'tool_dark', 7,
          smooth=True, cap_top=True, cap_bottom=False)
    # The silt left in it, wet and dark, lying toward the front where it was tipped.
    lathe('scoop_silt', [(.04, .07, .09), (.05, .05, .07), (.055, .0, .0)], 'net_ground', 6, smooth=True,
          cap_bottom=False, cap_top=False).location = (0, -.03, 0)
    kit_common.smooth(beam('scoop_handle', (0, .15, .1), (0, .72, .14), .022, 'tool', 5, .85))


def supply_rack():
    """A rack to keep things off the ground: four rough poles for legs, two rails lashed along
    them, a brace on each long side, and split poles laid across the rails for its top, each its
    own shade, lashed at the ends. Its top is where the first one's slats were, so what is set on
    it sits where it did."""
    rng = random.Random(6151)
    pole = lambda *a, **k: kit_common.smooth(beam(*a, **k))
    for x in (-.62, .62):
        for y in (-.29, .29):
            lean = (x * .06, y * .12)
            pole('rack_leg', (x + lean[0], y + lean[1], 0), (x, y, .655), .034, 'rack_pole', 6, .82)
            box('rack_lashing', (x, y, .58), (.085, .085, .06), 'rope')
    for y in (-.29, .29):
        pole('rack_rail', (-.74, y, .58 + rng.uniform(-.01, .01)), (.74, y, .58), .03, 'rack_pole', 6, .9)
        # A brace from one leg's foot up to the other's rail, so the rack does not rack.
        pole('rack_brace', (-.62, y, .12), (.6, y, .55), .022, 'rack_pole', 5, .9)
    x = -.68
    while x < .7:
        y0, y1 = -.36 - rng.uniform(0, .04), .36 + rng.uniform(0, .04)
        pole('rack_top', (x, y0, .635), (x + rng.uniform(-.015, .015), y1, .635), .031,
             'plank_light' if rng.random() < .5 else 'plank', 5, .92)
        x += .145 + rng.uniform(-.01, .01)


# The jetty's boards: their tops this high, the deck this wide and this long, as the first one's.
JETTY_TOP = .185
JETTY_HALF_WIDTH = .9
JETTY_HALF_LENGTH = 1.045


def landing_pier():
    """A low jetty, the boats moored beside its end toward +Y, as the lake lays it out: boards
    laid across two bearers with a gap between each, every board its own shade and nailed down
    at both bearers, on four rough piles darkened at their feet by the lake and driven down
    into its bed. A kerb pole is
    lashed along each side, and a line hitched round an outer pile hangs down to the water."""
    rng = random.Random(7307)
    pole = lambda *a, **k: kit_common.smooth(beam(*a, **k))
    # Two bearers along its length under the boards, showing between them and at the ends.
    for x in (-.6, .6):
        box('jetty_bearer', (x, 0, .07), (.11, 2.12, .11), 'jetty_beam')
    shades = ['jetty_board', 'jetty_board_light', 'jetty_board_dark']
    pitch = 2 * JETTY_HALF_LENGTH / 11
    for i in range(11):
        y = -JETTY_HALF_LENGTH + pitch * (i + .5)
        half = JETTY_HALF_WIDTH - rng.uniform(0, .07)
        shift = rng.uniform(-.03, .03)
        thick = .05
        board = box('jetty_board', (shift, y, JETTY_TOP - thick / 2), (2 * half, pitch - .018, thick),
                    shades[(i * 2 + rng.randrange(2)) % 3])
        board.rotation_euler.z = rng.uniform(-.012, .012)
        # A nail through the board into each bearer.
        for x in (-.6, .6):
            cx, cy = x + rng.uniform(-.01, .01), y + rng.uniform(-.03, .03)
            s = .013
            mesh('jetty_nail', [(cx - s, cy - s, JETTY_TOP + .002), (cx + s, cy - s, JETTY_TOP + .002),
                                (cx + s, cy + s, JETTY_TOP + .002), (cx - s, cy + s, JETTY_TOP + .002)],
                 [(0, 1, 2, 3)], 'jetty_nail')
    # The piles, each leaning its own way and black at the foot.
    for x in (-.83, .83):
        for y in (-.95, .95):
            top = .64 + rng.uniform(-.03, .03)
            lean = (rng.uniform(-.02, .02), rng.uniform(-.02, .02))
            turn = rng.uniform(0, 1)
            tube('jetty_pile_foot', (x - lean[0], y - lean[1], -.5), (x - lean[0] * .8, y - lean[1] * .8, .13),
                 .09, .088, 6, 'jetty_wet', turn=turn)
            beam('jetty_pile', (x - lean[0] * .8, y - lean[1] * .8, .13), (x + lean[0], y + lean[1], top),
                 .088, 'jetty_beam', 6, .85)
            # A band of rope binding the kerb to the pile.
            tube('jetty_lashing', (x, y, .185), (x, y, .265), .104, .1, 6, 'rope', turn=turn)
    # A kerb pole along each side, between the piles.
    for x in (-.86, .86):
        pole('jetty_kerb', (x, -.95, .225), (x + rng.uniform(-.01, .01), .95, .225), .042, 'jetty_beam', 6, .85)
    # A boat's line, hitched round an outer pile and hanging down to the water beside it.
    path = [(-.83 + math.cos(k * math.tau / 6 + 2.2) * .095, .95 + math.sin(k * math.tau / 6 + 2.2) * .095,
             .46 + .04 * k / 6) for k in range(9)]
    path += [(-1.0, 1.02, .36), (-1.09, 1.05, .14), (-1.14, 1.06, -.02)]
    kit_common.smooth(sweep('jetty_line', path, .02, 'rope', 4))


# The bier's poles lie this far either side of its middle and run this far each way: the
# bearers' hands close on them there. The pall is laced between them, its top this high, where
# the dead lies, and runs this far each way before it falls over the ends.
BIER_RAIL = .6
BIER_REACH = 1.65
BIER_TOP = .0425
BIER_HALF_WIDTH = .53
BIER_HALF_LENGTH = 1.17


def procession_frame():
    """The bier carried out of Nain: two long poles, their ends worn pale by the bearers' hands,
    five cross-poles lashed under them, and a pall of madder wool laced between them with a cord,
    pale bands woven across it near either end, falling in a fold over the end cross-poles."""
    rng = random.Random(4127)
    pole = lambda *a, **k: kit_common.smooth(beam(*a, **k))
    for x in (-BIER_RAIL, BIER_RAIL):
        pole('bier_rail', (x, -BIER_REACH, 0), (x + rng.uniform(-.008, .008), BIER_REACH, 0), .05, 'bier_pole', 7, .9)
        # The ends, where they are taken up, worn paler.
        for y in (-1, 1):
            tube('bier_grip', (x, y * (BIER_REACH - .3), 0), (x, y * (BIER_REACH - .01), 0), .051, .047, 7,
                 'bier_pole_worn')
    for y in (-1.1, -.55, 0, .55, 1.1):
        pole('bier_cross', (-.68, y + rng.uniform(-.02, .02), -.055), (.68, y, -.055), .042, 'bier_pole', 6, .9)
        # Lashed to each pole with a few turns of cord.
        for x in (-BIER_RAIL, BIER_RAIL):
            tube('bier_lashing', (x, y - .045, 0), (x, y + .045, 0), .057, .057, 7, 'rope')
    # The pall: its top where the first linen's was, drawn with its edge a little under its middle.
    w, l = BIER_HALF_WIDTH, BIER_HALF_LENGTH
    top = BIER_TOP
    box('bier_bed', (0, 0, top - .0275), (2 * w, 2 * l, .055), 'bier_pall')
    # Pale bands woven across it near both ends.
    for y in (-.98, -.9, .9, .98):
        box('bier_band', (0, y, top + .001), (2 * w + .004, .035, .004), 'bier_band')
    # At each end it falls over the last cross-pole in a soft fold, its hem uneven.
    for side in (-1, 1):
        across = 7
        rows = [(l, top), (l + .07, top - .03), (l + .1, top - .1), (l + .1, top - .19)]
        verts, faces = [], []
        for j, (y, z) in enumerate(rows):
            for i in range(across):
                x = -w + 2 * w * i / (across - 1)
                drop = (.025 * math.sin(i * 1.9 + side) if j == len(rows) - 1 else 0)
                verts.append((x, side * y, z + drop))
        for j in range(len(rows) - 1):
            for i in range(across - 1):
                a = j * across + i
                q = (a, a + 1, a + 1 + across, a + across)
                faces.append(q if side > 0 else tuple(reversed(q)))
        mesh('bier_fall', verts, faces, 'bier_pall_fold')
    # A cord laces its edges to the poles, over and under.
    for x in (-1, 1):
        for k in range(7):
            y = -.98 + k * .31
            tube('bier_lace', (x * w, y, top - .01), (x * (BIER_RAIL - .02), y + .1, .045), .013, .013, 4, 'rope')


# The cushion's reach and height, as the first one's: the sleeper's head rests on its top.
CUSHION_HALF = (.33, .25)
CUSHION_HEIGHT = .18


def boat_cushion():
    """The cushion in the stern of a boat: two leather faces sewn together round a piped seam and
    stuffed full, so they bulge and round over to the seam, a pinched ear at each corner, and the
    top worn paler where a head has lain on it."""
    hx, hy = CUSHION_HALF
    square = lambda a, k: (abs(math.cos(a)) ** 5 + abs(math.sin(a)) ** 5) ** -.2 - 1
    seam = CUSHION_HEIGHT * .48
    # The lower face, bulging out to the seam, and the upper over it, its crown worn.
    kit_common.smooth(lathe('cushion_under', [(0, hx * .8, hy * .78), (seam * .45, hx * .95, hy * .94),
                                              (seam, hx, hy)], 'cushion_leather', 16, smooth=False,
                            cap_top=False, wobble=square))
    kit_common.smooth(lathe('cushion_over', [(seam, hx, hy), (seam + .045, hx * .95, hy * .93),
                                             (CUSHION_HEIGHT - .02, hx * .76, hy * .72)],
                            'cushion_leather', 16, smooth=False, cap_top=False, cap_bottom=False, wobble=square))
    kit_common.smooth(lathe('cushion_crown', [(CUSHION_HEIGHT - .02, hx * .76, hy * .72),
                                              (CUSHION_HEIGHT, hx * .5, hy * .44)],
                            'cushion_worn', 16, smooth=False, cap_bottom=False, wobble=square))
    # The piping round the seam.
    ring = []
    for k in range(25):
        a = k * math.tau / 24
        r = 1 + square(a, 0)
        ring.append((math.cos(a) * hx * r * 1.01, math.sin(a) * hy * r * 1.01, seam))
    kit_common.smooth(sweep('cushion_piping', ring, .012, 'cushion_seam', 4))
    # A pinched ear at each corner, where the seam's ends are gathered.
    for sx in (-1, 1):
        for sy in (-1, 1):
            a = math.atan2(sy, sx)
            r = (1 + square(a, 0)) * 1.01
            corner = Vector((math.cos(a) * hx * r, math.sin(a) * hy * r, seam))
            out = Vector((sx * hx, sy * hy, .02)).normalized()
            beam('cushion_ear', corner - out * .01, corner + out * .05, .022, 'cushion_seam', 4, .3)


# The low stone keeps the first one's reach and height, the thread caught on its near edge.
CLUE_RINGS = [(-.02, .29, .19, 0), (.06, .31, .21, 0), (.15, .27, .18, 1), (.2, .19, .12, 1)]


def clue_wobble(a, k):
    """The stone's rough outline, the same at every height so its faces run true up its sides."""
    return .07 * math.sin(3 * a + 1.1) + .045 * math.sin(5 * a + .3)


def thread_clue():
    """The low stone beside the water point in the lanes, a block of limestone worn round and
    darker where it is bedded, and a short length of deep blue thread caught on its near edge:
    lying across its top, snagged over the edge, hanging down its side and trailing on the
    ground, its end frayed into two."""
    rings = [(z, rx, ry) for z, rx, ry, _ in CLUE_RINGS]
    lathe('clue_stone_foot', rings[:2], 'clue_stone_foot', 9, smooth=False, cap_top=False, wobble=clue_wobble)
    lathe('clue_stone', rings[1:], 'clue_stone', 9, smooth=False, cap_bottom=False, wobble=clue_wobble)

    def on(a, z, rx, ry, out=.012):
        k = 1 + clue_wobble(a, 0)
        return (math.cos(a) * (rx * k + out), math.sin(a) * (ry * k + out), z)

    # Its near edge, toward the camera where the lanes set it, is at +Y.
    a = 1.75
    path = [(-.06, -.02, .205), (0, .04, .206), on(a, .204, .17, .1), on(a, .19, .2, .125), on(a, .15, .27, .18),
            on(a, .09, .3, .205), on(a, .02, .3, .2), on(a - .12, -.005, .36, .26, 0), (-.02, .36, .006)]
    kit_common.smooth(sweep('blue_thread', smoothed(path, 1), .013, 'mend_blue', 5))
    end = Vector((-.02, .36, .006))
    for turn in (-.5, .4):
        tip = end + Vector((math.sin(turn) * .07, math.cos(turn) * .07, 0))
        sweep('blue_thread_end', [end, end.lerp(tip, .5) + Vector((0, 0, .004)), tip], .008, 'mend_blue', 4)


def timber(name, x0, x1, half_w, half_h, z, chamfer, rng, stations=4, faces=('brace_wood', 'brace_wood_shade'),
           end='brace_end'):
    """A length of timber squared with the adze along X: its long edges chamfered, its faces
    a little wavy where each stroke took off a chip, its sides a shade from its top, and its
    ends cut square, showing the darker end grain."""
    hw, hh, c = half_w, half_h, chamfer
    profile = [(hw, -hh + c), (hw, hh - c), (hw - c, hh), (-hw + c, hh), (-hw, hh - c), (-hw, -hh + c),
               (-hw + c, -hh), (hw - c, -hh)]
    rings = []
    for k in range(stations + 1):
        x = x0 + (x1 - x0) * k / stations
        wob = 0 if k in (0, stations) else 1
        rings.append([(x, y + wob * rng.uniform(-.004, .004), z + zz + wob * rng.uniform(-.003, .003))
                      for y, zz in profile])
    n = len(profile)
    shade = {0: 1, 1: 0, 2: 0, 3: 0, 4: 1, 5: 1, 6: 1, 7: 1}
    for f in range(n):
        verts, quads = [], []
        for k in range(stations):
            a, b = rings[k][f], rings[k][(f + 1) % n]
            c2, d = rings[k + 1][(f + 1) % n], rings[k + 1][f]
            base = len(verts)
            verts += [a, b, c2, d]
            quads.append((base, base + 1, base + 2, base + 3))
        mesh(name, verts, quads, faces[shade[f]])
    mesh(name + '_end', list(reversed(rings[0])), [tuple(range(n))], end)
    mesh(name + '_end', rings[-1], [tuple(range(n))], end)


def wood_brace():
    """A spare brace for a bench, of oak adzed square: a tenon cut at one end to fit the leg,
    a peg hole bored through near it, and at the other end a cleat pegged on top to bear under
    the seat."""
    rng = random.Random(2203)
    timber('brace_beam', -.33, .425, .075, .05, .055, .014, rng)
    # The tenon: narrower and thinner, its shoulder square to the beam.
    timber('brace_tenon', -.425, -.33, .045, .032, .055, .006, rng, stations=1)
    # The peg hole, bored down through the beam near the tenon.
    hole = [(-.25 + math.cos(k * math.tau / 7) * .017, math.sin(k * math.tau / 7) * .017, .1095) for k in range(7)]
    mesh('brace_peg_hole', hole, [tuple(range(7))], 'crate_dark')
    # The cleat across the far end, pegged down with two pegs.
    timber('brace_cleat', .26, .42, .11, .045, .145 - .045, .012, rng, stations=2)
    for y in (-.055, .055):
        peg = [(.34 + math.cos(k * math.tau / 6) * .014, y + math.sin(k * math.tau / 6) * .014, .1495)
               for k in range(6)]
        mesh('brace_peg', peg, [tuple(range(6))], 'brace_end')


def cart_handle():
    """The handle of the lanes' handcart, borrowed from the bakehouse: two shafts of ash tapering
    to the grip, a crossbar between them there, worn pale in its middle where it is pulled, a
    thinner stretcher lashed across nearer the cart, and squared ends bound with iron, a peg
    hole through each, where they fit the cart's bed."""
    rng = random.Random(4411)
    pole = lambda *a, **k: kit_common.smooth(beam(*a, **k))
    for x in (-.34, .34):
        pole('handle_shaft', (x, .52, 0), (x + rng.uniform(-.006, .006), -.66, 0), .044, 'cart_ash', 7, .88)
        box('handle_end', (x, .6, 0), (.074, .17, .074), 'cart_ash_shade')
        tube('handle_iron', (x, .53, 0), (x, .575, 0), .051, .051, 7, 'cart_iron')
        hole = [(x + math.cos(k * math.tau / 6) * .014, .63 + math.sin(k * math.tau / 6) * .014, .0375)
                for k in range(6)]
        mesh('handle_peg_hole', hole, [tuple(range(6))], 'crate_dark')
        # Rope bound round each shaft where the stretcher crosses it.
        tube('handle_lashing', (x, .27, 0), (x, .33, 0), .046, .046, 7, 'rope')
    pole('handle_grip', (-.39, -.64, 0), (.39, -.64, 0), .04, 'cart_ash', 7, 1)
    tube('handle_grip_worn', (-.2, -.64, 0), (.2, -.64, 0), .0415, .0415, 7, 'cart_worn')
    pole('handle_stretcher', (-.36, .3, -.006), (.36, .3, -.006), .024, 'cart_ash_shade', 6, 1)


# The handcart stands across the lanes' passage and is set aside beside the wall once its handle
# is fitted: its bed runs along y, front (where the handle fits) toward -y, within CART_REACH of
# its middle along y and CART_WIDTH across x, so the place laid for it still holds it.
CART_REACH = .95
CART_WIDTH = .8
CART_WHEEL = .4


def cart_wheel(x, rng):
    """A cart wheel: a rim of twelve felloes, six spokes and a hub, its axle along x."""
    rim, inner, half = CART_WHEEL, CART_WHEEL - .065, .035
    n = 12
    verts, faces = [], []
    for k in range(n):
        a = k * math.tau / n + rng.uniform(-.01, .01)
        for r in (rim, inner):
            for dx in (-half, half):
                verts.append((x + dx, math.cos(a) * r, CART_WHEEL + math.sin(a) * r))
    for k in range(n):
        o, q = 4 * k, 4 * ((k + 1) % n)
        faces += [(q, q + 1, o + 1, o), (o + 3, q + 3, q + 2, o + 2), (o + 2, q + 2, q, o),
                  (q + 1, q + 3, o + 3, o + 1)]
    mesh('cart_wheel_rim', verts, faces, 'cart_wheel')
    for k in range(6):
        a = k * math.tau / 6 + .26
        beam('cart_wheel_spoke', (x, math.cos(a) * .07, CART_WHEEL + math.sin(a) * .07),
             (x, math.cos(a) * (inner + .01), CART_WHEEL + math.sin(a) * (inner + .01)), .03, 'cart_spoke', 5, .8)
    hub = kit_common.cone('cart_wheel_hub', (x, 0, CART_WHEEL), .085, .07, .2, 'brace_wood_shade', 8)
    hub.rotation_euler = (0, math.pi / 2, 0)
    cap = kit_common.cone('cart_wheel_pin', (x + math.copysign(.11, x), 0, CART_WHEEL), .035, .03, .04,
                          'cart_iron', 6)
    cap.rotation_euler = (0, math.pi / 2, 0)


def handcart():
    """A two-wheeled handcart with its handle taken off: a bed of planks on two long bearers, low
    plank sides held by stakes, an axle under the middle on spoked wheels, and the bearers' front
    ends bound with iron and pierced, the sockets the borrowed handle's shafts fit. Without its
    handle it rests level on a pair of short legs at the front."""
    rng = random.Random(6203)
    bed_top, half_x, back = .64, .46, .8
    front = -.8
    # Two bearers under the bed, running on forward past it as the handle's sockets.
    for x in (-.34, .34):
        box('cart_bearer', (x, (back + front - .12) / 2, bed_top - .09), (.08, back - front + .12, .1), 'brace_wood_shade',
            .01)
        box('cart_socket', (x, front - .06, bed_top - .09), (.1, .1, .12), 'cart_iron', .008)
        hole = [(x + math.cos(k * math.tau / 6) * .016, front - .06 + math.sin(k * math.tau / 6) * .016,
                 bed_top - .028) for k in range(6)]
        mesh('cart_socket_hole', hole, [tuple(range(6))], 'crate_dark')
        # The legs it rests on while the handle is away, splayed a little forward.
        beam('cart_leg', (x, front + .1, bed_top - .14), (x * 1.08, front + .04, 0), .03, 'brace_wood_shade', 5, .85)
    # The bed: five planks laid lengthwise, each its own shade and a little uneven at the ends.
    planks = 5
    for k in range(planks):
        x0 = -half_x + 2 * half_x * k / planks
        x1 = x0 + 2 * half_x / planks - .012
        box('cart_plank', ((x0 + x1) / 2, (back + front) / 2 + rng.uniform(-.015, .015), bed_top - .025),
            (x1 - x0, back - front + rng.uniform(-.02, .01), .05), 'cart_ash' if k % 2 else 'brace_wood', .004)
    # Low sides of two boards each, and a lower board at either end.
    for side in (-1, 1):
        x = side * (half_x + .02)
        for z, mat in ((bed_top + .07, 'cart_ash_shade'), (bed_top + .2, 'cart_ash')):
            box('cart_side_board', (x, (back + front) / 2, z), (.035, back - front, .11), mat, .006)
        for y in (front + .06, 0, back - .06):
            box('cart_stake', (x + side * .03, y, bed_top + .1), (.045, .055, .36), 'brace_wood_shade', .006)
    for y, height in ((front + .015, .11), (back - .015, .11)):
        box('cart_end_board', (0, y, bed_top + .07), (2 * half_x, .03, height), 'cart_ash_shade', .006)
    # The axle and its wheels.
    beam('cart_axle', (-CART_WIDTH + .1, 0, CART_WHEEL), (CART_WIDTH - .1, 0, CART_WHEEL), .035, 'brace_end', 6, 1)
    for x in (-CART_WIDTH + .19, CART_WIDTH - .19):
        cart_wheel(x, rng)
        # Blocks between bed and axle.
        box('cart_axle_block', (x * .55, 0, (CART_WHEEL + bed_top - .14) / 2), (.08, .14, bed_top - .14 - CART_WHEEL + .04),
            'brace_wood_shade')


# The mat the paralysed man is let down on: its poles where the first one's were, and its corners
# where the scene ties the ropes, (+-.5, +-1).
PALLET_POLE = .5
PALLET_REACH = 1.12
PALLET_TOP = .075


def mat_flat():
    """The mat a paralysed man was carried on and let down through the roof: split reed strips
    the length of the mat, each its own shade and creased along its middle, a red band woven
    across near either end, bound along its sides to two poles with cord, and the poles knotted
    round at the four corners where the ropes take them."""
    rng = random.Random(3307)
    pole = lambda *a, **k: kit_common.smooth(beam(*a, **k))
    for x in (-PALLET_POLE, PALLET_POLE):
        pole('pallet_pole', (x, -PALLET_REACH, .06), (x + rng.uniform(-.006, .006), PALLET_REACH, .06), .035,
             'rack_pole', 7, .9)
    half_x, half_y, top = .46, 1.0, PALLET_TOP
    rows = 10
    bands = (-.84, .84)
    band_half = .03
    cuts = [(-half_y, bands[0] - band_half), (bands[0] + band_half, bands[1] - band_half),
            (bands[1] + band_half, half_y)]
    strips = {'mat_reed': [], 'mat_reed_pale': []}
    for r in range(rows):
        x0 = -half_x + 2 * half_x * r / rows
        x1 = -half_x + 2 * half_x * (r + 1) / rows
        ridge = (x0 + x1) / 2
        crest = top + rng.uniform(.003, .006)
        material = 'mat_reed_pale' if rng.random() < .6 else 'mat_reed'
        for y0, y1 in cuts:
            strips[material] += [[(x0, y0, top), (ridge, y0, crest), (ridge, y1, crest), (x0, y1, top)],
                                 [(ridge, y0, crest), (x1, y0, top), (x1, y1, top), (ridge, y1, crest)]]
    for material, quads in strips.items():
        verts = [v for q in quads for v in q]
        mesh('pallet_weave', verts, [tuple(range(i * 4, i * 4 + 4)) for i in range(len(quads))], material)
    verts = []
    for at in bands:
        verts += [(-half_x, at - band_half, top + .004), (half_x, at - band_half, top + .004),
                  (half_x, at + band_half, top + .004), (-half_x, at + band_half, top + .004)]
    mesh('pallet_band', verts, [(0, 1, 2, 3), (4, 5, 6, 7)], 'mat_dye')
    # The ends bound with a darker strip of reed, turned down over the edge.
    for side in (-1, 1):
        y = side * half_y
        verts = [(-half_x, y - side * .04, top + .006), (half_x, y - side * .04, top + .006),
                 (half_x, y, top + .006), (-half_x, y, top + .006), (-half_x, y, top - .03), (half_x, y, top - .03)]
        faces = [(0, 1, 2, 3), (3, 2, 5, 4)]
        mesh('pallet_binding', verts, faces if side > 0 else [f[::-1] for f in faces], 'mat_binding')
    # Cord lashing the mat's sides to the poles, and a knot round each pole at the corners.
    for x in (-PALLET_POLE, PALLET_POLE):
        for y in (-.6, -.2, .2, .6):
            tube('pallet_lashing', (x, y - .025, .06), (x, y + .025, .06), .041, .041, 6, 'rope')
        for y in (-1.0, 1.0):
            tube('pallet_knot', (x, y - .04, .06), (x, y + .04, .06), .05, .05, 6, 'rope')


def thrown(name, profile, bands, sides, turn=0.0):
    """A pot thrown on the wheel: a profile of (height, radius) turned round, painted in bands of
    (from, to, material), open at the mouth over a dark hollow."""
    for lo, hi, material in bands:
        rings = [(z, r, r) for z, r in profile if lo <= z <= hi]
        lathe(name, rings, material, sides, smooth=False, cap_top=False, cap_bottom=lo > 0)\
            .rotation_euler.z = turn
    z, r = profile[-2]
    lathe(name + '_mouth', [(z - .01, r * .85, r * .85)], 'crate_dark', sides, smooth=False,
          cap_bottom=False).rotation_euler.z = turn


def jug():
    """A water jug: a round belly, a narrow neck and a lip, a handle from shoulder to neck, a band
    painted round its shoulder."""
    # It stands on the first jug's foot, ten-sided and turned as that was: the hand that carries
    # it, and the walk of whoever carries it, were fitted to that.
    profile = [(0, .18), (.04, .2), (.14, .222), (.26, .23), (.31, .22), (.36, .195), (.44, .13), (.5, .085),
               (.56, .078), (.6, .1), (.625, .092)]
    thrown('jug', profile, [(0, .31, 'ware'), (.31, .36, 'ware_dark'), (.36, .625, 'ware')], 10, math.pi / 10)
    # Both its ends are in the clay: the lower one stopped short of the shoulder.
    sweep('jug_handle', [(.15, 0, .37), (.29, 0, .45), (.3, 0, .52), (.24, 0, .565), (.06, 0, .56)], .03, 'ware', 5)


def amphora():
    """A storage jar on a small foot: a deep belly, a sloping shoulder, a neck with a rolled rim,
    two handles from shoulder to neck, bands painted round its belly and shoulder. It reaches no
    further than the first, whose footprint in the lanes is fitted to it."""
    profile = [(0, .1), (.06, .12), (.12, .17), (.3, .27), (.44, .305), (.5, .31), (.56, .305), (.62, .29),
               (.68, .26), (.74, .2), (.8, .135), (.88, .12), (.95, .13), (.98, .155), (1.0, .14)]
    thrown('amphora', profile, [(0, .44, 'ware'), (.44, .5, 'ware_dark'), (.5, .68, 'ware'), (.68, .74, 'ware_pale'),
                                (.74, 1.0, 'ware')], 12)
    for side in (-1, 1):
        sweep('amphora_handle', [(side * .225, 0, .67), (side * .275, 0, .8), (side * .235, 0, .9), (side * .1, 0, .9)],
              .035, 'ware', 5)


def flat_loaf(at, turn, tilt=(0.0, 0.0)):
    """A round flat loaf: a darker crust round its side under a paler domed top."""
    for name, rings, material in (('bundle_loaf_crust', [(0, .1, .09), (.03, .108, .098)], 'loaf_crust'),
                                  ('bundle_loaf', [(.03, .108, .098), (.06, .085, .077), (.078, .035, .03)], 'loaf')):
        part = lathe(name, rings, material, 8, smooth=False, cap_bottom=False, cap_top=material == 'loaf')
        part.location = at
        part.rotation_euler = (tilt[0], tilt[1], turn)


def bread_bundle():
    """Loaves wrapped in cloth for the road: three round loaves on a linen cloth woven with a blue
    stripe, its sides gathered up round them and two corners knotted over the top to carry it by."""
    rng = random.Random(4421)
    # The cloth gathered up round the loaves, in folds, open over them.
    folds = lambda a, k: .06 * math.sin(4 * a + k * .6) if k else 0
    rings = [(0, .19, .15), (.05, .225, .175), (.085, .218, .17), (.105, .208, .163), (.135, .175, .135)]
    # A blue stripe is woven across it near the top, where it rounds over the loaves.
    for first, last, material in ((0, 2, 'sack'), (2, 3, 'cloth_blue'), (3, 4, 'sack')):
        lathe('bundle_cloth', rings[first:last + 1], material, 12, smooth=False, cap_top=False,
              cap_bottom=first == 0, wobble=lambda a, k, first=first: folds(a, k + first))
    lathe('bundle_cloth_inside', [(.135, .17, .13), (.07, .14, .1)], 'sack_shade', 12, smooth=False,
          cap_top=False, cap_bottom=False, wobble=lambda a, k: folds(a, 4 - k))
    # The loaves inside it, their domed tops showing.
    flat_loaf((-.085, .035, .06), .2, (.08, .16))
    flat_loaf((.088, .03, .058), -.4, (-.06, -.18))
    flat_loaf((0, -.055, .07), 1.1, (.2, 0))
    # Two corners drawn up from the sides and knotted over the loaves.
    for side in (-1, 1):
        beam('bundle_corner', (side * .2, .0, .11), (side * .035, 0, .225), .04, 'sack', 5, .45)
    ico_lump('bundle_knot', (0, 0, .225), (.045, .038, .03), 'sack_shade', rng)
    for side in (-1, 1):
        beam('bundle_knot_end', (side * .02, side * .012, .235), (side * .06, side * .05, .255), .02, 'sack', 4, .4)


def flank_fish(at, normal, heading, length, belly='fish_skin'):
    """A fish on its side, as it lies in a heap or pressed against the mesh of a net: its flank
    toward `normal`, dark along the back and silver below, a forked tail; `heading` turns it in
    that plane from level."""
    n = Vector(normal).normalized()
    level = Vector((0, 0, 1)).cross(n)
    level = level.normalized() if level.length > 1e-3 else Vector((1, 0, 0))
    up = n.cross(level)
    u = level * math.cos(heading) + up * math.sin(heading)
    v = n.cross(u)
    at, w = Vector(at), length * .2
    p = lambda x, y, lift=0.0: at + u * (x * length) + v * (y * w) + n * lift
    mid = p(0, 0, length * .07)
    rim = [p(.5, 0), p(.22, 1), p(-.18, .8), p(-.36, 0), p(-.18, -.8), p(.22, -1)]
    back = [(rim[k], rim[k + 1], mid) for k in range(3)]
    under = [(rim[k], rim[(k + 1) % 6], mid) for k in range(3, 6)]
    tail = [(rim[3], p(-.5, .95), p(-.43, 0)), (rim[3], p(-.43, 0), p(-.5, -.95))]
    for name, tris, material in (('fish_back', back + tail, 'fish_back'), ('fish', under, belly)):
        faces = [t if (t[1] - t[0]).cross(t[2] - t[0]).dot(n) > 0 else (t[0], t[2], t[1]) for t in tris]
        mesh(name, [x for t in faces for x in t], [(k * 3, k * 3 + 1, k * 3 + 2) for k in range(len(faces))],
             material)


def net_cords(name, rings, meridians, radius, offset, segments=8):
    """The cords of a hanging net: meridians from the rim down and rings round it, flat strips
    lying on the surface of revolution `radius(z)` given at the heights `rings`."""
    tris, width = [], .011
    turn = lambda a: Vector((math.cos(a), math.sin(a), 0))
    at = lambda a, z: turn(a) * (radius(z) + offset) + Vector((0, 0, z))
    heights = [rings[0] + (rings[-1] - rings[0]) * k / segments for k in range(segments + 1)]
    for m in range(meridians):
        a = m * math.tau / meridians
        side = Vector((-math.sin(a), math.cos(a), 0)) * width
        for z0, z1 in zip(heights, heights[1:]):
            p, q = at(a, z0), at(a, z1)
            tris += [(p - side, p + side, q + side), (p - side, q + side, q - side)]
    sides = meridians
    for z in rings[1:]:
        for k in range(sides):
            a, b = k * math.tau / sides, (k + 1) * math.tau / sides
            p, q = at(a, z), at(b, z)
            tris += [(p - Vector((0, 0, width)), q - Vector((0, 0, width)), q + Vector((0, 0, width))),
                     (p - Vector((0, 0, width)), q + Vector((0, 0, width)), p + Vector((0, 0, width)))]
    faces = []
    for t in tris:
        mid = sum(t, Vector()) / 3
        out = Vector((mid.x, mid.y, 0))
        normal = (t[1] - t[0]).cross(t[2] - t[0])
        t = t if normal.dot(out) >= 0 else (t[0], t[2], t[1])
        faces.append(t)
    mesh(name, [v for t in faces for v in t], [(k * 3, k * 3 + 1, k * 3 + 2) for k in range(len(faces))], 'rope')


def net_rim(radius, floats, rng, size=1.0):
    """The headrope round the mouth of a net, with its cork floats strung along it: `size`
    swells them, for a net lying in the water, where only their tops show."""
    sweep('net_headrope', [(math.cos(k * math.tau / 16) * radius, math.sin(k * math.tau / 16) * radius, 0)
                           for k in range(17)], .02, 'rope', 4)
    for k in range(floats):
        a = (k + .5) * math.tau / floats + rng.uniform(-.1, .1)
        cork = lathe('net_float', [(-.03 * size, .05 * size, .035 * size), (.04 * size, .05 * size, .035 * size),
                                  (.055 * size, .035 * size, .025 * size)], 'net_float', 6, smooth=False)
        cork.location = (math.cos(a) * radius, math.sin(a) * radius, 0)
        cork.rotation_euler = (0, 0, a)


def net_cast():
    """The net let down over the side: its rim held at the surface by cork floats, its mesh
    drawn down into the water to a point."""
    rng = random.Random(4801)
    radius = lambda z: 1.05 * (1 + z / .95 * .76)
    net_rim(1.05, 11, rng, 1.6)
    net_cords('net_cast_cords', [0, -.24, -.48, -.72, -.95], 14, radius, 0, 1)


def net_full():
    """The net hauled up heavy with fish: the catch bulging the mesh, silver backs pressed
    against it all round, the mouth heaped with more, held up by its headrope and floats."""
    rng = random.Random(4807)
    profile = [(-1.15, .04), (-1.08, .2), (-.92, .45), (-.62, .64), (-.3, .68), (0, .56)]

    def radius(z):
        for (z0, r0), (z1, r1) in zip(profile, profile[1:]):
            if z0 <= z <= z1:
                return r0 + (r1 - r0) * (z - z0) / (z1 - z0)
        return profile[-1][1]

    # The catch filling the net: a dark wet mass of fish behind the mesh, heaped over the mouth.
    rings = [(z, r - .02) for z, r in profile] + [(.08, .4), (.14, .15)]
    sides = 12
    swell = lambda k, z: 1 + .04 * math.sin(3 * (k % sides) + z * 7)
    point = lambda k, z, r: Vector((math.cos(k * math.tau / sides) * r * swell(k, z),
                                    math.sin(k * math.tau / sides) * r * swell(k, z), z))
    verts, faces = [], []
    top = Vector((0, 0, .17))
    for (z0, r0), (z1, r1) in zip(rings, rings[1:] + [(.17, 0)]):
        for k in range(sides):
            poly = ([point(k, z0, r0), point(k + 1, z0, r0), point(k + 1, z1, r1), point(k, z1, r1)]
                    if r1 else [point(k, z0, r0), point(k + 1, z0, r0), top])
            faces.append(tuple(range(len(verts), len(verts) + len(poly))))
            verts += poly
    mesh('net_catch', verts, faces, 'catch')
    # Silver fish pressed flat against the mesh all round, every one of them a fish: dark backs,
    # silver flanks, heads every way, standing out against the dark of the catch behind them.
    for row, z in enumerate((-.95, -.78, -.6, -.42, -.25, -.08)):
        count = (4, 7, 9, 10, 10, 9)[row]
        for i in range(count):
            a = (i + .5 * (row % 2)) * math.tau / count + rng.uniform(-.15, .15)
            out = Vector((math.cos(a), math.sin(a), 0))
            # The bulge of the net leans its fish outward and down below the waist.
            slope = (radius(z + .05) - radius(z - .05)) / .1
            flank_fish(out * (radius(z) - .012) + Vector((0, 0, z)), out - Vector((0, 0, slope)),
                       rng.uniform(-.5, .5) + (math.pi if (i + row) % 2 else 0), .34 + rng.uniform(-.03, .04),
                       'fish_belly' if (i + row) % 3 == 0 else 'fish_skin')
    # Whole fish heaped over the mouth of the net, lying on their sides.
    dome = lambda r: .14 if r < .15 else .14 - .06 * (r - .15) / .25 if r < .4 else .08 * (1 - (r - .4) / .16)
    for i in range(15):
        a, r = i * 2.4, .04 + .4 * ((i * 4) % 15) / 15
        tilt = Vector((math.cos(a), math.sin(a), 0)) * (.3 if r > .3 else .1)
        flank_fish((math.cos(a) * r, math.sin(a) * r, dome(r) + .01 + .003 * i), Vector((0, 0, 1)) + tilt,
                   a + 1.2 + rng.uniform(-.4, .4), .34 + rng.uniform(-.03, .04),
                   'fish_belly' if i % 3 == 0 else 'fish_skin')
    # Tails caught through the mesh, flicking out of its sides.
    for i in range(8):
        a = i * math.tau / 8 + rng.uniform(-.2, .2)
        z = -.25 - .55 * ((i * 3) % 8) / 8
        out = Vector((math.cos(a), math.sin(a), 0))
        root = out * (radius(z) - .02) + Vector((0, 0, z))
        across = Vector((-out.y, out.x, 0)) * .055
        tip = root + out * .11 + Vector((0, 0, rng.uniform(-.04, .04)))
        fork = [tip + across + Vector((0, 0, .03)), tip - across - Vector((0, 0, .03))]
        tri = [root, fork[0], fork[1]]
        mesh('net_tail', tri, [(0, 1, 2)], 'fish_back')
    net_rim(.62, 6, rng)
    net_cords('net_full_cords', [0, -.3, -.6, -.9, -1.12], 12, radius, .03, 5)


# The drying rack's pole lies this high, and its posts stand this far either side.
RACK_POLE = 1.7
RACK_POST = 1.05


def hung_net(side, drop, rows, across, mended=None, top=RACK_POLE, half=.94, behind=0.0, hole=None):
    """One face of a net hung over a pole `top` high: diamond mesh falling from the pole on
    `side`, `half` as wide either side of the middle, its foot `drop` below the pole and uneven,
    folded a little as it hangs. Cords inside `mended`, a centre and radius in the net's own
    (u, v), are new and paler; inside `hole`, they are torn away. The game draws both faces of
    every model, so each cord is a single flat strip."""
    def at(u, v):
        hem = drop * (1 + .07 * math.sin(u * 4.3 + side) + .04 * math.sin(u * 11))
        fold = .028 * math.sin(u * 7.5 + v * 2.2 + side) + .012 * math.sin(u * 19)
        return Vector((u * half * (1 - .05 * v), behind + side * (.04 + .07 * v + fold), top - .03 - v * hem))
    cords = {'rope': [], 'net_mended': []}
    inside = lambda mid, patch: patch and math.hypot((mid[0] - patch[0]) * 1.6 * half / .94, mid[1] - patch[1]) < patch[2]
    def cord(a, b, width=.011):
        p, q = at(*a), at(*b)
        mid = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
        if inside(mid, hole):
            return
        key = 'net_mended' if inside(mid, mended) else 'rope'
        out = Vector((0, side, 0))
        wide = (q - p).cross(out).normalized() * width
        cords[key] += [(p - wide, p + wide, q + wide), (p - wide, q + wide, q - wide)]
    step = 2 / across
    for j in range(rows):
        v0, v1 = j / rows, (j + 1) / rows
        for i in range(across + 1):
            u = -1 + (i + .5 * (j % 2)) * step
            for du in (-.5, .5):
                a, b = (max(-1, min(1, u)), v0), (max(-1, min(1, u + du * step)), v1)
                if abs(a[0]) < 1 or abs(b[0]) < 1:
                    cord(a, b)
    # The selvedges down each side and the footrope along the bottom.
    for edge in (-1, 1):
        for j in range(rows):
            cord((edge, j / rows), (edge, (j + 1) / rows), .014)
    for i in range(across):
        cord((-1 + i * step, 1), (-1 + (i + 1) * step, 1), .016)
    for key, tris in cords.items():
        if not tris:
            continue
        faces = []
        for t in tris:
            n = (t[1] - t[0]).cross(t[2] - t[0])
            faces.append(t if n.y * side >= 0 else (t[0], t[2], t[1]))
        mesh('net_cord', [x for t in faces for x in t], [(k * 3, k * 3 + 1, k * 3 + 2) for k in range(len(faces))], key)
    return at


# The net bench's top is as high as the first one's, where Eliab's hands work on it.
NET_BENCH_TOP = .7525


def net_workbench():
    """Eliab's bench for mending nets: a planked top on splayed trestles, a frame behind it with
    a torn net hung from its rail, the hole half mended in pale new cord, the net's foot heaped
    on the bench, and his needle, twine and a few floats left out in front."""
    rng = random.Random(5209)
    top, thick = NET_BENCH_TOP, .065
    # Three planks, each its own shade, worn smooth along the front where the work is done.
    for k, y in enumerate((-.24, 0, .24)):
        box('bench_plank', (rng.uniform(-.015, .015), y, top - thick / 2), (1.38 + rng.uniform(-.03, .02), .23, thick),
            'plank_light' if k != 1 else 'plank')
    for x in (-.58, .58):
        for y in (-.24, .24):
            beam('bench_leg', (x * 1.07, y * 1.15, 0), (x, y, top - thick), .04, 'frame', 5, .9)
        box('bench_stretcher', (x, 0, .2), (.05, .48, .05), 'frame')
    # The mending frame: two posts at the back of the bench and a rail across them.
    for x in (-.66, .66):
        beam('frame_post', (x, .29, top - thick), (x, .29, 1.5), .032, 'rack_pole', 5, .9)
    beam('frame_rail', (-.7, .29, 1.49), (.7, .3, 1.485), .035, 'rack_pole', 6, .95)
    # The net hangs from the rail to the bench, torn and half mended where Eliab works.
    hung_net(-1, .66, 6, 10, mended=(.25, .45, .3), top=1.49, half=.6, behind=.29, hole=(.25, .45, .16))
    # Its foot gathered along the back of the bench in a soft fold, the mesh crossing over it.
    fold_y, fold_top = .15, top + .06
    pillow('bench_net_fold', top, fold_top, .62, .11, 'net_ground', 12).location.y = fold_y
    cords = []
    for sense in (-1, 1):
        for k in range(13):
            c = -.52 + k * .0867
            a = Vector((c - sense * .05, fold_y - .065, fold_top + .004))
            b = Vector((c + sense * .05, fold_y + .065, fold_top + .004))
            across = (b - a).cross(Vector((0, 0, 1))).normalized() * .006
            corners = [a - across, a + across, b + across, b - across]
            cords += [facing_up(*corners[:3]), facing_up(corners[0], corners[2], corners[3])]
    mesh('bench_net_cords', [v for t in cords for v in t], [(k * 3, k * 3 + 1, k * 3 + 2) for k in range(len(cords))],
         'rope')
    # In front: the netting needle, a ball of new twine and three floats waiting to go back on.
    beam('bench_needle', (.05, -.2, top + .01), (.24, -.15, top + .01), .011, 'ware_pale', 4, .6)
    ico_lump('bench_twine', (.38, -.18, top + .04), (.05, .05, .042), 'net_mended', rng)
    sweep('bench_twine_end', [(.34, -.2, top + .03), (.3, -.19, top + .006), (.24, -.15, top + .012)], .008,
          'net_mended', 3)
    for k in range(3):
        cork = lathe('net_float', [(-.028, .045, .032), (.03, .045, .032)], 'net_float', 6, smooth=False)
        cork.rotation_euler = (math.pi / 2, 0, .4 + k * .7)
        cork.location = (-.42 + k * .1, -.2 + (k % 2) * .06, top + .034)


# The reed screen's posts stand this far either side of its middle; its reeds reach this high.
SCREEN_POST = .75
SCREEN_HEIGHT = 1.65


def reed_screen():
    """A screen against the wind, carried out to a resting place and stood up: reeds cut at the
    shore set side by side, their tops left ragged, twined together in two rows of cord, lashed
    to two poles on crossed feet. A woven teal band along the top and two unequal ochre knots
    are on the face toward the seat, so which way it faces shows even from the side."""
    rng = random.Random(5231)
    # The reeds: each a flat strip, its own shade and its own height, leaning a little either
    # way, its top cut on the slant. The game draws both faces, so one strip shows from both sides.
    reeds = {'reed_cut': [], 'reed_cut_pale': [], 'mat_reed_pale': []}
    count = 40
    for k in range(count):
        x = -.72 + k * 1.44 / (count - 1) + rng.uniform(-.005, .005)
        tip = SCREEN_HEIGHT - .1 - rng.uniform(0, .1) - (.06 if k % 5 == 2 else 0)
        lean, w = rng.uniform(-.02, .02), .016 + rng.uniform(0, .004)
        y = .01 * ((k % 2) * 2 - 1)
        slant = rng.choice((-1, 1)) * .008
        quad = (Vector((x - w, y, .06)), Vector((x + w, y, .06)), Vector((x + lean + w * .7, y, tip + slant)),
                Vector((x + lean - w * .7, y, tip - slant)))
        reeds[rng.choice(('reed_cut', 'reed_cut_pale', 'reed_cut_pale', 'mat_reed_pale'))].append(quad)
    for key, quads in reeds.items():
        mesh('screen_reed', [v for q in quads for v in q], [tuple(range(k * 4, k * 4 + 4)) for k in range(len(quads))], key)
    # Two rows of twining: a flat cord passing in front of one reed and behind the next.
    for z in (.32, 1.28):
        verts, faces = [], []
        for k in range(17):
            x = -.78 + k * .0975
            y = .028 * (1 if k % 2 else -1)
            h = z + .004 * math.sin(k * 1.3)
            verts += [Vector((x, y, h - .016)), Vector((x, y, h + .016))]
            if k:
                faces.append((2 * k - 2, 2 * k, 2 * k + 1, 2 * k - 1))
        mesh('screen_twining', verts, faces, 'mat_binding')
    # The poles it is lashed to, standing on crossed feet.
    for x in (-SCREEN_POST, SCREEN_POST):
        beam('screen_pole', (x, 0, 0), (x + rng.uniform(-.015, .015), 0, SCREEN_HEIGHT), .036, 'rack_pole', 5, .85)
        beam('screen_foot', (x - .03, -.27, .035), (x + .03, .27, .035), .035, 'rack_pole', 4, .95)
        for z in (.32, 1.28):
            lathe('screen_lashing', [(z - .03, .048, .048), (z + .03, .048, .048)], 'mat_binding', 5, smooth=False,
                  cap_top=False, cap_bottom=False).location.x = x
    # On the face toward the seat: a woven teal band along the top, and two unequal knots.
    band = [(-.72, .034, 1.44), (-.24, .04, 1.45), (.24, .036, 1.44), (.72, .04, 1.45)]
    sweep('screen_woven_crest', band, .028, 'teal', 3)
    for x, z, size in ((-.52, 1.33, .05), (.52, 1.3, .035)):
        ico_lump('screen_direction_knot', (x, .06, z), (size, size * .7, size * 1.3), 'net_float', rng)


def nets():
    """The drying rack by the southern shore: a pole laid in the forks of two rough posts, and
    the flax net Simon needs hung over it to dry, its mesh falling either side, a patch of it
    newly mended and paler than the rest, cork floats on its headrope and stones on its foot."""
    rng = random.Random(5203)
    for side in (-1, 1):
        x = side * RACK_POST
        # Each post is a trimmed branch, leaning a little, forked at the top to take the pole.
        beam('rack_post', (x + side * .04, 0, 0), (x, 0, RACK_POLE - .08), .055, 'rack_pole', 6, .8)
        for prong in (-1, 1):
            beam('rack_fork', (x, 0, RACK_POLE - .12), (x + side * .01, prong * .075, RACK_POLE + .07), .026,
                 'rack_pole', 5, .8)
    beam('rack_pole', (-RACK_POST - .15, 0, RACK_POLE), (RACK_POST + .15, .01, RACK_POLE - .015), .04,
         'rack_pole', 6, .9)
    # The net hangs further down in front than behind, where the floats on its headrope rest
    # on the pole and the stones of its foot hang clear of the ground.
    front = hung_net(-1, 1.18, 8, 14, mended=(.28, .45, .3))
    back = hung_net(1, .82, 5, 9)
    sweep('net_headrope', [(u, -.045, RACK_POLE + .025) for u in (-.95, -.4, .2, .95)], .018, 'rope', 4)
    for k in range(6):
        u = -.82 + k * .33 + rng.uniform(-.04, .04)
        cork = lathe('net_float', [(-.028, .045, .032), (.03, .045, .032)], 'net_float', 6, smooth=False)
        cork.location = (u * .94, -.05, RACK_POLE + .035)
        cork.rotation_euler = (math.pi / 2, 0, rng.uniform(-.2, .2))
    for face, count in ((front, 6), (back, 4)):
        for k in range(count):
            u = -.9 + k * 1.8 / (count - 1)
            p = face(u, 1)
            lathe('net_sinker', [(-.026, .032, .026), (.026, .03, .024)], 'basalt', 5,
                  smooth=False).location = p - Vector((0, 0, .03))
    # The netting needle left in the mended patch, still threaded.
    eye = front(.3, .42) + Vector((0, -.012, 0))
    beam('net_needle', eye - Vector((.035, 0, .1)), eye + Vector((.035, 0, .1)), .012, 'ware_pale', 4, 1)


# The board is as large as the first one, whose place on the bakehouse table Hannah's hands reach.
BOARD_HALF_X = .4
BOARD_HALF_Y = .28


def flour_dust(name, centre, reach, rng, z):
    """A dusting of flour on a board: a flat, ragged patch."""
    points = [Vector((centre[0], centre[1], z))]
    for k in range(9):
        a = k * math.tau / 9
        r = reach * rng.uniform(.6, 1.1)
        points.append(Vector((centre[0] + math.cos(a) * r, centre[1] + math.sin(a) * r * .8, z)))
    faces = [facing_up(points[0], points[k], points[k % 9 + 1]) for k in range(1, 10)]
    mesh(name, [v for t in faces for v in t], [(k * 3, k * 3 + 1, k * 3 + 2) for k in range(len(faces))], 'flour')


def bread_board():
    """Hannah's bread board: two planks dusted with flour, a lump of dough she is kneading, two
    round loaves shaped and waiting, and the stick she works it with."""
    rng = random.Random(8803)
    for y, half, material in ((-.135, .135, 'ware_pale'), (.145, .135, 'mat_reed_pale')):
        box('board_plank', (0, y, .022), (2 * BOARD_HALF_X - .01 * (y > 0), 2 * half - .008, .044), material, .006)
    flour_dust('board_flour', (.1, -.05), .2, rng, .0455)
    flour_dust('board_flour', (-.02, .16), .09, rng, .0455)
    # The dough, pushed out under the heel of the hand and folded back.
    lathe('board_dough', [(.04, .14, .1), (.07, .13, .095), (.1, .08, .06), (.112, .025, .02)], 'dough', 9,
          smooth=False, cap_bottom=False, wobble=lambda a, k: .09 * math.sin(2 * a + k)).location = (.1, -.05, 0)
    flat_loaf((-.22, -.13, .044), .4)
    flat_loaf((-.25, .12, .044), -.2, (.05, 0))
    # The stick for working the dough, laid across the back of the board.
    tube('board_stick', (-.28, .21, .072), (.26, .23, .072), .028, .028, 7, 'tool')


# The net folds to the first one's size, and lies low enough to be stowed under the landing's jar.
NET_LAYERS = ((0, .034, .305, .24, 0), (.03, .062, .295, .23, .012))
NET_TOP = (.058, .084, .29, .225, -.008)


def pillow(name, z0, z1, hx, hy, material, sides=16):
    """A soft fold lying flat: rounded at its corners and its edges, a squared oval."""
    square = lambda a, k: (abs(math.cos(a)) ** 4 + abs(math.sin(a)) ** 4) ** -.25 - 1
    h = z1 - z0
    return lathe(name, [(z0, hx * .94, hy * .94), (z0 + h * .5, hx, hy), (z1, hx * .94, hy * .94)], material,
                 sides, smooth=False, wobble=square)


def net_top(x, y):
    """The height of the top fold, rounded down to its edge, lumpy where it was laid."""
    z0, z1, hx, hy, dx = NET_TOP
    edge = min(1.0, (hx - abs(x - dx)) / .04, (hy - abs(y)) / .04)
    lump = .006 * math.sin((x - dx) * 9 + 1) * math.sin(y * 10 + .4)
    return z0 + (z1 - z0) * math.sin(max(edge, 0) * math.pi / 2) + lump * max(edge, 0)


def net_folded():
    """A fishing net folded in three for the boat, each fold soft and rounded at its edge, its mesh
    showing on top, cork floats along its headrope and stone sinkers along its foot."""
    rng = random.Random(5519)
    for z0, z1, hx, hy, dx in NET_LAYERS:
        pillow('net_fold', z0, z1, hx, hy, 'net_ground', 12).location.x = dx
    # The top fold, laid over them, its surface in soft lumps.
    z0, z1, hx, hy, dx = NET_TOP
    xs = [dx - hx, dx - hx + .04] + [dx - hx + .04 + k * (2 * hx - .08) / 5 for k in range(1, 5)] + \
        [dx + hx - .04, dx + hx]
    ys = [-hy, -hy + .04] + [-hy + .04 + k * (2 * hy - .08) / 3 for k in range(1, 3)] + \
        [hy - .04, hy]
    grid = [[Vector((x, y, net_top(x, y))) for y in ys] for x in xs]
    tris = []
    for i in range(len(xs) - 1):
        for j in range(len(ys) - 1):
            a, b, c, d = grid[i][j], grid[i + 1][j], grid[i + 1][j + 1], grid[i][j + 1]
            tris += [facing_up(a, b, c), facing_up(a, c, d)]
    mesh('net_top', [v for t in tris for v in t], [(k * 3, k * 3 + 1, k * 3 + 2) for k in range(len(tris))],
         'net_ground')
    # The mesh: cords crossing on the diagonal, lying over the lumps of the top fold.
    x0, x1, y0, y1 = dx - hx + .035, dx + hx - .035, -hy + .035, hy - .035
    slope, width, cords = 1.3, .005, []
    for sense in (-1, 1):
        # Each cord runs x = c + sense * slope * y; clip it to the top fold.
        c = x0 - slope * y1 - .3
        while c < x1 + slope * y1 + .3:
            ends = [(c + sense * slope * y, y) for y in (y0, y1)] + [(x, (x - c) / (sense * slope)) for x in (x0, x1)]
            ends = sorted({(round(x, 6), round(y, 6)) for x, y in ends
                           if x0 - 1e-6 <= x <= x1 + 1e-6 and y0 - 1e-6 <= y <= y1 + 1e-6})
            if len(ends) >= 2 and math.dist(ends[0], ends[-1]) > .03:
                a, b = Vector((*ends[0], 0)), Vector((*ends[-1], 0))
                across = (b - a).cross(Vector((0, 0, 1))).normalized() * width
                steps = max(1, round((b - a).length / .13))
                for k in range(steps):
                    p, q = a.lerp(b, k / steps), a.lerp(b, (k + 1) / steps)
                    corners = [p - across, p + across, q + across, q - across]
                    for v in corners:
                        v.z = net_top(v.x, v.y) + .005
                    cords += [facing_up(*corners[:3]), facing_up(corners[0], corners[2], corners[3])]
            c += .08
    mesh('net_cords', [v for t in cords for v in t], [(k * 3, k * 3 + 1, k * 3 + 2) for k in range(len(cords))], 'rope')
    # The headrope along the back with its floats; the foot-rope's stones along the front.
    back = hy - .03
    sweep('net_headrope', [(x, back, net_top(x, back) + .004) for x in (dx - hx + .03, dx - .1, dx + .1, dx + hx - .03)],
          .007, 'rope', 4)
    for k in range(4):
        x = dx - hx + .07 + k * (2 * hx - .14) / 3
        z = net_top(x, back)
        lathe('net_float', [(z - .006, .038, .026), (z + .013, .034, .023)], 'net_float', 6,
              smooth=False, cap_bottom=False).location = (x, back, 0)
    for k in range(5):
        x = -.24 + k * .12 + rng.uniform(-.015, .015)
        stone = lathe('net_sinker', [(0, .024, .017), (.026, .016, .011)], 'basalt', 5,
                      smooth=False, cap_bottom=False)
        stone.location = (x, -NET_LAYERS[0][3] + .012, .004)
        stone.rotation_euler.z = rng.uniform(0, math.pi)


# The planter's trough is as long, as wide and as high as the first one's.
TROUGH_HALF_X = .48
TROUGH_HALF_Y = .36
TROUGH_HEIGHT = .36
TROUGH_WALL = .08


def courtyard_planter():
    """A stone trough by a door with dark soil in it, and three herbs growing: grey sage, a
    bright mound of mint and upright hyssop."""
    rng = random.Random(4519)
    hx, hy, h, w = TROUGH_HALF_X, TROUGH_HALF_Y, TROUGH_HEIGHT, TROUGH_WALL
    soil = h - .07
    outer = [Vector((-hx, -hy, 0)), Vector((hx, -hy, 0)), Vector((hx, hy, 0)), Vector((-hx, hy, 0))]
    inner = [Vector((-hx + w, -hy + w, 0)), Vector((hx - w, -hy + w, 0)), Vector((hx - w, hy - w, 0)),
             Vector((-hx + w, hy - w, 0))]
    lift = lambda p, z: Vector((p.x, p.y, z))
    tris = {'trough': [], 'trough_shade': [], 'soil': []}
    for k in range(4):
        n = (k + 1) % 4
        # The long sides in the light, the ends a shade darker, as cut stone takes the sun.
        key = 'trough' if k % 2 == 0 else 'trough_shade'
        a, b = outer[k], outer[n]
        tris[key] += [(a, b, lift(b, h - .07)), (a, lift(b, h - .07), lift(a, h - .07))]
        # A lip cut round the top, standing a little proud of the wall, then the rim.
        lip = lambda p: Vector((p.x * (1 + .03 / hx), p.y * (1 + .03 / hy), 0))
        la, lb = lip(a), lip(b)
        tris['trough_shade'] += [(lift(a, h - .07), lift(b, h - .07), lift(lb, h - .05)),
                                 (lift(a, h - .07), lift(lb, h - .05), lift(la, h - .05))]
        tris[key] += [(lift(la, h - .05), lift(lb, h - .05), lift(lb, h)), (lift(la, h - .05), lift(lb, h), lift(la, h))]
        ia, ib = lift(inner[k], h), lift(inner[n], h)
        tris['trough'] += [facing_up(lift(la, h), lift(lb, h), ib), facing_up(lift(la, h), ib, ia)]
        # The inside of the wall down to the soil.
        tris['trough_shade'] += [(ia, ib, lift(inner[k], soil)), (lift(inner[k], soil), ib, lift(inner[n], soil))]
    tris['soil'] += [facing_up(*[lift(p, soil) for p in inner[:3]]), facing_up(lift(inner[0], soil), lift(inner[2], soil), lift(inner[3], soil))]
    # It is built of dressed slabs, not cut from one stone: their joints show down the ends and
    # across each long side.
    tris['trough_joint'] = []
    for k in range(4):
        n = (k + 1) % 4
        a, b = outer[k], outer[n]
        along = (b - a).normalized()
        out = Vector((along.y, -along.x, 0)) * .003
        cuts = (.42,) if k % 2 == 0 else ()
        for t in cuts + ((.02,) if k % 2 else ()):
            p = a.lerp(b, t)
            q0, q1 = p - along * .009 + out, p + along * .009 + out
            tris['trough_joint'] += [(q0, q1, lift(q1, h - .07)), (q0, lift(q1, h - .07), lift(q0, h - .07))]
    for material, faces in tris.items():
        verts = [v for t in faces for v in t]
        mesh('planter_' + material, verts, [(i * 3, i * 3 + 1, i * 3 + 2) for i in range(len(faces))], material)
    # Sage at one end: a low grey mound, sprigs of its soft leaves standing out round it.
    def mound(at, size, material, sprigs, reach, leaf):
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=1, location=at)
        lump = bpy.context.object
        lump.scale = size
        lump.rotation_euler = (0, 0, rng.uniform(0, math.tau))
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
        finish(lump, 'planter_herb', material)
        bm = bmesh.new()
        bm.from_mesh(lump.data)
        pole = min(bm.verts, key=lambda v: v.co.z)
        bmesh.ops.delete(bm, geom=list(pole.link_faces), context='FACES')
        bm.to_mesh(lump.data)
        bm.free()
        for k in range(sprigs):
            a = k * math.tau / sprigs + rng.uniform(-.3, .3)
            out = Vector((math.cos(a), math.sin(a), rng.uniform(.2, .9)))
            stem = at + Vector((math.cos(a) * size[0] * .6, math.sin(a) * size[1] * .6, rng.uniform(-.02, .06)))
            shrub_sprig(stem, out, reach * rng.uniform(.8, 1.1), material, rng)

    mound(Vector((-.25, .03, soil + .1)), (.19, .17, .16), 'sage', 9, .17, 'sage')
    mound(Vector((-.3, -.12, soil + .05)), (.12, .11, .1), 'sage', 4, .13, 'sage')
    # Mint in the middle, a brighter, rounder clump spilling a little over the rim.
    mound(Vector((.03, -.02, soil + .12)), (.2, .19, .17), 'mint', 10, .17, 'mint')
    mound(Vector((.07, .14, soil + .06)), (.12, .11, .1), 'mint', 4, .13, 'mint')
    # Hyssop at the other end, standing up in narrow dark blades.
    base = Vector((.29, .03, soil))
    for k in range(14):
        a = k * math.tau / 14 + rng.uniform(-.2, .2)
        foot = base + Vector((math.cos(a) * .06, math.sin(a) * .06, 0))
        tip = base + Vector((math.cos(a) * rng.uniform(.08, .16), math.sin(a) * rng.uniform(.08, .16), rng.uniform(.34, .5)))
        across = Vector((-math.sin(a), math.cos(a), 0)) * .025
        mesh('planter_hyssop', [foot - across, foot + across, tip], [(0, 1, 2)], 'hyssop')


# The first furniture: (name, width, depth, height of the top's middle, planks across the top).
FURNITURE = (('worktable', 2, 1.2, .85, 4), ('bench', 2.4, .55, .5, 2))


def furniture(width, depth, height, planks, rng):
    """A table or bench of planks laid side by side on a frame, as a joiner made them."""
    top = height + .06
    thick = .07
    gap = .016
    # The planks run its length, each its own shade, with a hairline between them; every top is
    # exactly as high as the first one's, so whoever sits or sets a thing down rests where they did.
    span = (depth - gap * (planks - 1)) / planks
    for k in range(planks):
        y = -depth / 2 + span / 2 + k * (span + gap)
        long = width + rng.uniform(-.03, .03)
        box('plank', (rng.uniform(-.015, .015), y, top - thick / 2), (long, span, thick),
            'plank_light' if rng.random() < .45 else 'plank')
    legs = [(x, y) for x in (-width * .37, width * .37) for y in (-depth * .32, depth * .32)]
    for x, y in legs:
        box('leg', (x, y, (top - thick) / 2), (.1, .1, top - thick), 'frame')
    # A rail under the top along each side, and a stretcher low down between the legs at each
    # end, so it stands as a frame and not as a board on four posts.
    for y in (-depth * .32, depth * .32):
        box('rail', (0, y, top - thick - .045), (width * .74 - .1, .06, .09), 'frame')
    for x in (-width * .37, width * .37):
        box('stretcher', (x, 0, .16), (.06, depth * .64 - .1, .06), 'frame')


def stool():
    """A three-legged stool: a round of wood sawn from a trunk, its edge worn, on three legs
    splayed out and driven up through it, the end of each showing in the seat."""
    rng = random.Random(1907)
    top, thick, sides = .56, .08, 10
    rim = [.262 * (1 + rng.uniform(-.03, .03)) for _ in range(sides)]

    def ring(scale, z):
        return [Vector((math.cos(k * math.tau / sides) * r * scale, math.sin(k * math.tau / sides) * r * scale, z))
                for k, r in enumerate(rim)]

    low, waist, edge, seat = ring(.9, top - thick), ring(1, top - thick * .7), ring(1, top - .018), ring(.92, top)
    for name, (a, b), material in (('stool_edge', (low, waist), 'frame'), ('stool_edge', (waist, edge), 'plank'),
                                   ('stool_edge', (edge, seat), 'plank_light')):
        mesh(name, a + b, [(k, (k + 1) % sides, sides + (k + 1) % sides, sides + k) for k in range(sides)], material)
    # The seat is hollowed a little by sitting, paler in the middle.
    inner = [Vector((p.x * .5, p.y * .5, top - .006)) for p in seat]
    mesh('stool_seat', seat + inner, [(k, (k + 1) % sides, sides + (k + 1) % sides, sides + k) for k in range(sides)],
         'plank')
    mesh('stool_seat', inner, [tuple(range(sides))], 'plank_light')
    for n in range(3):
        turn = math.pi / 2 + n * math.tau / 3
        out = Vector((math.cos(turn), math.sin(turn), 0))
        tube('stool_leg', out * .245, out * .15 + Vector((0, 0, top - thick + .01)), .034, .043, 6, 'frame', turn=.3 * n)
        peg = [out * .15 + Vector((math.cos(k * math.tau / 6) * .034, math.sin(k * math.tau / 6) * .034, top + .001))
               for k in range(6)]
        mesh('stool_leg_end', peg, [tuple(range(6))], 'brace_end')


# The crate keeps inside the footprint the walking grid gives it (.82 by .74), .72 high.
CRATE_HALF_X = .38
CRATE_HALF_Y = .34
CRATE_HEIGHT = .72


def open_box(name, lo, hi, material, bottom=False):
    """A box drawn as its top and four sides: nothing stands under a crate to see its floor."""
    (x0, y0, z0), (x1, y1, z1) = lo, hi
    c = [Vector(v) for v in [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0),
                             (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)]]
    faces = [(4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    if bottom:
        faces.append((3, 2, 1, 0))
    return mesh(name, c, faces, material)


def crate():
    """A slatted crate: posts at the corners, three slats a side with the dark inside between,
    and a lid of three planks."""
    rng = random.Random(7511)
    hx, hy, h = CRATE_HALF_X, CRATE_HALF_Y, CRATE_HEIGHT
    post = .055
    lid = .04
    # The inside, seen between the slats.
    open_box('crate_inside', (-hx + .03, -hy + .03, 0), (hx - .03, hy - .03, h - lid), 'crate_dark')
    for x in (-hx, hx - post):
        for y in (-hy, hy - post):
            open_box('crate_post', (x, y, 0), (x + post, y + post, h - lid), 'crate_post')
    rows = ((.04, .21), (.27, .44), (.5, .66))
    # A slat shows only its face and its top edge: its ends meet the posts and its back the dark.
    for z0, z1 in rows:
        for side in (-1, 1):
            for along_x in (True, False):
                a0, a1 = (-hx + post, hx - post) if along_x else (-hy + post, hy - post)
                out = side * (hy if along_x else hx)
                inner = out - side * .028
                low, high = z0 + rng.uniform(-.006, .006), z1 + rng.uniform(-.006, .006)

                def at(a, across, z):
                    return Vector((a, across, z)) if along_x else Vector((across, a, z))

                face = [at(a0, out, low), at(a1, out, low), at(a1, out, high), at(a0, out, high)]
                top = [at(a0, out, high), at(a1, out, high), at(a1, inner, high), at(a0, inner, high)]
                # Wound to face outward and up whichever side it is on.
                flip = (side > 0) == along_x
                faces = [(0, 1, 2, 3), (4, 5, 6, 7)]
                if flip:
                    faces = [tuple(reversed(f)) for f in faces]
                mesh('crate_slat', face + top, faces, 'crate_slat')
    span = (2 * hy - .02) / 3
    for k in range(3):
        y = -hy + k * (span + .01)
        open_box('crate_lid', (-hx - rng.uniform(0, .01), y, h - lid), (hx + rng.uniform(0, .01), y + span, h),
                 'crate_slat' if k != 1 else 'crate_post')


def ico_lump(name, at, size, material, rng):
    """A clump of leaves: a twenty-faced shape, squashed and turned."""
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=1, location=at)
    o = bpy.context.object
    o.scale = size
    o.rotation_euler = (rng.uniform(-.3, .3), rng.uniform(-.3, .3), rng.uniform(0, math.tau))
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    return finish(o, name, material)


def jitter_lump(o, rng, amount):
    for v in o.data.vertices:
        v.co += Vector((rng.uniform(-amount, amount), rng.uniform(-amount, amount), rng.uniform(-amount, amount) * .7))
    o.data.update()
    return o


def hand_mill():
    """A household hand mill: two basalt stones on a cloth, a peg to turn the upper one by."""
    rng = random.Random(9901)
    # The cloth the flour falls on, a little crumpled at its edge.
    lathe('quern_cloth', [(0, .46, .4), (.012, .45, .39)], 'quern_cloth', 10, smooth=False,
          wobble=lambda a, i: .05 * math.sin(a * 3 + 1))
    # The flour gathered in a ring round the foot of the stones, heaped where it was swept.
    lathe('quern_flour', [(.01, .34, .34), (.035, .3, .3), (.04, .26, .26)], 'flour', 12, smooth=False,
          cap_top=False, wobble=lambda a, i: .08 * math.sin(a * 2 + i))
    kit_common.ico('quern_heap', (.27, -.12, .02), (.1, .08, .05), 'flour')
    # The lower stone, and the upper turning on it with its feed hole and its peg.
    lathe('quern_lower', [(0, .27, .27), (.1, .27, .27), (.12, .25, .25)], 'basalt', 12, smooth=False)
    lathe('quern_upper', [(.12, .25, .25), (.2, .25, .25), (.22, .22, .22), (.21, .06, .06),
                          (.15, .045, .045)], 'basalt_pale', 12, smooth=False)
    beam('quern_peg', (.17, .05, .2), (.19, .06, .38), .025, 'mill_wood', 5, .8)
    # Grain waiting in a bowl beside it, for the next handful.
    bowl = Vector((-.42, .26, .01))
    lathe('quern_bowl', [(0, .07, .07), (.02, .1, .1), (.08, .14, .14), (.085, .13, .13), (.05, .11, .11)],
          'bowl', 10,
          smooth=False, cap_top=False).location = bowl
    kit_common.ico('quern_grain', bowl + Vector((0, 0, .07)), (.135, .135, .03), 'grain')


def loom_plane(x, z, ahead=0.0):
    """A point in the plane the uprights lean in, `ahead` of it toward the front (-Y)."""
    return Vector((x, LOOM_FOOT + LOOM_LEAN * z / LOOM_HEIGHT - ahead, z))


def loom():
    """An upright loom leaned on a wall: the cloth is woven from the beam down, the warp kept taut
    below it by rows of clay weights."""
    rng = random.Random(10001)
    for side in (-1, 1):
        beam('loom_upright', loom_plane(side * LOOM_HALF, 0), loom_plane(side * LOOM_HALF, LOOM_HEIGHT),
             .045, 'loom_wood', 6, .85)
        # The short arms the heddle rod rests in, jutting forward from each upright.
        beam('loom_arm', loom_plane(side * LOOM_HALF, 1.08), loom_plane(side * LOOM_HALF, 1.1, .2), .025,
             'loom_wood', 5, .9)
    # The cloth beam across the top, and the cloth already woven wound on it.
    top = 1.78
    beam('loom_beam', loom_plane(-LOOM_HALF - .07, top, .04), loom_plane(LOOM_HALF + .07, top, .04), .04,
         'loom_wood', 6, .95)
    beam('loom_roll', loom_plane(-.5, top, .04), loom_plane(.5, top, .04), .085, 'cloth', 8, 1)
    # The woven length hanging below the beam, with its band of blue, down to the weaving edge.
    edge = 1.3
    for low, high, material in ((1.55, top, 'cloth'), (1.47, 1.55, 'cloth_blue'), (edge, 1.47, 'cloth')):
        mid = loom_plane(0, (low + high) / 2, .06)
        panel = box('loom_cloth', mid, (1.0, .012, high - low), material)
        panel.rotation_euler = (-math.atan2(LOOM_LEAN, LOOM_HEIGHT), 0, 0)
    # The warp below the cloth: threads gathered in bundles, each bundle drawn down to its weight.
    # The odd bundles hang in front of the shed rod and the even behind it, as the shed is open.
    shed, count = .62, 11
    beam('loom_shed_rod', loom_plane(-LOOM_HALF, shed, -.05), loom_plane(LOOM_HALF, shed, -.05), .022,
         'loom_wood', 5, .95)
    beam('loom_heddle_rod', loom_plane(-LOOM_HALF - .03, 1.1, .2), loom_plane(LOOM_HALF + .03, 1.1, .2), .022,
         'loom_wood', 5, .95)
    for i in range(count):
        x = -.46 + i * .92 / (count - 1)
        front = i % 2 == 0
        start = loom_plane(x, edge, .06)
        # The front threads are drawn out to the heddle rod; the back ones pass behind the shed rod.
        bend = loom_plane(x, 1.1, .2 - .012) if front else loom_plane(x, shed, -.05 - .03)
        weight_at = Vector((x + rng.uniform(-.02, .02), bend.y, .26 + rng.uniform(-.02, .03)))
        if front:
            weight_at.y -= .03
        for a, b in ((start, bend), (bend, weight_at + Vector((0, 0, .07)))):
            along = b - a
            strip = box('loom_warp', (a + b) / 2, (.045, .01, along.length), 'warp')
            strip.rotation_euler = (math.atan2(-along.y, along.z), 0, 0)
        # A fired clay weight, a squat pyramid pierced near its top for the cord.
        weight = kit_common.cone('loom_weight', weight_at, .058, .028, .16, 'loom_weight', 4)
        weight.rotation_euler = (0, 0, math.pi / 4 + rng.uniform(-.2, .2))
    # A ball of spun wool waiting in front of the weights, and the spindle it was spun on.
    kit_common.ico('loom_wool', (.24, LOOM_FOOT - .33, .1), (.11, .11, .1), 'warp')
    beam('loom_spindle', (.02, LOOM_FOOT - .4, .02), (.3, LOOM_FOOT - .2, .04), .012,
         'loom_wood', 4, .7)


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
        straw_heap()
        kit_common.export_static('straw_heap', str(OUT), report=shaded, strength=.32)
        grain_heap()
        kit_common.export_static('grain_heap', str(OUT), report=shaded, strength=.32)
        threshing_sledge()
        kit_common.export_static('threshing_sledge', str(OUT), report=shaded, strength=.36)
        reed_bundle()
        kit_common.export_static('reed_bundle', str(OUT), report=shaded, strength=.34)
        fig_tree()
        kit_common.export_static('fig_tree', str(OUT), report=shaded, strength=.36)
        beehive()
        kit_common.export_static('beehive', str(OUT), report=shaded, strength=.36)
        fish_rack()
        kit_common.export_static('fish_rack', str(OUT), report=shaded, strength=.34)
        olive_mill()
        kit_common.export_static('olive_mill', str(OUT), report=shaded, strength=.36)
        hand_mill()
        kit_common.export_static('hand_mill', str(OUT), report=shaded, strength=.34)
        loom()
        kit_common.export_static('loom', str(OUT), report=shaded, strength=.34)
        flour_sack()
        kit_common.export_static('flour_sack', str(OUT), report=shaded, strength=.34)
        shrub()
        kit_common.export_static('shrub', str(OUT), report=shaded, strength=.36)
        landing_mat()
        kit_common.export_static('landing_mat', str(OUT), report=shaded, strength=.3)
        olive()
        kit_common.export_static('olive', str(OUT), report=shaded, strength=.36)
        cypress()
        kit_common.export_static('cypress', str(OUT), report=shaded, strength=.36)
        rng = random.Random(7411)
        for name, width, depth, height, planks in FURNITURE:
            furniture(width, depth, height, planks, rng)
            kit_common.export_static(name, str(OUT), report=shaded, strength=.36)
        stool()
        kit_common.export_static('stool', str(OUT), report=shaded, strength=.36)
        crate()
        kit_common.export_static('crate', str(OUT), report=shaded, strength=.36)
        palm()
        kit_common.export_static('palm', str(OUT), report=shaded, strength=.36)
        market()
        kit_common.export_static('market', str(OUT), report=shaded, strength=.36)
        courtyard_planter()
        kit_common.export_static('courtyard_planter', str(OUT), report=shaded, strength=.36)
        door_awning()
        kit_common.export_static('door_awning', str(OUT), report=shaded, strength=.36)
        shelf()
        kit_common.export_static('shelf', str(OUT), report=shaded, strength=.36)
        mending_cloth()
        kit_common.export_static('mending_cloth', str(OUT), report=shaded, strength=.34)
        sewing_pouch()
        kit_common.export_static('sewing_pouch', str(OUT), report=shaded, strength=.34)
        lashing_cord()
        kit_common.export_static('lashing_cord', str(OUT), report=shaded, strength=.3)
        for basket in (basket_empty, basket_fish, bread_basket):
            basket()
            kit_common.export_static(basket.__name__, str(OUT), report=shaded, strength=.34)
        mooring()
        kit_common.export_static('mooring', str(OUT), report=shaded, strength=.34)
        for pot in (jug, amphora):
            pot()
            kit_common.export_static(pot.__name__, str(OUT), report=shaded, strength=.34)
        bread_bundle()
        kit_common.export_static('bread_bundle', str(OUT), report=shaded, strength=.34)
        net_folded()
        kit_common.export_static('net_folded', str(OUT), report=shaded, strength=.34)
        bread_board()
        kit_common.export_static('bread_board', str(OUT), report=shaded, strength=.34)
        split_olive()
        kit_common.export_static('split_olive', str(OUT), report=shaded, strength=.36)
        mat_rolled()
        kit_common.export_static('mat_rolled', str(OUT), report=shaded, strength=.3)
        for net in (net_cast, net_full):
            net()
            kit_common.export_static(net.__name__, str(OUT), report=shaded, strength=.3)
        nets()
        kit_common.export_static('nets', str(OUT), report=shaded, strength=.34)
        net_workbench()
        kit_common.export_static('net_workbench', str(OUT), report=shaded, strength=.34)
        reed_screen()
        kit_common.export_static('reed_screen', str(OUT), report=shaded, strength=.34)
        harbor_bollard()
        kit_common.export_static('harbor_bollard', str(OUT), report=shaded, strength=.36)
        supply_rack()
        kit_common.export_static('supply_rack', str(OUT), report=shaded, strength=.34)
        channel_scoop()
        kit_common.export_static('channel_scoop', str(OUT), report=shaded, strength=.34)
        oar()
        kit_common.export_static('oar', str(OUT), report=shaded, strength=.34)
        landing_pier()
        kit_common.export_static('landing_pier', str(OUT), report=shaded, strength=.34)
        procession_frame()
        kit_common.export_static('procession_frame', str(OUT), report=shaded, strength=.34)
        boat_cushion()
        kit_common.export_static('boat_cushion', str(OUT), report=shaded, strength=.3)
        thread_clue()
        kit_common.export_static('thread_clue', str(OUT), report=shaded, strength=.34)
        wood_brace()
        kit_common.export_static('wood_brace', str(OUT), report=shaded, strength=.34)
        cart_handle()
        kit_common.export_static('cart_handle', str(OUT), report=shaded, strength=.34)
        handcart()
        kit_common.export_static('handcart', str(OUT), report=shaded, strength=.34)
        mat_flat()
        kit_common.export_static('mat_flat', str(OUT), report=shaded, strength=.3)
        resting_mat()
        kit_common.export_static('resting_mat', str(OUT), report=shaded, strength=.3)
        low_shelf()
        kit_common.export_static('low_shelf', str(OUT), report=shaded, strength=.36)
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
