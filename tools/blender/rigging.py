"""Shared original character rig and deterministic game clips.

Mesh parts are rigidly weighted to bones to retain the established chunky style.
The armature supports independent elbows, hips, knees, head and body poses.
"""
import bpy
import math
import os
from mathutils import Matrix, Vector
from shading import bake_vertex_shading

CLIPS = {
    "Idle": 90, "Walk": 24, "Carry": 24, "Gesture": 60,
    "Sit": 60, "BenchSit": 60, "Row": 36, "Haul": 40, "Kneel": 60, "Recline": 60, "Rise": 60, "MatCarry": 24, "Use": 60,
    "PickUp": 36, "PutDown": 36, "Repair": 60, "SitDown": 72, "Wash": 60, "Command": 60, "Signal": 48, "KneelUp": 36,
    "FrameCarry": 60, "TouchFrame": 60,
    "Greet": 42, "Listen": 96, "Respond": 72,
    # Traveler-only emotes, performed from the Emotes tab.
    "Wave": 48, "Bow": 54, "Cheer": 60, "Clap": 48,
    "Think": 72, "Shrug": 48, "Beckon": 48, "Yes": 36, "No": 36,
}
EMOTE_CLIPS = ("Wave", "Bow", "Cheer", "Clap", "Think", "Shrug", "Beckon", "Yes", "No")

# Those who sit on a bench: the model that is Amos is Neri too, who rests on one at Nain.
BENCH_ACTORS = ("traveler", "villager", "amos")
# Those who sit on a boat's thwart in the Gospel accounts, as high over its floor as a bench.
BOATMEN = ("jesus", "simon", "james", "john")
FISHERMEN = ("simon", "james", "john")
# Those who are seen to get up from where they lie: Mark 4:39, Mark 2:12 and Luke 7:15.
RISERS = ("jesus", "healed_man", "young_man")

def ease(t):
    t = min(max(t, 0), 1)
    return t*t*(3-2*t)

def rise(p, share):
    """Up from lying on the back: he sits up, then comes forward and up over his planted feet."""
    sits, stands = ease(share/.42), min(max((share-.42)/.58, 0), 1)
    turn = -math.pi/2 * (1-sits)
    # Where the hips are: how far behind the feet, and how high.
    behind = .85 * (1-ease(stands/.72))
    height = .12 + .02*sits + .71*ease((stands-.22)/.78)
    p["root"].rotation_euler.x = turn
    p["root"].location.y = height - .85*math.cos(turn)
    p["root"].location.z = .85*math.sin(-turn) - behind
    # The thigh and the shin reach from there to the ankles, with the knees up between.
    thigh, shin = .42, .35
    ahead, drop = behind - .08*(1-ease(stands)), height - .08
    reach = min(math.hypot(ahead, drop), thigh+shin-.0005)
    line = math.atan2(ahead, drop)
    hip = math.acos((thigh**2 + reach**2 - shin**2) / (2*thigh*reach))
    knee = math.acos((shin**2 + reach**2 - thigh**2) / (2*shin*reach))
    # Lying, the legs are straight on from the body.
    bent = ease(share/.12)
    gathered = 1 - reach/(thigh+shin)
    lean = .30*math.sin(math.pi*sits)*(1-ease(stands/.2)) + .62*math.sin(math.pi*ease(stands))
    for side in ("left", "right"):
        p["thigh_" + side].rotation_euler.x = (-(line+hip) - turn)*bent
        p["leg_" + side].rotation_euler.x = (hip+knee)*bent
        # He pushes himself up from beside his hips, and reaches forward as he stands.
        p["arm_" + side].rotation_euler.x = .55*math.sin(math.pi*min(share/.55, 1)) \
            - .75*math.sin(math.pi*ease(stands))
        p["forearm_" + side].rotation_euler.x = -.25*math.sin(math.pi*share)
    p["body"].rotation_euler.x = lean
    p["head"].rotation_euler.x = -.35*lean
    p["robe"].rotation_euler.x = (-min(line + hip*.55, 1.75) - turn)*bent - lean
    p["robe"].scale.y = 1 - .75*gathered

