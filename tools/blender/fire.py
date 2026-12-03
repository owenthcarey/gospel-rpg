"""A fisherman's driftwood fire for the evening shore.

One static prop: a ring of stones, an ash bed, charred logs leaned together and a few
embers. The flames, the glow on the ground and the smoke are drawn by the game, so this
is only what is left when the fire is out. Run through Blender MCP or
`npm run assets:build:fire`. Existing user scenes are preserved.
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
REPORT = ROOT / 'artifacts/fire'
sys.path.insert(0, str(ROOT / 'tools/blender'))
import kit_common
import shading
for module in (shading, kit_common):
    importlib.reload(module)
from kit_common import beam, cone, ico

# Linear colours. The embers are as bright as vertex colour allows; the game adds the light.
FIRE_PALETTE = {
    'char': ('charred_wood', (.045, .036, .03)),
    'ash': ('wood_ash', (.30, .29, .27)),
    'ember': ('ember', (.95, .22, .02)),
    'driftwood': ('driftwood', (.36, .30, .22)),
}


def roughen(obj, rng, amount):
    for v in obj.data.vertices:
        v.co += Vector((rng.uniform(-amount, amount), rng.uniform(-amount, amount),
                        rng.uniform(-amount, amount) * .6))
    obj.data.update()
    return obj


def campfire():
    rng = random.Random(6021)
    # Stones set in a ring, no two alike, with a gap toward the lake where the wind comes in.
    for i in range(9):
        a = i * math.tau / 9 + rng.uniform(-.08, .08)
        r = .46 + rng.uniform(-.03, .03)
        s = rng.uniform(.085, .13)
        roughen(ico('fire_stone', (math.cos(a) * r, math.sin(a) * r, s * .55),
                    (s * 1.15, s, s * .8), 'stone' if i % 3 else 'pebble', 1), rng, s * .14)
    cone('fire_ash', (0, 0, .02), .40, .34, .04, 'ash', 9)
    # Four logs leaned together over the middle, burnt black where they meet.
    for i in range(4):
        a = i * math.tau / 4 + .4
        foot = Vector((math.cos(a) * .36, math.sin(a) * .36, .06))
        top = Vector((math.cos(a + 2.6) * .07, math.sin(a + 2.6) * .07, .30))
        mid = foot.lerp(top, .5)
        beam('fire_log', foot, mid, .055, 'driftwood', 6, .92)
        beam('fire_log_burnt', mid, top, .05, 'char', 6, .8)
    # A spare length of driftwood lying outside the ring, for later.
    beam('fire_spare', (.62, -.34, .05), (.86, .22, .05), .05, 'driftwood', 6, .85)
    for i in range(5):
        a = i * 1.9 + .3
        r = .09 + (i % 3) * .06
        roughen(ico('fire_ember', (math.cos(a) * r, math.sin(a) * r, .055), (.05, .045, .03), 'ember', 1),
                rng, .008)


def build():
    for folder in (OUT, REPORT):
        folder.mkdir(parents=True, exist_ok=True)
    prior = bpy.context.window.scene
    original = sorted(o.name for o in prior.objects)
    shaded = []
    try:
        scene = kit_common.begin('The Way - fire workshop')
        for key, (name, color) in FIRE_PALETTE.items():
            kit_common.M[key] = kit_common.mat(name, color)
        campfire()
        # A light bake: the fire lights its own hollow, so it must not read as a dark pit.
        kit_common.export_static('campfire', str(OUT), report=shaded, strength=.2)
        bpy.data.libraries.write(str(ROOT / 'assets/source/fire-kit.blend'), {scene},
                                 fake_user=True, compress=True)
        path = OUT / 'campfire.glb'
        report = {
            'blender': bpy.app.version_string,
            'exports': [{'id': 'campfire', 'bytes': path.stat().st_size,
                         'sha256': hashlib.sha256(path.read_bytes()).hexdigest()}],
            'shading': shaded,
        }
        (REPORT / 'fire.json').write_text(json.dumps(report, indent=2) + '\n')
    finally:
        bpy.context.window.scene = prior
        assert sorted(o.name for o in prior.objects) == original
    return ['campfire']


if __name__ == '__main__':
    print(json.dumps(build()))
