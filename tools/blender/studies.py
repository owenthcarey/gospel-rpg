"""Pictures of the two road markers for their close inspection, from the shipped models.

Run with Blender MCP or `python3 tools/build_assets.py --studies`. Each marker is seen from the
south, a little above, so its carved branch points left to the west as the words beside it say.
The pictures are drawn at their own size in the inspection, pixel for pixel, with the hard edge
and dark outline the satchel's sprites have (`classic_edge`). No model is modified.
"""
import json
import os
import sys
from pathlib import Path

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(os.environ.get('GOSPEL_RPG_ROOT') or Path(__file__).resolve().parents[2]) / 'tools/blender'))
from item_icons import ROOT, classic_edge, enum_value

OUT = Path(os.environ.get('GOSPEL_STUDY_OUTPUT') or ROOT / 'public/assets/studies')
WIDTH, HEIGHT = 440, 208
STUDIES = ['spring_marker', 'terrace_marker']
# From the south, looking down on the ground at the stones' feet.
VIEW = Vector((.12, -3.0, 1.25)).normalized()


def run(names=None):
    OUT.mkdir(parents=True, exist_ok=True)
    prior = bpy.context.window.scene
    original = sorted(obj.name for obj in prior.objects)
    scene = bpy.data.scenes.new('The Way - road marker studies')
    bpy.context.window.scene = scene
    made = []
    try:
        scene.render.engine = 'BLENDER_EEVEE' if bpy.app.version >= (5, 0, 0) else 'BLENDER_EEVEE_NEXT'
        scene.render.resolution_x, scene.render.resolution_y = WIDTH, HEIGHT
        scene.render.resolution_percentage = 100
        scene.render.film_transparent = True
        # One sample's color a pixel: faces meet on whole pixels, as they do in the world.
        scene.render.filter_size = .01
        settings = scene.render.image_settings
        settings.file_format = enum_value(settings, 'file_format', 'WEBP')
        settings.color_mode = enum_value(settings, 'color_mode', 'RGBA')
        settings.quality = 100
        scene.view_settings.view_transform = enum_value(scene.view_settings, 'view_transform', 'Standard')
        scene.world = bpy.data.worlds.new('Study ambient')
        scene.world.use_nodes = True
        background = next(node for node in scene.world.node_tree.nodes if node.type == 'BACKGROUND')
        background.inputs['Color'].default_value = (.62, .64, .62, 1)
        background.inputs['Strength'].default_value = .75
        light_data = bpy.data.lights.new('Study sun', enum_value(bpy.types.Light, 'type', 'SUN'))
        light_data.energy = 2.2
        light_data.angle = .02
        light = bpy.data.objects.new('Study sun', light_data)
        light.rotation_euler = (-Vector((-3, -3, 5))).to_track_quat('-Z', 'Y').to_euler()
        scene.collection.objects.link(light)
        camera_data = bpy.data.cameras.new('Study camera')
        camera_data.type = enum_value(camera_data, 'type', 'ORTHO')
        camera = bpy.data.objects.new('Study camera', camera_data)
        scene.collection.objects.link(camera)
        scene.camera = camera
        rotation = (-VIEW).to_track_quat('-Z', 'Y')
        right, up = rotation @ Vector((1, 0, 0)), rotation @ Vector((0, 1, 0))
        camera.rotation_euler = rotation.to_euler()
        for name in STUDIES:
            if names and name not in names:
                continue
            before = set(scene.objects)
            bpy.ops.import_scene.gltf(filepath=str(ROOT / 'public/assets/models' / (name + '.glb')))
            imported = set(scene.objects) - before
            bpy.context.view_layer.update()
            points = [obj.matrix_world @ vertex.co
                      for obj in imported if obj.type == 'MESH' for vertex in obj.data.vertices]
            across = [point.dot(right) for point in points]
            upward = [point.dot(up) for point in points]
            camera.location = (right * ((min(across) + max(across)) / 2)
                               + up * ((min(upward) + max(upward)) / 2) + VIEW * 20)
            camera_data.ortho_scale = 1.06 * max(max(across) - min(across),
                                                 (max(upward) - min(upward)) * WIDTH / HEIGHT)
            path = OUT / (name.replace('_', '-') + '.webp')
            scene.render.filepath = str(path)
            bpy.ops.render.render(write_still=True, scene=scene.name)
            classic_edge(path)
            made.append({'model': name, 'bytes': path.stat().st_size})
            for obj in imported:
                obj.hide_render = True
        return {'blender': bpy.app.version_string, 'size': [WIDTH, HEIGHT], 'studies': made}
    finally:
        bpy.context.window.scene = prior
        for obj in list(scene.objects):
            bpy.data.objects.remove(obj, do_unlink=True)
        bpy.data.scenes.remove(scene)
        assert sorted(obj.name for obj in prior.objects) == original


if __name__ == '__main__':
    print(json.dumps(run()))