def export_character(name, parts, scene, output, grid_index, export_file=True, source_report=None):
    # A robe that folds over the lap and hangs from the knees, for whoever is seen seated.
    folds = name in BENCH_ACTORS + BOATMEN
    bpy.ops.object.select_all(action="DESELECT")
    arm_data = bpy.data.armatures.new(name + "_skeleton")
    rig = bpy.data.objects.new(name + "_rig", arm_data)
    scene.collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig
    rig.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    bones = [
        ("root", (0, 0, 0), (0, 0, .20), None),
        ("body", (0, 0, .85), (0, 0, 1.35), "root"),
        ("robe", (0, 0, .90), (0, 0, .30), "body"),
        ("head", (0, 0, 1.40), (0, 0, 1.84), "body"),
    ]
    for side, x in [("left", -.13), ("right", .13)]:
        sign = -1 if side == "left" else 1
        bones.extend([
            ("arm_" + side, (sign*.24, 0, 1.30), (sign*.31, 0, .98), "body"),
            ("forearm_" + side, (sign*.31, 0, .98), (sign*.31, -.045, .75), "arm_" + side),
            ("thigh_" + side, (x, 0, .85), (x, 0, .43), "root"),
            ("leg_" + side, (x, 0, .43), (x, -.03, .08), "thigh_" + side),
        ])
    if folds:
        # Rigid cloth panels retain the standing silhouette, then fold across the
        # lap and hang over the knees. Siblings avoid scaled-parent cloth shear.
        bones.extend([
            ("seat_hem", (0, 0, .55), (0, 0, .225), "body"),
            ("seat_satchel", (0, 0, .85), (0, 0, 1.05), "body"),
        ])
    for bone_name, head, tail, parent in bones:
        bone = arm_data.edit_bones.new(bone_name)
        bone.head, bone.tail = head, tail
        if parent:
            bone.parent = arm_data.edit_bones[parent]
    bpy.ops.object.mode_set(mode="OBJECT")
    # Bake each part into a bone-local vertex group, then join to a single skin.
    for obj in parts:
        side = "left" if obj.location.x < 0 else "right"
        if obj.name.startswith(("head", "hair", "nose", "beard", "neck")):
            bone = "head"
        elif obj.name.startswith("sleeve"):
            bone = "arm_" + side
        elif obj.name.startswith(("forearm", "hand")):
            bone = "forearm_" + side
        elif obj.name.startswith("sandals"):
            bone = "leg_" + side
        elif obj.name.startswith("lower_leg"):
            bone = "leg_" + side
        else:
            bone = "body"
        if obj.name.startswith(("head_cover_veil", "head_scarf_tail")):
            # Veils follow the head above the collar and the shoulders below it.
            for group_name in ("head", "body"):
                indices = [v.index for v in obj.data.vertices
                           if ((obj.matrix_world @ v.co).z >= 1.42) == (group_name == "head")]
                if indices:
                    obj.vertex_groups.new(name=group_name).add(indices, 1, "REPLACE")
        elif folds and obj.name.startswith(("satchel", "belt_tail")):
            for group_name in ("body", "seat_satchel"):
                def accessory_group(vertex):
                    height = (obj.matrix_world @ vertex.co).z
                    if obj.name.startswith("satchel_strap"):
                        return "seat_satchel" if height < 1.04 else "body"
                    if obj.name.startswith("belt_tail"):
                        return "seat_satchel" if height < .84 else "body"
                    return "seat_satchel"
                indices = [v.index for v in obj.data.vertices if accessory_group(v) == group_name]
                if indices:
                    obj.vertex_groups.new(name=group_name).add(indices, 1, "REPLACE")
        elif obj.name.startswith(("robe", "apron", "mantle_back")):
            # The hem folds from the waist, keeping the upper tunic attached to the torso. The
            # waist itself, under the belt, is the torso's: turned with the hem, it sank behind whoever
            # sat, and left their belt standing out like a shelf.
            for group_name in (("body", "robe", "seat_hem") if folds else ("body", "robe")):
                def cloth_group(vertex):
                    height = (obj.matrix_world @ vertex.co).z
                    if height >= .86:
                        return "body"
                    return "seat_hem" if folds and height < .60 else "robe"
                indices = [v.index for v in obj.data.vertices if cloth_group(v) == group_name]
                if indices:
                    obj.vertex_groups.new(name=group_name).add(indices, 1, "REPLACE")
        else:
            group = obj.vertex_groups.new(name=bone)
            group.add(list(range(len(obj.data.vertices))), 1, "REPLACE")
    bpy.ops.object.select_all(action="DESELECT")
    for obj in parts:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    skin = bpy.context.object
    skin.name = name + "_skin"
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    skin.parent = rig
    # One palette primitive per skin keeps crowds affordable. Preserve all
    # corner colors before collapsing material slots, including facial accents.
    colors = skin.data.color_attributes.new(name="Color", type="FLOAT_COLOR", domain="CORNER")
    for poly in skin.data.polygons:
        color = skin.data.materials[poly.material_index].diffuse_color
        for loop in poly.loop_indices:
            colors.data[loop].color = color
        poly.material_index = 0
    skin.data.materials.clear()
    palette = bpy.data.materials.get("Way character palette")
    if palette is None:
        palette = bpy.data.materials.new("Way character palette")
        palette.use_nodes = True
        shader = next(n for n in palette.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
        shader.inputs["Roughness"].default_value = .95
        vertex = palette.node_tree.nodes.new("ShaderNodeVertexColor")
        vertex.layer_name = "Color"
        palette.node_tree.links.new(vertex.outputs["Color"], shader.inputs["Base Color"])
    skin.data.materials.append(palette)
    # A restrained contact shade retains the broad garment colors through every pose.
    bake_vertex_shading(skin, name, reach=.3, strength=.24, grounded=False, jitter=.01)
    modifier = skin.modifiers.new("Shared character skeleton", "ARMATURE")
    modifier.object = rig
    # Carry point is a deliberately stable root-space grip for two-handed baskets.
    socket = bpy.data.objects.new("carry_socket", None)
    scene.collection.objects.link(socket)
    socket.parent = rig
    socket.location = (0, -.48, .80)
    socket.empty_display_size = .08
    if source_report is not None:
        source_report['socketName'] = socket.name
    for bone in rig.pose.bones:
        bone.rotation_mode = "XYZ"
    foot_groups = {skin.vertex_groups[n].index for n in ("leg_left", "leg_right")}
    foot_indices = [v.index for v in skin.data.vertices
                    if any(g.group in foot_groups for g in v.groups)]

    def follow_robe():
        bpy.context.view_layer.update()
        hem, robe = rig.pose.bones["seat_hem"], rig.pose.bones["robe"]
        hem.matrix = robe.matrix @ robe.bone.matrix_local.inverted() @ hem.bone.matrix_local

    # The body and head bones point up and the limbs down, so a positive x turn tips the body
    # and head forward (toward -Y, the actor's front) but swings an arm or leg back.
    def pose(clip, phase):
        for bone in rig.pose.bones:
            bone.rotation_euler = (0, 0, 0)
            bone.location = (0, 0, 0)
            bone.scale = (1, 1, 1)
        p = rig.pose.bones
        wave = math.sin(phase * math.tau)
        if clip in ("Idle", "Gesture"):
            # Breathing, a slow weight shift and an occasional glance.
            breath = math.sin(phase*math.tau)
            p["body"].rotation_euler.x = breath*.014
            p["root"].rotation_euler.z = math.sin(phase*math.tau + 1.1)*.012
            p["body"].rotation_euler.z = -math.sin(phase*math.tau + 1.1)*.016
            p["head"].rotation_euler.y = math.sin(phase*math.tau*2)*.035 if clip == "Idle" else breath*.025
            p["head"].rotation_euler.x = -breath*.012
            for side, sign in [("left", 1), ("right", -1)]:
                p["arm_" + side].rotation_euler.y = sign*.05
                p["arm_" + side].rotation_euler.x = -.035 - breath*.012
                p["forearm_" + side].rotation_euler.x = -.12
        if clip in ("Walk", "Carry", "MatCarry"):
            # Heel strike, passing and push-off: hips twist and bob, shoulders counter.
            stride = .36 if clip == "Walk" else .27
            # Lowest at heel strike (legs spread), highest at passing (leg vertical).
            p["root"].location.y = -.04*(1 - abs(wave))
            p["root"].rotation_euler.y = wave*.07
            p["body"].rotation_euler.y = -wave*.11
            # A walker leans a touch into the stride.
            p["body"].rotation_euler.x = .035
            p["head"].rotation_euler.y = wave*.05
            p["root"].rotation_euler.z = math.sin(phase*math.tau*2)*.015
            for side, sign in [("left", 1), ("right", -1)]:
                swing = sign*wave
                p["thigh_" + side].rotation_euler.x = swing*stride
                lift = math.sin(phase*math.tau + (0 if sign > 0 else math.pi) - .9)
                p["leg_" + side].rotation_euler.x = max(0, lift)*.55
                p["arm_" + side].rotation_euler.x = -swing*.34
                p["arm_" + side].rotation_euler.y = sign*.04
                p["forearm_" + side].rotation_euler.x = -.18 - max(0, -swing)*.22
        if clip in ("Carry", "MatCarry", "Use"):
            for side in ("left", "right"):
                p["arm_" + side].rotation_euler.x = -.55
                p["forearm_" + side].rotation_euler.x = -.72
        if clip == "Gesture":
            # An open, teaching hand that rises, pauses and turns outward.
            lift = .5 - .5*math.cos(phase*math.tau)
            p["arm_right"].rotation_euler.x = -.55 - .22*lift
            p["arm_right"].rotation_euler.z = -.12*lift
            p["forearm_right"].rotation_euler.x = -.7 - .1*lift
            p["forearm_right"].rotation_euler.y = .35*lift
            p["arm_left"].rotation_euler.x = -.18*lift
            p["body"].rotation_euler.y = .05*lift
            p["head"].rotation_euler.z = .06
            p["head"].rotation_euler.x = -.03*lift
        if clip == "Greet":
            # A small bow with the right hand to the chest, then an open palm.
            reach = math.sin(math.pi * phase) ** 2
            bow = math.sin(math.pi * min(1, phase*1.6)) ** 2
            p["body"].rotation_euler.x = .14 * bow
            p["head"].rotation_euler.x = .12 * bow
            p["arm_right"].rotation_euler.x = -.82 * reach
            p["arm_right"].rotation_euler.z = -.18 * reach
            p["forearm_right"].rotation_euler.x = -.75 * reach
            p["forearm_right"].rotation_euler.y = .3 * reach
        if clip == "Wave":
            # The right arm rises to the side and the forearm waves overhead, twice.
            raise_ = math.sin(math.pi * phase) ** .6
            p["arm_right"].rotation_euler.z = -2.45 * raise_
            p["arm_right"].rotation_euler.x = -.15 * raise_
            p["forearm_right"].rotation_euler.z = (-.35 + .55 * math.sin(phase * math.tau * 3)) * raise_
            p["body"].rotation_euler.z = .05 * raise_
            p["head"].rotation_euler.z = -.05 * raise_
        if clip == "Bow":
            # A deep, unhurried bow from the waist, hands low, then upright.
            bow = math.sin(math.pi * phase) ** 2
            p["body"].rotation_euler.x = .62 * bow
            p["head"].rotation_euler.x = .18 * bow
            p["root"].location.y = -.03 * bow
            for side in ("left", "right"):
                p["arm_" + side].rotation_euler.x = .18 * bow
                p["forearm_" + side].rotation_euler.x = -.2 * bow
        if clip == "Cheer":
            # Both arms thrown up with three small hops.
            up = math.sin(math.pi * min(1, phase * 1.25)) ** .5
            hop = abs(math.sin(phase * math.tau * 1.5)) * up
            p["root"].location.y = .06 * hop
            p["arm_left"].rotation_euler.z = 2.6 * up
            p["arm_right"].rotation_euler.z = -2.6 * up
            for side, sign in [("left", 1), ("right", -1)]:
                p["forearm_" + side].rotation_euler.z = sign * .25 * up * (1 - hop)
            # The head lifts to look up as the arms go up.
            p["head"].rotation_euler.x = -.12 * up
            for side in ("left", "right"):
                p["leg_" + side].rotation_euler.x = .25 * hop
        if clip == "Clap":
            # Hands meet in front of the chest four times.
            reach = math.sin(math.pi * phase) ** .5
            beat = .5 + .5 * math.cos(phase * math.tau * 4)
            for side, sign in [("left", 1), ("right", -1)]:
                p["arm_" + side].rotation_euler.x = -1.05 * reach
                p["arm_" + side].rotation_euler.z = sign * (-.42 + .32 * beat) * reach
                p["forearm_" + side].rotation_euler.x = -.55 * reach
            p["head"].rotation_euler.x = .04 * reach
        if clip == "Think":
            # A hand to the chin and a thoughtful tilt, the other arm across the waist.
            hold = math.sin(math.pi * min(1, phase * 1.15)) ** .4
            rub = math.sin(phase * math.tau * 2) * hold
            # Forward first, then a turn about the vertical brings the hand to the chin.
            p["arm_right"].rotation_euler.x = -1.25 * hold
            p["arm_right"].rotation_euler.y = .7 * hold
            p["forearm_right"].rotation_euler.x = -2.0 * hold
            p["forearm_right"].rotation_euler.z = .04 * rub
            p["arm_left"].rotation_euler.x = -.32 * hold
            p["arm_left"].rotation_euler.z = -.18 * hold
            p["forearm_left"].rotation_euler.x = -1.35 * hold
            p["head"].rotation_euler.x = .1 * hold
            p["head"].rotation_euler.z = .1 * hold
        if clip == "Shrug":
            # Open palms turned outward at the hips, with a tilt of the head.
            up = math.sin(math.pi * phase) ** .7
            p["root"].location.y = .015 * up
            for side, sign in [("left", 1), ("right", -1)]:
                p["arm_" + side].rotation_euler.z = sign * .32 * up
                p["arm_" + side].rotation_euler.x = -.2 * up
                p["forearm_" + side].rotation_euler.x = -1.0 * up
                p["forearm_" + side].rotation_euler.z = sign * .55 * up
            p["head"].rotation_euler.z = .14 * up
            p["head"].rotation_euler.x = .04 * up
        if clip == "Beckon":
            # The right hand reaches forward and draws someone near, twice.
            reach = math.sin(math.pi * phase) ** .5
            curl = (.5 - .5 * math.cos(phase * math.tau * 2)) * reach
            p["arm_right"].rotation_euler.x = -1.35 * reach
            p["forearm_right"].rotation_euler.x = (-.15 - 1.05 * curl) * reach
            p["body"].rotation_euler.x = .04 * curl
            p["head"].rotation_euler.x = .05 * reach
        if clip == "Yes":
            # Three nods.
            nod = max(0, math.sin(phase * math.tau * 3)) * math.sin(math.pi * phase) ** .5
            p["head"].rotation_euler.x = .3 * nod
            p["body"].rotation_euler.x = .02 * nod
        if clip == "No":
            # Three shakes of the head.
            shake = math.sin(phase * math.tau * 3) * math.sin(math.pi * phase) ** .5
            p["head"].rotation_euler.y = .45 * shake
        if clip == "Listen":
            # Attentive: a slight lean, two gentle nods and hands clasped low.
            nod = max(0, math.sin(phase * math.tau * 2)) ** 2
            p["head"].rotation_euler.x = .05 + .06 * nod
            p["head"].rotation_euler.z = .04 * math.sin(phase * math.tau)
            p["body"].rotation_euler.x = .03 + .008 * wave
            p["root"].rotation_euler.z = .01 * math.sin(phase * math.tau)
            for side in ("left", "right"):
                p["arm_" + side].rotation_euler.x = -.22
                p["forearm_" + side].rotation_euler.x = -.55
        if clip == "Respond":
            # Both hands open outward as the speaker explains, then settle.
            reach = math.sin(math.pi * phase) ** 2
            beat = math.sin(phase * math.tau * 2) * reach
            p["arm_left"].rotation_euler.x = -.5 * reach
            p["forearm_left"].rotation_euler.x = -.6 * reach
            p["arm_left"].rotation_euler.z = .2 * reach
            p["arm_right"].rotation_euler.x = -.36 * reach
            p["forearm_right"].rotation_euler.x = -.5 * reach - .08 * beat
            p["arm_right"].rotation_euler.z = -.14 * reach
            p["head"].rotation_euler.z = -.07 * reach
            p["head"].rotation_euler.x = -.04 * beat
            p["body"].rotation_euler.z = -.025 * reach
        if clip in ("Sit", "Row"):
            for side in ("left", "right"):
                p["thigh_" + side].rotation_euler.x = -1.25
                p["leg_" + side].rotation_euler.x = 1.2
            p["root"].location.y = -.43
            p["robe"].rotation_euler.x = -1.1
            p["robe"].scale.y = .85
            if clip == "Row":
                p["body"].rotation_euler.x = wave*.12
                for side in ("left", "right"):
                    p["arm_" + side].rotation_euler.x = -.7 + wave*.27
                    p["forearm_" + side].rotation_euler.x = -.5 - wave*.3
        if clip == "Haul":
            p["body"].rotation_euler.x = -.14 - .1*wave
            for side, sign in [("left", 1), ("right", -1)]:
                p["arm_" + side].rotation_euler.x = -.95 + sign*wave*.2
                p["forearm_" + side].rotation_euler.x = -.8
        if clip in ("Recline", "Rise"):
            amount = 1 if clip == "Recline" else 1 - min(phase*1.5, 1)
            p["root"].rotation_euler.x = -math.pi/2 * amount
            p["root"].location.y = .12*amount
            if clip == "Rise" and name in RISERS:
                rise(p, 1-amount)
        if clip == "Use":
            p["body"].rotation_euler.x = .12
            p["forearm_right"].rotation_euler.x += wave*.2
        if clip in ("FrameCarry", "TouchFrame"):
            # The forearms extend toward -Y, the modeled actor's front. Hand
            # centers meet the 0.84 m handrails with actors 0.93 m from center.
            for side in (("left", "right") if clip == "FrameCarry" else ("right",)):
                p["arm_" + side].rotation_euler.x = -.45
                p["forearm_" + side].rotation_euler.x = -.40
        if clip == "Command":
            # Mark 4:39: his arm goes out over the water and stays there as the wind ceases.
            out = min(phase/.6, 1)
            out = out*out*(3-2*out)
            p["arm_left"].rotation_euler.x = -1.62*out
            # Forward first, then a turn about the vertical takes it over the side.
            p["arm_left"].rotation_euler.y = .45*out
            p["forearm_left"].rotation_euler.x = -.10*out
            p["body"].rotation_euler.y = .10*out
            p["head"].rotation_euler.x = -.05*out
        if clip == "Signal":
            # Luke 5:7: the net held in one hand, he beckons over his shoulder with the other.
            swing = math.sin(phase*math.tau*2)
            p["body"].rotation_euler.x = -.10
            p["body"].rotation_euler.y = .30
            p["head"].rotation_euler.y = .55
            p["head"].rotation_euler.x = -.08
            p["arm_left"].rotation_euler.x = -.95 + .07*math.sin(phase*math.tau)
            p["forearm_left"].rotation_euler.x = -.8
            p["arm_right"].rotation_euler.z = -2.35
            p["arm_right"].rotation_euler.x = -.15
            p["forearm_right"].rotation_euler.z = -.25 + .42*swing
        if clip == "Kneel":
            p["root"].location.y = -.38
            p["robe"].scale.y = .68
            p["body"].rotation_euler.x = .10
            for side in ("left", "right"):
                p["thigh_" + side].rotation_euler.x = -.15
                p["leg_" + side].rotation_euler.x = 1.70
                p["arm_" + side].rotation_euler.x = -.25
        if clip == "Wash":
            # Knelt at the water's edge, drawing the net to and fro through it in both hands.
            p["root"].location.y = -.38
            p["robe"].scale.y = .68
            p["body"].rotation_euler.x = .98 + .05*wave
            p["head"].rotation_euler.x = -.25
            for side, sign in [("left", 1), ("right", -1)]:
                p["thigh_" + side].rotation_euler.x = -.15
                p["leg_" + side].rotation_euler.x = 1.70
                p["arm_" + side].rotation_euler.x = -1.12 + sign*wave*.24
                p["forearm_" + side].rotation_euler.x = -.15 - sign*wave*.2
        # Finite practical gestures. All settle at the neutral pose; Carry is
        # sampled separately after pickup, so a stationary traveler never steps.
        if clip in ("PickUp", "PutDown", "Repair"):
            reach = math.sin(math.pi * phase) ** 2
            p["body"].rotation_euler.x = .32 * reach
            p["head"].rotation_euler.x = .12 * reach
            p["root"].location.y = -.12 * reach
            for side in ("left", "right"):
                p["thigh_" + side].rotation_euler.x = -.15 * reach
                p["leg_" + side].rotation_euler.x = .26 * reach
                p["arm_" + side].rotation_euler.x = -.72 * reach
                p["forearm_" + side].rotation_euler.x = -.55 * reach
            if clip == "PickUp":
                p["forearm_right"].rotation_euler.x -= .30 * reach * phase
            if clip == "PutDown":
                p["forearm_left"].rotation_euler.x -= .28 * reach * (1-phase)
            if clip == "Repair":
                p["forearm_right"].rotation_euler.x += .28 * math.sin(phase*math.tau*2) * reach
                p["body"].rotation_euler.z = .06 * math.sin(phase*math.tau) * reach
        if clip == "SitDown":
            # Ease down, hold a readable seat, then stand. No accumulated root motion.
            amount = min(phase/.25, 1, (1-phase)/.25)
            amount = amount*amount*(3-2*amount)
            p["root"].location.y = -.35 * amount
            p["robe"].rotation_euler.x = -1.1 * amount
            p["robe"].scale.y = 1 - .15 * amount
            for side in ("left", "right"):
                p["thigh_" + side].rotation_euler.x = -1.25 * amount
                p["leg_" + side].rotation_euler.x = 1.2 * amount
                p["forearm_" + side].rotation_euler.x = -.45 * amount
        if clip in ("Bow", "Greet", "PickUp", "PutDown", "Repair", "Haul", "Use", "Kneel", "Wash"):
            # The skirt hangs from the waist as the torso bends or leans back. Carried with it
            # like a plank, its hem swung out behind a bow and bared the legs in front, and
            # rose off the sandals as a hauler leaned back on a rope.
            p["robe"].rotation_euler.x = -.8 * p["body"].rotation_euler.x
        if folds:
            if clip not in ("SitDown", "BenchSit", "Sit", "Row"):
                follow_robe()
            else:
                # Seated from first to last, on a bench or a thwart, or easing down to one.
                held = clip != "SitDown"
                amount = 1 if held else min(phase/.25, 1, (1-phase)/.25)
                amount = amount*amount*(3-2*amount)
                fold = 1 if held else min(phase/.20, 1, (1-phase)/.20)
                fold = fold*fold*(3-2*fold)
                p["root"].location.y = (-.43 if held else -.35) * amount
                # The lap stays level on the thighs while a rower's back leans to and fro.
                p["robe"].rotation_euler.x = -math.pi/2 * fold - p["body"].rotation_euler.x
                p["robe"].scale.y = 1-.15*amount
                p["robe"].scale.z = 1-.84*fold
                for side in ("left", "right"):
                    p["thigh_" + side].rotation_euler.x = -1.25*amount
                    p["leg_" + side].rotation_euler.x = 1.2*amount
                    if clip != "Row":
                        p["arm_" + side].rotation_euler.x = -.45*amount
                        p["forearm_" + side].rotation_euler.x = -.45*amount
                p["seat_satchel"].location.y = .16*amount
                bpy.context.view_layer.update()
                if clip == "SitDown":
                    evaluated = skin.evaluated_get(bpy.context.evaluated_depsgraph_get())
                    mesh = evaluated.to_mesh()
                    minimum = min((evaluated.matrix_world @ mesh.vertices[i].co).z for i in foot_indices)
                    evaluated.to_mesh_clear()
                    p["root"].location.y += max(0, -minimum)
                    bpy.context.view_layer.update()
                knee_y = (p["leg_left"].head.y+p["leg_right"].head.y)/2
                hem = p["seat_hem"]
                hem.matrix = Matrix.LocRotScale(
                    Vector((0, knee_y*.45/(.42*math.sin(1.25)), .55+.35*amount+p["root"].location.y)),
                    hem.bone.matrix_local.to_quaternion(), Vector((1, 1+.3*amount, 1-.65*amount)))

    def kneel_up(share):
        """Mark 4:38: from his seat on the thwart he climbs to his knees on it."""
        held = []
        for clip in ("Sit", "Kneel"):
            pose(clip, 0)
            held.append([(b.rotation_euler.copy(), b.location.copy(), b.scale.copy()) for b in rig.pose.bones])
        t = ease(share)
        for bone, seated, knelt in zip(rig.pose.bones, *held):
            for channel, a, b in zip(("rotation_euler", "location", "scale"), seated, knelt):
                setattr(bone, channel, [x + (y-x)*t for x, y in zip(a, b)])
        # Up off the seat as the shins fold back over it, leaning on his hands.
        clear = math.sin(math.pi*t)
        rig.pose.bones["root"].location.y += .30*clear
        rig.pose.bones["body"].rotation_euler.x += .30*clear
        for side in ("left", "right"):
            rig.pose.bones["leg_" + side].rotation_euler.x += .35*clear

    scene.render.fps = 30
    for clip, duration in CLIPS.items():
        specialist = {"FrameCarry": "bearer", "TouchFrame": "jesus", "Command": "jesus", "Signal": "simon", "KneelUp": "john"}
        specialist.update({clip: "traveler" for clip in EMOTE_CLIPS})
        if clip in specialist and name != specialist[clip]:
            continue
        if clip == "BenchSit" and name not in BENCH_ACTORS:
            continue
        if clip == "Wash" and name not in FISHERMEN:
            continue
        # These are found seated; only the traveler is ever seen to sit down.
        if clip == "SitDown" and name in ("amos",) + BOATMEN:
            continue
        rig.animation_data_create()
        rig.animation_data.action = None
        for track in rig.animation_data.nla_tracks:
            track.mute = True
        steps = duration if name in ("traveler", "villager") and clip == "SitDown" \
            else 30 if clip == "Rise" and name in RISERS else 18 if clip == "KneelUp" else 8
        action = None
        for step in range(steps+1):
            frame = 1 + duration*step/steps
            rig.animation_data.action = None
            if clip == "KneelUp":
                kneel_up(step/steps)
            else:
                pose(clip, step/steps)
            rig.animation_data.action = action
            for bone in rig.pose.bones:
                bone.keyframe_insert("rotation_euler", frame=frame, group=bone.name)
                bone.keyframe_insert("location", frame=frame, group=bone.name)
                bone.keyframe_insert("scale", frame=frame, group=bone.name)
            action = rig.animation_data.action
        action = rig.animation_data.action
        action.name = name + "_" + clip
        slot = getattr(rig.animation_data, "action_slot", None)
        track = rig.animation_data.nla_tracks.new()
        track.name = clip
        strip = track.strips.new(clip, 1, action)
        if slot is not None:
            strip.action_slot = slot
        rig.animation_data.action = None
    pose("Idle", 0)
    for track in rig.animation_data.nla_tracks:
        track.mute = False
    scene.frame_set(1)
    bpy.ops.object.select_all(action="DESELECT")
    for obj in [rig, skin, socket]:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = rig
    if export_file:
        bpy.ops.export_scene.gltf(
            filepath=os.path.join(output, name + ".glb"), export_format="GLB",
            use_selection=True, use_active_scene=True, export_cameras=False, export_lights=False,
            export_yup=True, export_animations=True, export_animation_mode="NLA_TRACKS",
            export_force_sampling=True,
        )
    rig.location = ((grid_index % 5)*7, (grid_index // 5)*7, 0)
    parts.clear()
