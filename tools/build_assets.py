"""Rebuild the GLB kit and item sprites with a local Blender executable."""
import json
import os
import pathlib
import shutil
import subprocess
import sys
import tempfile

root = pathlib.Path(__file__).resolve().parents[1]
blender = os.environ.get("BLENDER_BIN") or shutil.which("blender")
if not blender and sys.platform == "darwin":
    blender = "/Applications/Blender.app/Contents/MacOS/Blender"
if not blender or not pathlib.Path(blender).exists():
    sys.exit("Set BLENDER_BIN to your Blender 4.2+ executable.")
env = dict(os.environ, GOSPEL_RPG_ROOT=str(root))
def finalize(models, villager_membership):
    """Pack/prune/share first; apply authored villager channels exactly once last."""
    sys.path.insert(0, str(root / 'tools/blender'))
    from pack_palette import pack_palette
    from prune_channels import prune_channels
    from compact_glb import compact_kit
    from villager_stance import finalize_villager
    for path in sorted(models.glob('*.glb')):
        pack_palette(path)
        prune_channels(path)
    compact_kit(str(models))
    finalize_villager(models / 'villager.glb', villager_membership)


scripts = {
    '--inspect-road': 'inspect_road.py', '--inspect-galilee': 'inspect_galilee.py',
    '--inspect-lake': 'inspect_crossing.py', '--inspect-connection': 'inspect_connection.py',
    '--capernaum': 'capernaum.py', '--inspect-capernaum': 'inspect_capernaum.py',
    '--presence': 'presence.py', '--inspect-presence': 'inspect_presence.py',
    '--items': 'item_icons.py', '--studies': 'studies.py', '--animals': 'animals.py', '--fire': 'fire.py', '--crops': 'crops.py', '--shore': 'shore.py',
    '--markers': 'markers.py', '--walls': 'walls.py',
}
if len(sys.argv) > 2 or (len(sys.argv) == 2 and sys.argv[1] not in scripts and sys.argv[1] != '--rfc011'):
    sys.exit('Usage: build_assets.py ['+' | '.join([*scripts, '--rfc011'])+']')
script = scripts.get(sys.argv[1], 'generate_kit.py') if len(sys.argv) == 2 else 'generate_kit.py'
with tempfile.TemporaryDirectory(prefix='the-way-lake-review-') as output:
    if '--inspect-capernaum' in sys.argv:
        poses=str(pathlib.Path(output)/'capernaum-poses.json')
        subprocess.run(['npm','run','test','--','tests/unit/harbor-staging.test.ts'],cwd=root,env=dict(env,HARBOR_REVIEW_OUTPUT=poses),check=True)
        env['GOSPEL_HARBOR_POSES']=poses
    if '--inspect-lake' in sys.argv:
        poses=str(pathlib.Path(output)/'poses.json')
        subprocess.run(['npm', 'run', 'test', '--', 'tests/unit/lake-staging.test.ts'], cwd=root, env=dict(env, LAKE_REVIEW_OUTPUT=poses), check=True)
        env['GOSPEL_LAKE_POSES']=poses
    if '--inspect-connection' in sys.argv:
        poses=str(pathlib.Path(output)/'connection-poses.json')
        subprocess.run(['npm', 'run', 'test', '--', 'tests/unit/connection-staging.test.ts'], cwd=root, env=dict(env, CONNECTION_REVIEW_OUTPUT=poses), check=True)
        env['GOSPEL_CONNECTION_POSES']=poses
    if sys.argv[1:] != ['--rfc011']:
        subprocess.run([blender, "--background", "--python", str(root / "tools/blender" / script)], env=env, check=True)
    own = {'--animals': ['goat', 'sheep', 'donkey', 'hen', 'duck', 'dog', 'gull', 'cat'],
           '--fire': ['campfire', 'lampstand'], '--crops': ['wheat', 'sheaf', 'vine', 'straw_heap', 'grain_heap', 'threshing_sledge', 'reed_bundle', 'fig_tree', 'beehive', 'fish_rack', 'olive_mill', 'hand_mill', 'loom', 'flour_sack', 'shrub', 'landing_mat', 'olive', 'cypress', 'worktable', 'bench', 'stool', 'crate', 'palm', 'market', 'courtyard_planter', 'door_awning', 'shelf', 'mending_cloth', 'sewing_pouch', 'lashing_cord', 'basket_empty', 'basket_fish', 'bread_basket', 'mooring', 'jug', 'amphora', 'bread_bundle', 'net_folded', 'bread_board', 'split_olive', 'mat_rolled', 'net_cast', 'net_full', 'nets', 'net_workbench', 'reed_screen', 'harbor_bollard', 'supply_rack', 'channel_scoop', 'oar', 'landing_pier', 'procession_frame', 'boat_cushion', 'thread_clue', 'wood_brace', 'cart_handle', 'handcart', 'mat_flat', 'resting_mat', 'low_shelf'],
           '--shore': ['reed_bank', 'cove_headland', 'split_rock', 'rock', 'stone_seat'], '--markers': ['terrace_marker', 'spring_marker'],
           '--walls': ['low_wall', 'exterior_steps', 'quay_stones', 'roof_opening', 'roof_panel', 'well', 'farm_shelter', 'passage_marker', 'oven', 'doorway', 'terrace_wall', 'gate', 'room_wall', 'channel_straight', 'channel_bend', 'water_basin', 'house', 'house_large', 'stone_threshold', 'town_gate', 'wall_footing', 'roof_edge']}
    if len(sys.argv) == 2 and sys.argv[1] in own:
        # The animals, the fire, the crops, the shore, the road's marks and the walls are their own kits: finish only what this pass exported.
        sys.path.insert(0, str(root / 'tools/blender'))
        from pack_palette import pack_palette
        from prune_channels import prune_channels
        from compact_glb import compact
        for name in own[sys.argv[1]]:
            path = root / 'public/assets/models' / (name + '.glb')
            pack_palette(path)
            prune_channels(path)
            compact(path)

if not sys.argv[1:] or sys.argv[1] == '--rfc011':
    # The membership file is generated in this invocation, never a cached ledger.
    with tempfile.TemporaryDirectory(prefix='the-way-villager-source-') as output:
        membership_path = pathlib.Path(output) / 'villager-membership.json'
        # Order matters: later passes replace earlier exports with the same name.
        for recipe in ['capernaum.py', 'presence.py', 'characters.py', 'vegetation.py', 'architecture.py', 'animals.py', 'fire.py', 'crops.py', 'shore.py', 'markers.py', 'walls.py']:
            if sys.argv[1:] and recipe == 'capernaum.py':
                continue
            recipe_env = dict(env, GOSPEL_RUN_CHARACTERS='1')
            if recipe == 'characters.py':
                recipe_env.update(GOSPEL_DEFER_VILLAGER_STANCE='1',
                                  GOSPEL_VILLAGER_MEMBER_OUTPUT=str(membership_path))
            subprocess.run([blender, '--background', '--python', str(root / 'tools/blender' / recipe)],
                           env=recipe_env, check=True)
        membership = json.loads(membership_path.read_text())
        finalize(root / 'public/assets/models', membership)
        # Sprites render the final exported models, never temporary workshop parts.
        for pictures in ['item_icons.py', 'studies.py']:
            subprocess.run([blender, '--background', '--python', str(root / 'tools/blender' / pictures)],
                           env=env, check=True)
