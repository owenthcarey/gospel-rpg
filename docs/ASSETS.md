# Asset production

The 121 checked-in GLBs, fifteen matching WebP portraits and thirteen transparent item sprites are ready to use. RFC-011 rebuilt the whole catalog through Blender MCP with baked shading, new people and vegetation; see [A World in Light](#a-world-in-light-rfc-011) below. Blender is needed only for rebuilding. The chapter kits were produced and inspected through Blender MCP with **Blender 5.2.1 LTS**. The Road to Nain workshop and eleven affected exports were recreated through MCP after restoring its addon connection; see the [rebuild record](verification/road-to-nain-mcp.json). No external models, textures or generation services are required.

`tools/blender/generate_kit.py` creates a separate workshop scene, preserves unrelated scenes, and writes only the workshop and its dependencies to `assets/source/galilee-kit.blend`. `rigging.py` supplies character skeletons and clips. Geometry uses meters, flat shading and matte materials, applied mesh transforms, selected-object export, and glTF Y-up coordinates.

## Rebuild

```sh
npm run assets:build
# For a nonstandard Blender location:
BLENDER_BIN=/path/to/blender npm run assets:build
```

The recipe uses Blender 4.2+ APIs; the checked-in exports were verified with 5.2.1. Rebuilding with another version requires the asset tests and visual checks below.

`npm run assets:build` runs, in order, `generate_kit.py`, `capernaum.py`, `presence.py`, `characters.py`, `vegetation.py`, `architecture.py` and `animals.py` headlessly, then the pure-Python finalize: `pack_palette.py`, `prune_channels.py` and `compact_glb.py` over every model, followed by `villager_stance.py` on the villager only. Fresh source-part membership and the actual exported socket name are transferred from the character build through one temporary file. The stance pass runs exactly once after compaction. `item_icons.py` renders the finalized props afterward. Later recipes replace earlier exports with the same name. `npm run assets:build -- --rfc011` reruns only the RFC-011 recipes, the finalize and the item sprites.

Via Blender MCP's Python execution tool (the RFC-011 production path), run each recipe in the live session; every recipe creates its own workshop scene and restores the scene that was open:

```python
import os, sys, runpy
root = '/absolute/path/to/gospel-rpg'
os.environ['GOSPEL_RPG_ROOT'] = root
sys.path.insert(0, os.path.join(root, 'tools/blender'))
for name in ['kit_common', 'shading', 'rigging', 'villager_stance', 'characters']:
    sys.modules.pop(name, None)  # Pick up recipe edits in an already-running session.
source = {}
for recipe in ['generate_kit.py', 'capernaum.py', 'presence.py', 'characters.py', 'vegetation.py']:
    if recipe == 'characters.py':
        import characters
        characters.build(report=source)  # Export the base rig and fresh membership.
    else:
        runpy.run_path(os.path.join(root, 'tools/blender', recipe), run_name='__main__')
from pathlib import Path
from pack_palette import pack_palette
from prune_channels import prune_channels
from compact_glb import compact_kit
from villager_stance import finalize_villager
models = Path(root) / 'public/assets/models'
for path in sorted(models.glob('*.glb')):
    pack_palette(path)
    prune_channels(path)
compact_kit(models)
finalize_villager(models / 'villager.glb', source['villager'])
characters.portraits()
```

Long recipes can outlast the MCP request timeout while Blender keeps working. Keep the fresh `source` report from this invocation until the pure passes finish; do not substitute a cached membership ledger. The complete example above finalizes before rendering portraits. `characters.run()` handles its own pack/prune, villager compaction and stance pass for standalone use; do not finalize that result again.

For a selective character rebuild, collect the same report and finalize only the returned exports:

```python
source = {}
built = characters.build(['villager'], report=source)
for name in built:
    path = characters.OUT / (name + '.glb')
    pack_palette(path)
    prune_channels(path)
    from compact_glb import compact
    compact(path)
if 'villager' in built:
    finalize_villager(characters.OUT / 'villager.glb', source['villager'])
```

This recreates the complete fifteen-actor base workshop while exporting only the selected GLBs. Unselected shipped models remain untouched. Set `GOSPEL_MODEL_OUTPUT` to a fresh staging directory before importing or reloading `characters`; its output paths are fixed at import. The build also writes `assets/source/people-kit.blend` under `GOSPEL_RPG_ROOT`. To confine that workshop too, set `GOSPEL_RPG_ROOT` to a staged root containing the copied recipe and its dependencies before import or reload. Install only the fully validated final file. The new pass accepts only the original fourteen-joint villager; an already processed stance16 input is rejected. Run no additional palette/prune/compaction passes afterward on the exact serialized reproduction path.

## Model contracts

- Fifteen skinned actors: traveler, Simon, Miriam, Jesus, village neighbor, James, John, Hannah, Amos, Ruth, a bearer, the healed man, a widow, a young man and Leah. Ezra uses the neighbor model; Tamar, Neri and Adina reuse Ruth, Amos and Hannah.
- Shared twelve-bone base rig, with rigid per-part weights that preserve the chunky silhouettes. Named clips: `Idle`, `Walk`, `Carry`, `Gesture`, `Sit`, `Row`, `Haul`, `Kneel`, `Recline`, `Rise`, `MatCarry`, `Use`, `PickUp`, `PutDown`, `Repair`, `SitDown`, `Greet`, `Listen`, `Respond`. Traveler and villager add two rigid cloth/accessory joints and the specialized `BenchSit` clip. The traveler also exports nine emote clips, `Wave`, `Bow`, `Cheer`, `Clap`, `Think`, `Shrug`, `Beckon`, `Yes` and `No`, played from the Emotes tab (`rigging.py` `EMOTE_CLIPS`); they were added through Blender MCP with selective traveler rebuilds, the first of which also refreshed its chathead. The later five were posed by rendering each clip from three angles in a separate review scene; `Think` turns the raised upper arm about its own vertical axis so the hand meets the chin. The final villager export adds two child foot joints after packing: only the three moving clips gain the authored stance datum, with matching carry-socket translation; every other clip retains its finite root values and explicit neutral foot/socket resets. `people-kit.blend` remains the original fourteen-joint villager workshop; `villager_stance.py` is the canonical source for its final exported articulation. Blender NLA tracks export each clip; Babylon samples them independently per actor. This is skeletal animation with deliberately restrained deformation, not cloth simulation.
- Every actor exports `carry_socket`; the traveler uses it for baskets, jugs, tools and the sewing pouch. The boat exports `seat_front`, `seat_middle`, `seat_back`, `net_socket`, `oar_left`, and `oar_right` attachment transforms.
- Separate oar, empty/full basket, folded/cast/full net, bread bundle, mooring coil and landing mat models support persistent interactions and staged scenes.
- The original houses, market, three tree types, boat, net rack, crate, amphora, reeds, rock and well remain in the kit.

`src/content/assets.ts` is the shipped manifest; `src/content/inventories.ts` composes exploration inventories from regional layout, actors and activity props. An actor's visual wrapper compensates for Blender's forward direction after Babylon's left-handed glTF conversion. Boat and prop orientation must be checked separately; do not apply the actor correction to every model.

## Verify and hand off

```sh
npm run test -- tests/unit/assets.test.ts
```

Tests inspect every GLB for local buffers, expected model structure, bounds and geometry budgets. Actor checks cover skins, joints/weights, all nineteen shared clips, each actor’s declared specialized clips and their animated values; attachment names are checked on actors and boats. The full kit must stay under the RFC-010 allowance of 7.5 MiB, actors under 5,000 triangles each and props under 10,000.

Inspect the Blender viewport and the actual Babylon view. Check front direction, feet, seated/kneeling height, carried basket, readable net silhouettes, both graphics settings and reduced motion. Phone captions must leave the action visible. Screenshot fixtures exercise lowering, abundance, partners, astonishment and calling on desktop and phone layouts.

Keep geometry near the origin and update collision footprints with changed environment dimensions. Commit the recipe, source `.blend`, and derived GLBs together. Workshop object numbering can vary with other open scenes; reproducibility means the same asset contracts and geometry, not byte-identical Blender metadata. Record external licenses in `CREDITS.md` before adding external assets.

`tests/fixtures/villager-foot-membership.json` pins the approved packed villager's exact bytes, SHA-256 and ordered lower-leg, foot and sole vertex identities. `tests/unit/npc-locomotion-clearance.test.ts` rejects a different artifact before its geometry checks, including a rebuild with only metadata changes. Keep that strict pin. Before promoting a fresh villager, independently review its final packed geometry and validate or rederive the ordered membership from its fresh source components and bottom polygons. Update the fixture's artifact identity, membership and provenance together with the reviewed GLB; retain proven unchanged vertex identities.

## Inventory item sprites

`tools/blender/item_icons.py` imports the shipped quest and carry props into an isolated Blender workshop and renders **64 × 64** transparent WebP sprites. Oblique orthographic views, the existing vertex palette and a small dark silhouette edge keep the objects readable in compact satchel slots. `classic_edge` then gives each render the classic inventory finish: hard alpha, a one-pixel black outline and a dark shadow pixel down and to the right, saved as lossless WebP. All geometry is original; the renders use the existing props without modifying models, animations, item identifiers or saved ownership. `assets/source/items-kit.blend` preserves the imported meshes, lighting and camera setup.

The thirteen files in `public/assets/items/` total **36,522 bytes**. They were rendered again from the shipped models once the jug, the baskets, the pouch, the cord, the bread and the net had been rebuilt, so what the traveler carries looks as it does in the world; the filled jug's water fills the highest level face that looks up, the thrown jug's mouth set inside its lip. `src/ui/item-art.ts` maps the two satchel items, the episode basket and all eleven carry identifiers onto these sprites. The empty jug keeps its dark interior; filled and resting-place water jugs share a separate sprite with a matte blue surface inside the mouth. Both retain the same prop silhouette and orthographic framing. The water material exists only in the icon workshop; the shipped game model stays unchanged. Asset URLs respect the deployment base, and sprites are requested only when an item is displayed.

Rebuild just the sprites with `npm run assets:build -- --items`, or execute `item_icons.py` through Blender MCP using the root and `runpy` pattern above. The recipe restores the previous open scene in `finally`; it writes only its own workshop to the source file. `GOSPEL_ITEM_OUTPUT` can redirect the rendered images, and generation reports stay in ignored `artifacts/rfc011/`.

`tests/unit/item-icons.test.ts` checks that every existing satchel/carried item has an image, no unused sprite files ship, every WebP declares a transparent 64 px canvas, each file stays below 6 KiB and the set stays below **48 KiB**. The evidence checker recognizes only WebP files directly inside this production item directory; review captures still require the review manifest or an ignored artifacts destination.

```sh
npm run test -- tests/unit/item-icons.test.ts tests/unit/evidence.test.ts
```

## Through the Roof kit

RFC-002 introduced a **53-GLB kit: 12 actor variants and 41 props**. `neighborhood.py` extends the shared workshop with Hannah, Amos, Ruth, a bearer and the healed man; modular walls, doorways, roof panels and opening; gate and exterior steps; oven, tables, benches, stool and shelves; jug, bread basket, handcart, removable handle, mats and flour sack. All are original procedural geometry produced and inspected through Blender MCP in Blender 5.2.1 LTS.

The rig adds `Recline`, `Rise`, `MatCarry`, and `Use` to the original eight clips. Reclining/rising is a restrained whole-body pose; the carried mat uses the existing attachment socket. The four bearer instances remain distinct in the presentation. Babylon staging supplies the ropes and vertical lowering motion; the gameplay checkpoint never depends on animation finishing.

Static meshes now export a single white material with the original palette baked into `COLOR_0`. This keeps repeated props to one material group. Runtime mesh clones share geometry and materials; see the rendering correction below. Actor skins remain separate. Tests require that every static model has one primitive and vertex colors, preventing an all-white export caused by a disconnected Blender vertex-color shader node.

That milestone’s kit was approximately **3.23 MiB**, below the unchanged 5 MiB limit. Every actor remains below 5,000 triangles and every prop below 10,000. The source `.blend`, recipes and derived exports are delivered together. Visual checks cover the modular rooms, supplies, moving companion, lowered mat, standing man, carried mat, both graphics levels and phone captions. The model dimensions and architecture are artistic interpretations, not archaeological measurements.

## Living Capernaum kit

`life.py` adds nine original props: a blue-edged sewing pouch, a thread clue, mending cloth with paired stitches, lashing cord, a wooden brace, loose/lashed/braced benches and loose bench pieces. The complete kit is **62 GLBs: 12 actors and 50 props**, totaling **4,125,896 bytes (3.93 MiB)**. The largest actor has 544 triangles; the largest prop has 2,320. No asset budget was increased.

The shared rig adds four finite clips to all twelve actors. `PickUp` and `PutDown` bend and reach; `Repair` uses both arms; `SitDown` lowers onto the half-meter seat, rests and stands. The runtime samples them using simulation time, stops after one pass, and restores the appropriate idle or held pose. A stationary held object samples `Carry` at its starting frame; walking advances that clip. The seated player’s temporary offset is cosmetic and does not change saved navigation position.

The workshop and exports were rebuilt using Blender MCP in 5.2.1 LTS. The original static exports were retained where geometry was unchanged. `inspect_life.py` independently imports the shipped GLBs into an isolated review scene and renders a pose/prop sheet without overwriting the workshop:

```sh
/Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python tools/blender/inspect_life.py
```

The script accepts `GOSPEL_RPG_ROOT` and `GOSPEL_REVIEW_OUTPUT` for alternate input/output paths. Inspect [the exported prop and pose sheet](verification/living-capernaum-kit.png) alongside the actual game; it checks the pouch socket, clue details, bench variants and sitting height.

### Static scenery correction

Hardware instances created from off-scene asset-container sources could stop drawing when High shadows were disabled. Actors and terrain still drew, hiding the failure from aggregate geometry checks. The runtime now creates mesh clones with shared geometry/materials and independent render lifecycles. F3 reports placed, enabled and recently drawn meshes per asset. The software-rendered image regression also injects invisible static GLBs and requires that damaged scene to fail the reference comparison. Required-object checks cover all six regions at both quality levels.

## Road to Nain kit

`road.py` adds seven props and two actors: a town gate, terrace wall, spring marker, terrace marker, farm shelter, split olive, open procession frame, widow and young man. The full kit is **71 GLBs: 14 actors and 57 props**, totaling **4,951,908 bytes (4.72 MiB)**. All existing geometry is retained, and only the two existing actors that gained specialist clips require changed GLBs. The town gate has weathered stone courses on both faces so the detail remains visible when approaching and leaving it.

The sixteen shared clips remain on every actor. Only the young man exports `SitUp`, only the bearer exports `FrameCarry`, and only Jesus exports `TouchFrame`. The carry/touch poses place hands against the frame’s long rails; the Nain composition holds it 0.84 m above the ground. The sitting-up clip and scene root offset keep the pelvis supported, with legs resting along the frame. Reduced motion selects an established still composition. These are restrained authored poses, not physics or cloth simulation.

The Nain standing compositions and Neri's walk explicitly account for the imported skins facing −Z after the existing actor wrapper. Reclining and seated root poses are calibrated independently. `tests/unit/nain-staging.test.ts` imports the shipped GLBs with Babylon, samples the real deformed skins and measures contact with the frame rails for all eight bearer hands and Jesus's right hand. Blender appearance alone did not catch the reversed runtime orientation; both views are required.

Inspect the shipped models in an isolated Blender scene:

```sh
npm run assets:inspect:road
```

`inspect_road.py` produces a [kit sheet](verification/road-to-nain-kit.png), [frame-contact view](verification/road-to-nain-contact.png), [three sitting-up poses](verification/road-to-nain-poses.png) and [byte inventory](verification/road-to-nain-assets.json). It accepts the same root/output environment variables as the earlier inspection script and can also be executed through Blender MCP. It imports the exported GLBs rather than inspecting only source geometry. The `.blend`, recipe and GLBs are delivered together.

The initial CLI fallback has been replaced. After Blender was reopened, enabling the installed addon and connecting its server restored native MCP access (addon 1.6, protocol 5). MCP rebuilt the full isolated workshop, exported and independently imported the models, rendered the three review sheets, and installed the nine new assets plus the bearer and Jesus clips. The other sixty prior MCP exports remain unchanged. Live review prompted the gate detailing correction. The [rebuild record](verification/road-to-nain-mcp.json) includes hashes for the installed exports, recipes, source and review images. The original Blender scene was preserved. Asset contracts and acceptance budgets are unchanged.

## Living Galilee kit

`galilee.py` adds Leah and seven functional props: straight and bent channel sections, receiving basin, wooden scoop, supply rack, woven mat and reed screen. The complete kit contains **79 GLBs: 15 actors and 64 props**, totaling **5,230,036 bytes**, below the unchanged **5,242,880-byte** cap. Leah shares all sixteen established clips. The three specialist Nain clips remain confined to their original actors. No external assets or licenses were added.

The models and isolated workshop were generated through Blender MCP. Review corrected overlapping channel beds, blocked elbow corners, basin inlets and Babylon handedness. Unchanged historical exports retain their prior bytes; rebuilt metadata need not be identical. Original procedural recipes and the workshop remain the source of all geometry.

```sh
npm run assets:inspect:galilee
npm run test -- tests/unit/assets.test.ts tests/unit/galilee-staging.test.ts
```

`inspect_galilee.py` independently imports the shipped GLBs, preserves unrelated scenes, and produces kit, connected-channel and resting-place sheets and a hashed byte inventory. The original channel sheet (retired from the gallery in RFC-011 and kept in Git history), [historical inventory](verification/living-galilee-assets.json) and [later refined sheets](verification/rfc008/README.md#assets-and-reproducibility) remain in the selected gallery. The same script can run through Blender MCP with `GOSPEL_RPG_ROOT` set. `GOSPEL_REVIEW_OUTPUT` selects another output directory.

The functional channel basis is north/east in game coordinates. Babylon reflects the static import's X axis: bent pieces receive a quarter-turn basis correction before applying the saved turn, and receiving basins face west after a half-turn. Every rendered opening is measured against the solver in tests. Water follows only tested ports and connects through the basin's low inlet. The screen uses authored north/east/south/west sockets; its footprint updates navigation. Mat, jar and screen previews disappear as supplies are placed. Completed travelers use the existing seated/kneeling clips, leaving real companions untouched.

Carried mats/screens are reduced to 42% presentation scale, and the screen rests lower in the grip. A scoop tilt and forward offset keep it readable. Imported skin/prop tests measure hand reach for all four new carried items. These restrained silhouettes are illustrative rather than cloth, water or contact physics. The player blends clip transitions over 0.16 seconds; specialist Gospel poses retain exact sampling.

## Across the Lake kit

`crossing.py` adds five original props: `landing_pier`, `reed_bank` (since rebuilt by the shore kit; see below), `split_rock`, `cove_headland` (also rebuilt by the shore kit) and `boat_cushion`. The full kit has **84 GLBs: 15 actors and 69 props**, totaling **5,128,144 bytes** against the original **5,242,880-byte** cap. The boat, oars, Row/Recline clips and existing shore furniture are reused. Scene-owned fitted seat/platform meshes provide measured support without changing the earlier boat model. Blender MCP generated the workshop and new exports; no downloaded assets or new external licenses were introduced.

`compact_glb.py` reduced the prior 79 models from 5,230,036 to 5,015,744 bytes by sharing identical buffer views, accessors and animation samplers. It verifies resolved mesh attributes, indices, skins, channels, samples, sockets and materials before writing a smaller file. The [baseline comparison](verification/across-the-lake-compaction.json) records exact conservation across all 79 old models. Historical actor bytes change, but their decoded model contracts do not. New-region inventories each remain below 2.5 MiB.

```sh
npm run assets:inspect:lake
npm run test -- tests/unit/lake-staging.test.ts tests/unit/lake.test.ts tests/unit/assets.test.ts
```

The inspection command first imports the actual GLBs through Babylon's loader in geometry tests, then passes the posed meshes to Blender for a matching coordinate review. `inspect_crossing.py` separately imports the five shipped kit GLBs and renders kit, rower and stern views; the [kit](verification/across-the-lake-kit.png) and [rower](verification/across-the-lake-rower.png) are retained. It preserves unrelated scenes. For MCP execution, set `GOSPEL_RPG_ROOT` and `GOSPEL_LAKE_POSES`; generate the latter with `LAKE_REVIEW_OUTPUT=/private/tmp/lake-poses.json npm run test -- tests/unit/lake-staging.test.ts`. `GOSPEL_REVIEW_OUTPUT` can redirect the images. The [inventory](verification/across-the-lake-assets.json) and [contact measurements](verification/across-the-lake-contact.json) accompany the review.

The first review found detached oar grips and a sleeping figure facing away from the cushion in Babylon. Oars now follow the actual exported forearm tips throughout the stroke. The ordinary rower's pelvis meets a fitted seat, with soles at the hull floor. Its waterline keeps the flat exploration water below the interior floor, including while berthed. A corrected stern orientation, platform and scaled cushion support the sleeping figure, while the disciples remain clear of the reclining body. Boat clearance around rocks was enlarged to account for the hull, and visible banks sit beyond the navigable center boundary. These are deliberate staged contacts, not a rigid-body or cloth simulation.

## A Connected Journey kit

RFC-007 adds `passage_marker` and refines `landing_pier` with shallow side strips and pale post caps, keeping both boarding ends open. `connection.py` is an original procedural recipe in the shared isolated workshop. No external assets or generation services are involved. The final **85 GLBs (15 actors, 70 props)** total **5,152,636 bytes**, leaving **90,244 bytes** under the unchanged **5,242,880-byte** cap. The marker is 15,412 bytes; the refined pier is 31,344 bytes. Only those two shipped exports changed; all 83 other GLBs retain their previous bytes.

Land gateways place the marker beside their approach, using a 0.60 × 0.56 m collision footprint checked against imported geometry. Markers become visible with their passages and are included in the local inventory. They are an original game wayfinding convention, without claims about historical sign systems. No markers are placed in navigable water. The return gathering reuses village actors; existing bench seating remains conditional on its separate repair story.

`npm run assets:inspect:connection` runs contact/placement tests, bakes actual Babylon poses and imports them alongside the final marker/pier GLBs in a separate Blender review scene. The implementation used the connected Blender MCP addon for both workshop generation and independent inspection. [Review evidence](verification/connected-journey-assets.json) records source, recipe, model and image hashes. The selected [kit](verification/connected-journey-kit.png), [holding](verification/connected-journey-holding.png) and [seated neighbor](verification/connected-journey-seated.png) renders remain committed. The command also generates working-pose and return-company reviews; browser images in the verification record show the actual gameplay composition.

For MCP inspection, first generate the pose JSON with `CONNECTION_REVIEW_OUTPUT=/absolute/path/poses.json npx vitest run tests/unit/connection-staging.test.ts`, set `GOSPEL_RPG_ROOT` and `GOSPEL_CONNECTION_POSES` in Blender, then execute `tools/blender/inspect_connection.py`. `GOSPEL_REVIEW_OUTPUT` can redirect evidence. Generation and inspection preserve unrelated open scenes and never save them into the workshop.

The completed original shore exposed an existing cost from individually submitted procedural scenery. Its same-material footpaths, small path stones, jetty planks/posts and distant hills now merge into static scene-owned meshes. This retains their geometry and materials while reducing submissions in both quality modes. Actors and exported GLBs retain independent scene-owned clones; the earlier hardware-instance rendering correction remains intact.

## RFC-008 interaction refinements

Blender MCP rebuilt the isolated workshop and refined four existing props: `channel_straight`, `channel_bend`, `water_basin` and `reed_screen`. Inset bands mark actual channel openings without obstructing the water bed. A woven crest and unequal knots face the resting seat and make the screen's orientation visible. The other 81 shipped GLBs retain their previous bytes; no external assets or services were used.

The 85-model kit now totals **5,161,668 bytes**, leaving **81,212 bytes** under the unchanged 5 MiB limit. The twelve-bone character rig, shared clips, triangle caps and explicit region inventories are unchanged. The browser draws the temporary proposal as a broken outline at the authoritative supply socket; it is not a new downloaded model and cannot change collision or saved placement.

[Independent final GLB review](verification/rfc008/README.md) includes the channel composition, resting arrangement and asset-kit render. The JSON asset record hashes every shipped GLB. The actual Babylon geometry tests retain their port/solver, carrying-contact, footing, placement and collision assertions, with added viewport, preview isolation and resource-disposal coverage.

## Capernaum craft kit · RFC-009

Nine original static exports add worn quay stones, a crossing plank, net-working trestle, doorway awning, herb planter, bread board, stone threshold, mooring bollard and wall footing. `tools/blender/capernaum.py` owns an isolated workshop saved in `assets/source/capernaum-kit.blend`. It restores the previous Blender scene even after a failed export. The complete build includes this recipe; a focused rebuild touches only its nine exports:

```sh
npm run assets:build:capernaum
npm run assets:inspect:capernaum
```

MCP generation and independent shipped-export review used Blender 5.2.1 LTS. Set `GOSPEL_MODEL_OUTPUT` explicitly when using an existing Blender process: a previous review session may have set a temporary output directory. The review script also imports actual Babylon posed geometry for both crossing arrangements and ordinary work. [Selected delivery images and SHA-256 hashes](verification/rfc009/README.md) are committed for review. Regenerating the full seven-image review writes to ignored `artifacts/reviews/capernaum/`; set `GOSPEL_REVIEW_OUTPUT` to override that destination. Copy only selected, reviewed evidence into the delivery directory and update its manifest. No historical GLB was changed.

The nine models add **228,424 bytes**, bringing 94 GLBs to **5,390,092 bytes** (about 5.14 MiB), below the explicit 5.5 MiB catalog cap. Per-region increases are 159,504 bytes at the shore, 116,116 in the lanes, 188,696 in the gathering house and 120,976 in the bakehouse. Each is below 192 KiB. Other region inventories and download bytes are unchanged. The gathering house's increase includes the existing ordinary-neighbor actor; it does not use a departed Gospel figure as ambient company.

Static batching is opt-in, per asset and limited to unpickable, unanimated opaque decorations. Shore rocks and repeated new stonework use it. Dynamic cargo, actors, boats and cutaway objects retain independent roots. Draw callbacks remain attached to merged meshes, so diagnostics still distinguish enabled geometry from actual draws. The clone-based loader and four-request limit remain.

The visible front of the final imported actor wrapper is **−Z**. `Actor.face` and walking use the corresponding half-turn; the traveler uses the same convention. Previously compensating Road/Nain callers no longer apply a second correction. Fixed authored presentation rotations and all exported rigs remain unchanged. Actual posed-hand projection tests cover four directions; seated neighbors use a 0.14 m lift and imported geometry checks cover feet and working-hand contact.

## Review output retention

The earlier inspection scripts default to ignored `artifacts/reviews/<collection>/` folders: `living-capernaum`, `road-to-nain`, `living-galilee`, `across-the-lake`, `connected-journey` and `capernaum`. The presence inspection defaults to `artifacts/rfc010/blender/`. `GOSPEL_REVIEW_OUTPUT` overrides these for CLI or Blender MCP runs; clear any stale override before using the defaults. Generated images and reports do not overwrite historical delivery records. Regeneration uses the current shipped models; reproducing an older milestone requires its historical checkout.

Keep source workshops and shipped GLBs in Git. Promote only selected review images into `docs/verification/`, describe their purpose and record their exact bytes and SHA-256 in [the evidence manifest](verification/manifest.json). Follow [the retention policy](verification/README.md) and run `npm run evidence:check` before committing.

## The Way, Brought to Life · RFC-010

`presence.py` refines all fifteen character variants, both plaster houses, the olive tree and modular room wall. Faces gain eyes, brows, ears, lips and hair details; hems, folds, wraps, belts and the traveler's satchel distinguish the silhouettes. Houses retain their footprints and entrances while adding stone courses, roof reeds, parapets and timber. The shared rig adds `Greet`, `Listen` and `Respond`; the three specialist Nain clips retain their owners. Each skin now uses one white material and a vertex palette, leaving rendering headroom for the environment.

```sh
npm run assets:build:presence
npm run assets:inspect:presence
PRESENCE_REVIEW_OUTPUT=/absolute/path/asset-delivery.json npm run test -- tests/unit/presence.test.ts
```

The full `assets:build` runs the base, craft and presence recipes in order. A focused presence rebuild touches its nineteen model exports, fifteen portraits and `assets/source/presence-kit.blend`. The source workshop, generator, shared rig and exported files ship together. `GOSPEL_RPG_ROOT` selects the checkout. Generation explicitly writes its production models, portraits and source there, restoring any previous model-output environment value afterward. Inspection accepts `GOSPEL_REVIEW_OUTPUT` and needs no prior generated report. Use the same Python execution pattern above with `presence.py` or `inspect_presence.py`. Both restore the previously selected scene in `finally` blocks.

Production used the native Blender MCP connection with Blender 5.2.1 LTS, addon 1.6 / protocol 5. The server's protocol-7 warning did not prevent generation, export, independent import or rendering. The original scene with its cube, camera and light was preserved. No addon upgrade, external models or remote generation services were needed.

The resulting **94 models total 6,706,812 bytes (6.40 MiB)** against the explicit **7.5 MiB** ceiling. Only nineteen GLBs changed. The fifteen **192 × 224** transparent portraits total **50,576 bytes**, below their **384 KiB** allowance; the interface requests a portrait only when its recognized speaker is displayed. The largest regional increase is **715,700 bytes** at Capernaum, below **768 KiB**. The [delivery inventory](verification/rfc010/asset-delivery.json) records every model, portrait and regional download with exact hashes and baseline comparisons.

`pack_palette.py` uses core glTF component types: normalized byte colors (maximum channel error 1/510), exactly preserved rigid 0/1 skin weights, and removal of unused UV data from these untextured exports. It does not quantize positions, normals or animation. It requires a single local buffer, untextured materials and non-interleaved supported attributes; it is a recipe for this kit, not a general glTF optimizer. No runtime decoder or compression extension is introduced. Asset, skin, attachment and existing solver/contact tests run against the final packed files.

`inspect_presence.py` independently imports all nineteen shipped GLBs in a separate review scene, renders the kit and featured people, and records hashes and imported mesh/material/triangle counts. `presence.py` also renders portraits from independently imported exports, so the portrait identity is tied to the actual game model. Browser checks remain necessary for lighting, wrapper orientation, camera composition and model-to-world contact. The [review guide](verification/rfc010/README.md) distinguishes Blender inspection, runtime evidence and outstanding human/device review.

## A World in Light (RFC-011)

**Execution path.** The connected Blender MCP server is the Blender Lab connector, which talks to the Blender Lab **MCP** add-on on port 9876. A different third-party add-on ("MCP for Blender", BlenderMCP 1.6) had been listening on the same port with an incompatible protocol, so every call timed out until it was replaced. All RFC-011 recipes were then developed, previewed (isolated `rfc011-workshop` renders) and run through MCP in Blender 5.2.1 LTS, with the user's open scene restored after each run. `npm run assets:build` reproduces the same order headlessly.

**Shared helpers.** `kit_common.py` owns the palette, primitive builders (`box`, `cone`, `ico`, `beam`), surfaces of revolution (`lathe`), body-following cloth panels (`drape`), palette-colour export and static export. Recipes import it instead of executing or parsing one another. `generate_kit.py`, `presence.py`, `characters.py` and `vegetation.py` use it; `capernaum.py` keeps its own palette.

**Baked shading.** `shading.py` multiplies every export's COLOR_0 by deterministic ray-cast ambient occlusion (a fixed 20-ray Fibonacci hemisphere through a BVH), a grime gradient near the ground for grounded objects, a sky lift on up-facing faces and a small per-face tone jitter on faceted surfaces. Smooth faces bake per vertex so shared vertices stay merged. Held and hanging props skip ground occlusion. There are no textures, render engine or random state.

**People.** `characters.py` builds all fifteen actors from declarative specs — girth, shoulders, head proportions, skin, hair colour and style (short, curly, long, receding, bound), beard, head cover (mantle veil or scarf), mantle drapes, apron, sash, satchel — on the unchanged twelve-bone rig and joint names. Hands are rigid to the forearms; seat, foot, rail, cushion and oar contacts keep their verified dimensions (the robe stays near-circular because reclining and seated supports rest on its back, and Jesus's hair cap keeps its original extent for the cushion). `rigging.py` maps the new parts to bones, splits veils between head and body, bakes shading on each skin and re-authors Idle (breathing, weight shift, glance), Walk and Carry (heel strike, passing bob, hip twist, shoulder counter-rotation, knee lift), Gesture, Greet, Listen and Respond. Portraits are **96 × 112** lossless WebP chatheads rendered from the exported files and finished with the item sprites' `classic_edge` outline and shadow; desktop conversation displays them frameless at their native size, pixel for pixel. The fifteen total **85,602 bytes**.

**Vegetation and ground cover.** `vegetation.py` rebuilds the olive (twisted trunk, root flare, jittered canopies), palm (ringed curving trunk, drooping fronds including dry ones, dates; the crops kit's palm ships), cypress, reeds and rock, and adds `grass_tuft`, `shrub`, `flowers` and `pebbles`, which the runtime scatters with thin instances.

**Byte recovery.** `prune_channels.py` removes animation channels whose values equal the node's rest transform in every clip (so switching clips can never leave a stale pose) and collects unreferenced accessors. Animation outputs remain float, geometry and moving channels are untouched, and every imported-geometry contact test passes. `KHR_mesh_quantization` is registered in the loader but was not needed. The 98-model catalog is **5,467,552 bytes** (previously 6,706,812 for 94 models) against the unchanged 7.5 MiB cap; portraits total about 100 KB against 384 KiB.

**Sources.** `assets/source/people-kit.blend` and `assets/source/vegetation-kit.blend` join the existing workshops. Build reports are written to ignored `artifacts/rfc011/`.

**Supported bench poses.** Only traveler and villager gain `BenchSit` and a revised `SitDown`: the robe folds across the lap and drapes over the knees, accessories clear the plank, and the finite transition bakes sandal grounding. Life bench/table guests start directly in `BenchSit`; the player approaches around the bench and settles backward using a cosmetic offset that preserves the navigation root. Standing geometry, palette colors and all eighteen control clips, including `Sit` and `Row`, remain unchanged. `tests/unit/bench-support.test.ts` checks the final packed skins against finite bench/table geometry and the neighbor, including zero-time guest startup, dense transition phases and eight approach/retreat routes; `tests/unit/clip-motion.test.ts` covers pause, cancellation, reset and reduced motion.

After this selective seating rebuild, the current **98 GLBs total 5,796,864 bytes (5.53 MiB)** against the unchanged 7.5 MiB cap. Traveler is 245,768 bytes and villager is 250,580 bytes; the other 96 models retain their preceding bytes.

## Village animals

`tools/blender/animals.py` builds the goat, fat-tailed sheep, donkey, hen, duck, dog and gull in their own workshop scene and saves it to `assets/source/animals-kit.blend`. All seven were modelled and reviewed through Blender MCP with Blender 5.2.1 LTS, then rebuilt headlessly from the same recipe:

```sh
npm run assets:build:animals
```

That command exports the eight GLBs and runs `pack_palette.py`, `prune_channels.py` and `compact_glb.py` on those files only; the full `npm run assets:build` includes the recipe after `architecture.py`. A build report goes to ignored `artifacts/animals/`.

**Shape.** Bodies, necks and heads are faceted eight-sided lofts through hand-placed rings, with boxes and ridges for ears, horns, combs and tails, so each animal reads from the game camera by silhouette: the goat's beard and swept horns, the sheep's wool block and heavy tail, the donkey's long ears, pale muzzle and dark shoulder stripe, the hen's comb and tail fan, the drake's green head, white collar and blue wing patch, the lean ginger dog's pricked ears and curled tail, the gull's grey mantle, tapered wings and black tips, the grey cat's pointed ears, white bib and socks and long tail. The gull is modelled on the wing with its body at the origin, and is meant to be seen from above. The duck is modelled afloat with its waterline at the origin and has no legs; it is built 1.3 × life size so it still reads from the far bank. The cat is drawn at life size and grown by the same 1.3 (`CAT_SIZE`), so it can be picked out across a courtyard. They share the kit palette conventions, corner colours and the deterministic baked shading in `shading.py`.

**Rig and clips.** Quadrupeds use eleven rigid joints (`root`, `body`, `neck`, `head`, `tail`, four legs and two ears); the hen uses nine, with two legs and two wings; the duck uses seven, with wings and no legs. Each exports exactly `Idle`, `Walk` and `Graze` at 30 fps, keyed every other frame. One `Walk` cycle covers the stride recorded in `content/wildlife.ts`, so the game advances it by ground actually covered. `Graze` lowers the head to the ground and raises it again; the hen pecks, the duck tips forward until only its tail shows, and the dog sniffs the ground with its tail wagging. The gull has eight joints (two to a wing) and shorter clips of 48, 16 and 64 frames: `Idle` is a glide on set wings, `Walk` one wingbeat and `Graze` a look down at the water. The cat stands only to walk: its `Idle` and `Graze` are both seated, rump on the ground with the forelegs straight, the hind legs folded under and the tail curled round one flank, and `Graze` raises a forepaw to be washed. Because the cat is grown, the offsets its pose moves bones by are multiplied by `CAT_SIZE` as well.

**Contract.** `src/content/assets.ts` lists them as `kind: 'creature'` with a 900-triangle cap. `tests/unit/assets.test.ts` requires one skin, one primitive, the three clips, a mesh named `<id>_mesh`, movement in `Walk`, a lowered head in `Graze` and stillness in `Idle`. The models are 62,028 (goat), 65,244 (sheep), 67,832 (donkey), 49,032 (hen), 49,948 (duck), 62,760 (dog), 28,364 (gull) and 63,432 (cat) bytes; the **106-model catalog totals 6,367,464 bytes (6.07 MiB)** against the unchanged 7.5 MiB cap. Capernaum shows six of the eight kinds (its flocks are sheep; goats keep to the road, the farm and the landings, and the cat to the bakehouse, the lanes and the farm, which have room for it), which left its download **784,200 bytes** over the RFC-010 inventory (784,732 since the field stone was rebuilt): 2,232 bytes inside the 768 KiB regional allowance, so the gull's clips hold every channel still that does not need to move.

## Shore fire and lamp

`tools/blender/fire.py` builds two static props. The first is `campfire`: nine stones in a ring, an ash bed, four driftwood logs leaned together and burnt black where they meet, a few embers and a spare length of driftwood. It was modelled and reviewed through Blender MCP and is rebuilt headlessly with:

```sh
npm run assets:build:fire
```

That command exports the kit's GLBs and runs `pack_palette.py`, `prune_channels.py` and `compact_glb.py` on them alone; the full `npm run assets:build` includes the recipe after `animals.py`. The source scene is `assets/source/fire-kit.blend` and a build report goes to ignored `artifacts/fire/`. The shading bake is lighter than the kit's usual (0.2), so the hollow between the logs does not read as a dark pit under the flames.

The model is only what is left when the fire is out: 492 triangles and **37,056 bytes**. The flames, the light on the ground and the smoke are drawn by the game (see `scene/environment/fire.ts`), so they add nothing to any download. With it the **107-model catalog totals 6,404,520 bytes (6.11 MiB)** against the unchanged 7.5 MiB cap; only the sheltered cove loads it, which leaves that region 358,220 bytes of its 768 KiB allowance.

The same recipe builds `lampstand`: a clay oil lamp, its nozzle to the front, on a turned wooden stand a little over a meter tall. It is 332 triangles and **21,328 bytes**, and stands by the far wall of the gathering house, which keeps 521,684 bytes of its allowance. The game stands a small flame on the wick (`LAMP_WICK` in the recipe, `lampWick` in `scene/environment/fire.ts`; change them together). With it the **108-model catalog totals 6,425,848 bytes (6.13 MiB)**. Rebuilding the kit leaves `campfire.glb` byte-identical.

## Wheat, sheaves, vines and the threshing floor

`tools/blender/crops.py` builds fourteen static props for sown ground, the harvest, the reed-cutting, a fig tree, the farm's beehives, the cove's drying fish, Capernaum's olive mill, the bakehouse's hand mill, a household loom and a sack of flour, modelled and reviewed through Blender MCP and rebuilt headlessly with:

```sh
npm run assets:build:crops
```

As with the fire kit, that command exports the thirteen GLBs and runs `pack_palette.py`, `prune_channels.py` and `compact_glb.py` on them alone; the full `npm run assets:build` includes the recipe after `fire.py`. The source scene is `assets/source/crops-kit.blend` and a build report goes to ignored `artifacts/crops/`.

`wheat` is not a plant but one 0.9 m length of a sown row: nine plants, each two or three flat straw stalks under a four-sided head of grain that bows over from the neck, with a leaf or two at the foot, all leaning a little the way the wind has pushed the field. It is 304 triangles and **23,964 bytes**. The game never places it as ordinary decor; `scene/environment/field.ts` repeats it along a field's furrows as thin instances, and squashes the same piece to a fifth of its height for stubble. The bake is light (0.2) so the thin stalks do not shade the field brown from above.

`sheaf` is a stook: three bound sheaves leaned together to dry, each with splayed butts, a dark band and ears standing out of the head. It is 516 triangles and **36,872 bytes**, and is placed as ordinary decor with an obstacle under it.

`vine` is one vine of a vineyard row, 1.2 m of it: a short crooked stock cut back hard, two arms led out along the row and resting in forked props, a long low bank of leaves in two greens with single leaves hanging off it all round, this year's shoots standing out of the top, and four tight green bunches under the arms. The fruit is small and unripe because the wheat beside the road is at harvest, which in Galilee is months before the vintage. It is 376 triangles and **29,436 bytes**. Like the wheat it is never ordinary decor: the field code sets one to a step along each row, either way round.

Three more furnish Nain's threshing floor. The floor itself is not a model: it is painted on the ground in rings by `wornDisc`, so it lies on the slope outside the gate as a path does, and its kerb is the existing `rock` set small as thin instances.

- `straw_heap` (280 triangles, **17,668 bytes**): threshed straw forked into a heap, a paler cap where the last forkfuls landed, loose stalks standing out of it and trodden flat round its foot, and a three-tined wooden winnowing fork left standing in it.
- `grain_heap` (336 triangles, **22,288 bytes**): winnowed grain in a clean heap, with a banded wooden measure filled level beside it, a scoop dropped at its foot and a few spilt handfuls.
- `threshing_sledge` (280 triangles, **20,520 bytes**): four heavy planks turned up at the nose under two battens, flints showing along the worn edges, and the draw rope thrown down ahead of it with its bar.

Only the roadside farm loads the wheat and sheaves, which leaves it 43,400 bytes of its 768 KiB allowance; only the Galilean road loads the vine, which with the dry-stone wall its sheepfold is built of (6,896 bytes, a model the catalog already had) leaves it 400,128; and only Nain's gate loads the threshing furniture (and now the rock), which with the two door awnings and the cypresses it now shares with Capernaum's lanes leaves it 231,692. With them the 114-model catalog totalled 6,576,596 bytes (6.27 MiB).

A seventh prop from the same recipe is `reed_bundle` (492 triangles, **35,276 bytes**): three bundles of reeds cut at the shore, two laid side by side and a paler one across them, each bound twice, a few stalks slipped out past the butts and the dark plumes left on and hanging. It was modelled and looked at through Blender MCP from the game's angle and from the side, where the first plumes read as sharpened stakes and were made fuller, fattest toward the tip and drooping, and then rebuilt headlessly; the other six crop models came out byte for byte as they were. Only the reed landing loads it, with a rolled mat the catalog already had, which leaves that region 429,712 bytes of its allowance. With it the 115-model catalog totalled 6,611,872 bytes (6.31 MiB).

The eighth is `fig_tree` (594 triangles, **45,116 bytes**), the catalog's fourth kind of tree and the first that is not an olive, a cypress or a palm: a smooth pale trunk that forks at shoulder height into four limbs going out as they go up, a crown of five flat banks of leaves broader than the tree is tall (5 m across and 3.3 m high at its own size), whole three-lobed leaves hung out round each bank's outer edge so the outline is leaves and not stones, and the early figs sitting on the bare wood under them, turning from green to purple, because the wheat is at harvest. It was modelled through Blender MCP and looked at from the game's angle and from the side: the first crown hung at head height and its figs hung in the air under the leaves, so the fork was raised to 1.42 m, where nothing reaching out from the trunk hangs lower than 1.8 m, and the figs were put on the limbs where a fig bears them. It sways above its fork, fades as the other trees do when it stands between the camera and the traveler, and answers Examine. The Galilean road and Nain's gate each load it, which leaves them 355,012 and 186,576 bytes of their allowances; the farm, with 43,400 left, has no room for one. With it the 116-model catalog totalled 6,656,988 bytes (6.35 MiB).

The ninth is `beehive` (366 triangles, **21,420 bytes**): five clay pipes laid in a stack, three under two, on a bench of mud brick with mud packed between them, each closed at the front by a paler clay lid set inside its rim with the bees' door low in it, under a little pitched roof of thatch with ragged eaves and a stone on each slope. Hives of this kind, unbaked clay cylinders stacked in rows, are what was dug up at Tel Rehov in the Jordan valley. It was modelled through Blender MCP and looked at from the game's angle: the first version read as a pile of logs under a tarpaulin, so the pipes were made redder and their lids pale, and the flat cover became a pitched thatch. Unturned its lids face +Z, as a house's door does. The bees are not part of the model: `scene/environment/bees.ts` draws eight small bodies as thin instances from a pure pose function, each going to and from one of the five doors, whose places `HIVE_DOORS` records beside a test that holds them to the model's bounds. Only the roadside farm loads it, which leaves that region 21,980 bytes of its allowance. With it the 117-model catalog totalled 6,678,408 bytes (6.37 MiB).

The tenth is `fish_rack` (263 triangles, **20,532 bytes**): two trestles of crossed poles lashed near the top, a pole lying in their crotches and a second tied lower, and eleven fish hung from them by the tail, split and salted, most still silver and a few dried amber. Each fish is fourteen triangles: the forked fin above, a narrow wrist where the cord goes round, and a flat body broadening to the shoulders and rounding off at the head. It was modelled through Blender MCP; the first fish were plain diamonds and read as crystals on a line, and were redrawn until they read as fish from the side and from the game's angle. Only the sheltered cove loads it, with a jar the region already had, which leaves that region 337,688 bytes of its allowance. With it the 118-model catalog totalled 6,698,940 bytes (6.39 MiB).

The eleventh is `olive_mill` (576 triangles, **39,752 bytes**), an olive-crushing mill of the black basalt Capernaum is built on, after the mills found there: a low round basin with a trough a hand deep inside its rim, a pillar in the middle, a crushing stone standing on its edge in the trough with a beam of olive wood through it, and a yoke across the beam's end for the donkey that walks it round. Black olives with a few green ones are heaped in the trough ahead of the stone, the dark mash lies behind it, and a basket of the day's fruit waits beside the basin. It was modelled through Blender MCP; the first basin was a deep dark tub that hid the fruit, and was lowered, widened and lightened until the stone, the fruit and the beam read from the game's angle. Only the residential lanes load it, which leaves them 69,324 bytes of their allowance. With it the 119-model catalog totalled 6,738,692 bytes (6.43 MiB).

The twelfth is `hand_mill` (402 triangles, **24,796 bytes**): a household's pair of round basalt grinding stones on a cloth, the upper one with its feed hole and a wooden peg to turn it by, the flour gathered in a ring round their foot and swept into a little heap, and a bowl of grain beside them for the next handful. It shares the olive mill's basalt and wood. It was modelled and looked at through Blender MCP. Only the bakehouse loads it, which leaves that region 445,372 bytes of its allowance.

The thirteenth is `loom` (616 triangles, **37,956 bytes**): an upright warp-weighted loom of the kind every household kept, two uprights leaning back against a wall with the cloth beam across their tops. The cloth is woven from the beam downward, so the finished length is wound on the beam and hangs below it, undyed wool with one band of blue, down to the weaving edge; below that the warp is gathered in eleven bundles, the odd ones drawn forward over the heddle rod on its two arms and the even ones held back behind the shed rod, each bundle ending in a squat pyramid of fired clay, the loom weights that turn up by the dozen in excavated houses. A ball of spun wool and a spindle lie in front of the weights. It was modelled and looked at through Blender MCP from the front and the side, and then in the game, where the first one, 1.9 m across and set at the house's obstacle edge, stood inside the wall with only one upright showing past the corner: the large house is drawn at 1.3 times its size, so its front stands at z 10.31 and not at its obstacle's 11. It was narrowed to 1.34 m to fit between the corner and the post by the door, and set against the wall as drawn; `loom.test.ts` measures that wall from `house_large.glb` itself. Only Capernaum's lanes load it, which leaves them 31,368 bytes of their allowance.

The fourteenth is `flour_sack` (231 triangles, **14,404 bytes**), in place of the Capernaum kit's first one (`neighborhood.py`), a round ball of linen with a cone on top that read as a stone or a stoppered jar. It is now a full sack: coarse linen bulging unevenly, slumped wide at its foot and over to one side, broad in the shoulder and gathered in sharply at the neck, a woven band round its belly, tied with cord, the cloth above the tie flopping over in folds, and a little flour spilled round it. It keeps the first sack's reach and height, so its obstacles in the bakehouse and at the roadside farm are unchanged, and costs both 4,768 bytes more: the farm has 10,236 bytes of its allowance left and the bakehouse 440,604.

The fifteenth is `shrub` (87 triangles, **8,776 bytes**), in place of the vegetation kit's (`vegetation.py`), three bare twenty-faced lumps in two flat greens that read from the game camera as a heap of cut gems. It is now a low bush: a pale heart and three darker lumps round it, each knocked out of true, its crown pressed into a dome and flat underneath, and nine sprigs of three leaves standing out round its edge and up through its top, so its outline is leaves. It keeps within the first shrub's footprint and height. It is ground cover, scattered by the hundred, and Capernaum had only 1,700 bytes of allowance left, so it spends nothing out of sight: no stems under the lumps, no faces under them, one face a leaf. Capernaum keeps 272 bytes of its allowance and the roadside farm 8,808.

The sixteenth is `landing_mat` (146 triangles, **10,436 bytes**), in place of the main kit's (`generate_kit.py`), a pale box with nine raised cords across it that read in the game as a slatted board. It is now a mat of split reed to sit on: strips the length of the mat in two shades, each creased along its middle so the light tells them apart, a band of red-dyed reed woven across near each end, a binding of older reed round the edge, and the reed ends left long and uneven past the binding at both ends. A first try plaited it in a checker of the two shades, which read as a chessboard. It keeps the first mat's size, so the places laid for it in Capernaum's gathering and along the gathering house front still fit, and costs 1,320 bytes less: Capernaum keeps 1,592 bytes of its allowance and the lanes 18,616.

The seventeenth is `olive` (384 triangles, **29,648 bytes**), in place of the vegetation kit's (`vegetation.py`), whose crown was six great twenty-faced clusters that read from the game camera as a heap of green stones, and over half of whose triangles were caps on the ends of its trunk and limbs, hidden at every joint. The olive is now an old tree: a grey-brown trunk twisting as it climbs and running on up into the top of the crown, so no cut end shows under it, five limbs going out low, and a crown of ten clumps in three greens, dark, silver and a deeper shade where a smaller clump hangs beside a limb's end, each knocked well out of true, with the limbs showing between them. The wood is open tubes, which spends nothing on ends nobody sees; the faces under the clumps stay, because the camera can look up into the crown. A first version hung a smaller clump beside every limb and cost 2,872 bytes more than the first olive, more than Capernaum had; three are enough. It keeps the first olive's spread and height, with its crown above a walker's head, and costs 612 bytes less.

The eighteenth is `cypress` (101 triangles, **9,712 bytes**), in place of the vegetation kit's, four stacked cones and a tip that read as a pencil or a toy fir. It is now one dense column of foliage on a short bare trunk, fullest a little above the ground and drawn up without a step to its point, each ring of faces turned half a step from the last so they lie as tufts, every corner knocked out of true, mottled in two greens. It is as tall and as narrow as the first and costs 860 bytes more; with the olive, Capernaum keeps 1,344 bytes of its allowance and the lanes 18,368.

The last three are the household's furniture, `worktable` (144 triangles, **9,824 bytes**), `bench` (120, **8,380**) and `stool` (96, **6,940**), in place of the Capernaum kit's (`neighborhood.py`), each of which was one slab with bevelled edges on four square posts. Each top is now planks laid side by side the length of it, four on the table and two on the bench and the stool, each in its own shade with a hairline between them and its ends a little uneven; under the table and the bench a rail runs along each side and a stretcher crosses low between the legs at each end, and the stool has a stretcher low down each side. Every top stands exactly as high as the first one's, so guests sit and things are set down where they were, and each keeps the first one's size. The table costs 2,924 bytes more and the bench 1,452: the roadside farm keeps 5,044 bytes of its allowance and the lanes 13,992.

`crate` (128 triangles, **8,864 bytes**), in place of the main kit's (`generate_kit.py`), was a dark box with boards nailed across only two of its sides, so from the other two it was bare. It is now slatted all round: a post at each corner, three slats on every side with the dark inside showing between them, and a lid of three planks. It stays inside the footprint the walking grid gives it and is as high as the first. Each slat draws only its face and its top edge, since its ends meet the posts and its back the dark inside; it costs 500 bytes more.

`palm` (526 triangles, **46,976 bytes**), in place of the vegetation kit's, had a crown of nine broad flat blades that read as a paper umbrella. It is now a date palm: a trunk ridged by the bases of old leaves, each band swelling to a lip under the next; a crown of eleven fronds, the young ones standing up out of the green heart and the grown ones arching out and down, each a rib with a narrow leaflet down each side of every length of it, folded up into a V that droops toward the tip; three dead straw-coloured fronds hung against the trunk under them; and two strings of orange dates. It stands and leans exactly as the first did, its fronds reach 0.7 m further, and it costs 8,384 bytes more, which leaves Capernaum 1,340 of its allowance. It was looked at in Blender beside the first one and in the game by the Capernaum shore.

`market` (424 triangles, **31,172 bytes**), in place of the main kit's (`generate_kit.py`), was a striped board over a slab table with seven identical loaves in a row, and it stood with its front to the house behind it. It is now a stall turned to the street: a cloth of the first one's linen and ochre stripes tied to the tops of four poles, high over the buyer and falling to the back, sagging between the poles, with a valance cut in points along its front; a counter of three planks on four legs with a board along its front; and on it pomegranates heaped in a basket, three round loaves, a basket of figs, an oil jar and a folded blue cloth. Its poles stand where the first one's did, inside the footprint the walking grid keeps clear, and nothing hangs between the counter and the awning's points. It costs 2,372 bytes less than the first, which leaves Capernaum 3,712 of its allowance.

`courtyard_planter` (197 triangles, **18,348 bytes**), in place of the Capernaum kit's (`capernaum.py`), was a box with ten stretched green gems on sticks in it. It is now a trough cut from limestone with a lip round its top and dark soil in it, and three herbs growing: grey sage in a low mound with its soft leaves standing out, a brighter mound of mint, and hyssop standing up in narrow dark blades. It keeps the first trough's size and costs 16,020 bytes less, which the lanes and the bakehouse keep: they have 43,124 and 428,316 bytes of their allowances. One of the two in the lanes had always stood inside the outside stair of the big house, which hid it; it now stands beside that house's door, between the threshold and the foot of the stair, its footprint moved with it.

`door_awning` (156 triangles, **13,432 bytes**), in place of the Capernaum kit's (`capernaum.py`), was five flat boards painted in stripes, tilted on two brackets with a rail across their front. It is now a length of striped cloth nailed along a lath over the door and laid over two poles that jut from the wall on struts, tied down at their ends, sagging between them and cut in points along its front, in the market stall's linen and ochre. It keeps the first one's reach from the wall and stays above a grown head, where the wind moves it. It costs 6,448 bytes more, which every place it stands keeps: Capernaum has 10,876 bytes of its allowance left, the lanes 36,676 and Nain 149,132.

`shelf` (544 triangles, **33,152 bytes**), in place of the Capernaum kit's (`neighborhood.py`), was three bare boards on two square posts, though its Examine calls it shelves for jars and bowls. It is now rough shelves on four unbarked posts, each board two hand-cut planks tied across at the ends, with the household's ware kept at their ends: a stack of bowls on the bottom board, two juglets and a bowl of olives on the middle, a lidded store jar and a folded cloth on the top. The boards stand at the first ones' heights, and their middles stay clear, for the game sets the bread basket and the jug on them in the bakehouse and two jugs, a jug and a rolled mat in the gathering house. It costs 28,388 bytes more, which the bakehouse and the gathering house keep: they have 388,868 and 467,900 bytes of their allowances.

`mending_cloth` (326 triangles, **22,916 bytes**), in place of the main kit's (`life.py`), was a pale board on a bigger pale board with a blue band along one edge and white ticks across it, which read as a spiral notebook. It is now as Hannah describes it: Ruth's mending folded on a low wicker tray, the top layer draped over the folds in soft waves and bordered all round in the sewing pouch's blue, her two short stitches and a space along the near hem in pale thread, one corner fallen loose over the rim and a needle laid on it trailing blue thread. It keeps the first tray's footprint and costs 6,552 bytes more, which the bakehouse keeps.

`sewing_pouch` (388 triangles, **25,076 bytes**) and `lashing_cord` (430, **27,020**), in place of the main kit's (`life.py`), were a box with a blue lid, which read as a lunch box, and thirty-seven short beams laid in rings. The pouch is now a soft linen bag, flattened and creased where it was set down, drawn shut on a cord whose knotted ends hang down its front, under a cuff of the blue edging Ruth sews with her two short stitches and a space round it in pale thread, its mouth gathered in a frill. The cord is one length swept in a few loose turns, its free end running on along the ground. Both keep the first ones' size. Every region carries them in case the traveler does, and together they cost 8,092 bytes less, which every region keeps: the roadside farm now has 11,188 bytes of its allowance and Capernaum 18,968.

`basket_empty` (400 triangles, **33,408 bytes**), `basket_fish` (503, **40,920**) and `bread_basket` (605, **45,364**), in place of the main kit's (`generate_kit.py`) and the Capernaum kit's (`neighborhood.py`), were each twelve staves and forty-eight short beams, a cage that showed the ground through it, and the catch heaped in the fish basket was green. Each is now woven close, its wall in rows of two shades over and under, dark inside, the empty and the fish baskets with a bound rim. The fish basket holds a heap of silver musht with darker backs, each a ridged body and a forked tail; the bread basket is lined with linen folded over its rim, two corners hanging outside, under round loaves of two bakes. They keep the first ones' shape and cost 126,960 bytes less: every region carries the bread basket in case the traveler does, and keeps 32,280 bytes more of its allowance; Capernaum, which sets all three out, keeps 146,128.

`mooring` (633 triangles, **39,104 bytes**), in place of the main kit's (`generate_kit.py`), was a bare post standing in three flat rings of rope, forty-eight short beams that touched nothing. It is now a weathered post with the mooring rope as one length: hitched round it in two turns under its top, run down its side and coiled flat round its foot, in the first coil's reach, so the loose rope the game lays from the post's foot until the traveler coils it leads into it. It costs 15,596 bytes less, which Capernaum keeps: it has 161,724 bytes of its allowance.

`jug` (264 triangles, **16,524 bytes**) and `amphora` (446, **26,852**), in place of the Capernaum kit's (`neighborhood.py`) and the main kit's (`generate_kit.py`), were stacks of straight cones, a belly, a shoulder and a neck, with stick handles. Each is now thrown on the wheel: a belly that swells and draws in to a narrow neck and a lip, a dark mouth, a band painted round it, and handles swept from shoulder to neck, one on the jug and two on the jar. Each keeps the first one's height and reach, for the lanes' and the landing's footprints are fitted to the jar; the jug stands on the first one's ten-sided foot turned as that was, for the walk of whoever carries it was fitted to it. Every region carries the jug in case the traveler does; together they cost 19,800 bytes more, and every region keeps what it had less that: the roadside farm has 23,668 bytes of its allowance and the lanes 57,248.

`bread_bundle` (368 triangles, **23,172 bytes**) and `net_folded` (487, **34,556**), in place of the main kit's (`generate_kit.py`), were a pale slab with three stretched octahedra on it, which read as gems, and eight sticks laid across five, which read as a pallet. The bread is now loaves wrapped in cloth for the road, as Examine says: a linen cloth woven with a blue stripe, gathered up round three round loaves, crust and paler top, whose domes show over it, two corners drawn up and knotted over them to carry it by. The net is folded in three for the boat, each fold soft and rounded at its edge, its mesh crossing on the diagonal over the lumps of the top fold, four cork floats on its headrope along the back and five stones on its foot along the front. Each keeps within the first one's footprint, and the net lies low enough to be stowed under the landing's jar. Together they cost Capernaum 33,052 bytes more; it keeps 108,872 of its allowance.

`bread_board` (289 triangles, **19,104 bytes**), in place of the Capernaum kit's (`capernaum.py`), lies on Hannah's table in the bakehouse and was a slab with three stretched octahedra on it and a pin behind it, off the board. It is now a scrubbed board of two pale planks dusted with flour, a lump of dough pushed out and folded back, two round loaves shaped and waiting, and the stick she works it with laid across the back. Its planks are paler than the table's, so it shows on it. It keeps the first one's footprint, and her hands reach it as they did. It costs 9,100 bytes more; the bakehouse keeps 437,608 of its allowance.

`split_olive` (364 triangles, **27,196 bytes**), in place of the road kit's (`road.py`), stands by the roadside farm's shelter and was a fork carrying two great twenty-faced spheres, which read as green gems on a stick. It is now an old olive split by age, as Examine says: one twisting root parting into two halves that lean apart, the sky showing between them, each half carrying its limbs and a crown of clumps in the new olive's three greens, with a lower clump hung out from each shoulder. It keeps within the first one's reach and height. It costs 17,044 bytes more; the roadside farm keeps 6,624 of its allowance.

`mat_rolled` (230 triangles, **15,444 bytes**), in place of the Capernaum kit's (`neighborhood.py`), is the mat rolled up on the gathering house's and the bakehouse's shelves, carried on the roof and set out at the reed landing. It was a smooth tube with two bevelled boxes round it, which stuck out like spikes. It is now the gathering's own reed mat rolled up: its strips wound round it side by side, each a shade of its own, the rolled layers showing at its ends, its outer edge lying along the top with the red band woven across it, and two cords tied round it. It keeps the first one's length and thickness on the same axis, so it is carried and shelved as it was. It costs 6,320 bytes more; the gathering house keeps 507,284 of its allowance, the bakehouse 431,288 and the reed landing 429,252.

`net_cast` (620 triangles, **41,012 bytes**) and `net_full` (1,236 triangles, **94,920 bytes**), in place of the Capernaum kit's (`generate_kit.py`), are the net Simon lets down at Jesus' word and the net he hauls up. The cast net was a plain cone of cord whose floats were too small to show above the water; it now rides on a ring of eleven cork floats big enough to read on the lake, its mesh drawn down to a point below them. The full net was a bowl of cord round a grey lump; it is now the catch itself, a dark wet mass behind the mesh with silver fish pressed flat against it all round, each drawn on its side with a dark back, a silver flank and a forked tail, more heaped over the mouth inside the headrope and its six floats, and tails caught through the mesh. Both keep the first nets' girth and depth, hung from the boat where they were. The game draws both faces of every model, so no cord or tail is doubled. Together they are 110,968 bytes lighter than the first pair, and their Examine now describes them: the cast net is no longer "laid out to dry".

`nets` (1,174 triangles, **89,744 bytes**), in place of the first kit's (`generate_kit.py`), is the drying rack on Capernaum's southern shore, where the player looks closely at the nets and takes the mended one for Simon. It was a square grid of sticks between two posts, which read as a fence. It is now a pole laid in the forks of two trimmed posts and a flax net hung over it to dry, its diamond mesh falling either side, longer in front, its foot uneven and weighted with stones, cork floats along its headrope on the pole. A patch of it is newly mended in paler cord, as the rack's own words say, with the netting needle left in it. The game draws both faces of every model, so each cord is a single strip. It keeps the first rack's span and height, a little deeper for the net's fall. It costs 65,628 bytes more; Capernaum keeps 43,244 of its allowance.

`net_workbench` (676 triangles, **49,988 bytes**), in place of the Capernaum kit's (`capernaum.py`), is the bench by the shore where Eliab mends nets. It was a planked top with a square grid of sticks on a frame behind it, which read as a fence. It is now a bench of three planks on splayed trestles, a frame behind it with a net hung from its rail in diamond mesh, torn through and half mended in pale new cord round the hole, the net's foot gathered in a soft fold along the back of the bench with the mesh crossing over it, and in front his netting needle, a ball of new twine with its end run out to the needle and three cork floats waiting to go back on. Its top is exactly as high as the first one's, so Eliab's hands work on it as they did. It costs 32,932 bytes more; Capernaum keeps 10,312 of its allowance.

## The lake's edges

`tools/blender/shore.py` builds four props that replace first models of the same names, the lake kit's (`crossing.py`) and the rock from the trees' recipe (`vegetation.py`), modelled and reviewed through Blender MCP and rebuilt headlessly with:

```sh
npm run assets:build:shore
```

Like the other small kits it exports only its own GLBs and finishes them alone, and the full `npm run assets:build` runs it after the lake kit and the trees, so its exports are the ones that ship. The source scene is `assets/source/shore-kit.blend` and a build report goes to ignored `artifacts/shore/`. Each model keeps within its first one's footprint, so no placement moved.

`reed_bank` (760 triangles, **45,948 bytes**) was a pale faceted mound with thirteen stems standing in rows, and from the game camera it read as a stone with sticks stuck in it. It is now a bed of live reeds: a low smear of dark wet mud whose skirt runs on down into the ground, so on a shore that falls to the water no hard side shows; thirty stems in two greens, thickest in the middle and leaning out a little; brown cattail heads on every third; and twenty-four long blades arching out round the edge and drooping at the tip. It costs the three regions that load it 15,088 bytes more each.

`cove_headland` (1,088 triangles, **94,900 bytes**) was five faceted spheres in a row with a flat green cap on each, which read as crystals. It is now a spine of tumbled basalt: six blocks along its length, each a coarse sphere knocked out of true, turned and worn flat on top, with a crag standing up out of the middle; smaller stones fallen toward the water on its west side and at each end; and clumps of scrub, three faceted lumps apiece as the trees' crowns are drawn, on the worn tops and in the clefts beside the crag. The blocks are the finer sphere and the fallen stones the coarser, which keeps it to 76,284 bytes more than the first. It is loaded by the evening cove and the open water.

`split_rock` (180 triangles, **16,872 bytes**) was two bare twenty-face spheres in linen and sandstone, which read as a pair of crystals standing on the island. It is now two worn limestone stones: each a finer sphere knocked out of round, broken off low across its shoulders on a slant, its face toward the gap a flat cliff and its broad sides worn flat, in three pale shades with greyer tops and lichen. The journal still calls them two pale stone faces, so they stay pale. Each stands where it stood, the taller still over two metres, on the same base, and the gap between them is as narrow as before, so the walk-in and staging around them hold. It costs the open water and the reed landing 10,444 bytes more each.

`rock` (55 triangles, **5,232 bytes**) is the field stone set along Capernaum's beach and the lake's edges, round the threshing floor at Nain, by the spring and in the storm's cove. It was a bare twenty-face sphere of sandstone with a basalt one at its foot, which read as a nugget or a gem, and cutting a twenty-face sphere's top off only leaves a regular pentagon. The big stone is now a block of seven uneven sides, bedded below the ground, broadest a little above it and drawn in to a low, off-centre crown, in three sandstone shades, greyer on top; the basalt one at its foot is tipped off true and broken flat. Both keep their first size and place, and it costs every region that loads it 532 bytes more.

Capernaum has 1,700 bytes of its allowance left, the evening cove 245,784, the open water 432,520 and the reed landing 403,648. `tests/unit/shore.test.ts` reads all four GLBs and holds the build order.

## The road's marks

`tools/blender/markers.py` builds the two stones that Ezra's and Tamar's stories turn on, in place of the road kit's first models of the same names (`road.py`). They were modelled and reviewed through Blender MCP and are rebuilt headlessly with:

```sh
npm run assets:build:markers
```

It exports and finishes only its own GLBs, and the full `npm run assets:build` runs it after the road kit, so its exports are the ones that ship. The source is `assets/source/markers-kit.blend`.

`terrace_marker` (212 triangles, **15,784 bytes**) was two bevelled boxes, which read from the game camera as blocks of cut sugar. It is now a pair of old limestone standing stones: slabs of eight faces, broadest at the foot and broken off across the top on a slant, greyer where the weather has had them and with lichen on a face or two, a pebble and some grass at their feet. The branch is scratched dark on both faces of the taller one, flat on the stone, in the first mark's place and pointing the same way. The stones keep the first pair's footprint and heights.

`spring_marker` (632 triangles, **40,980 bytes**) was a dark box standing in the middle of a round basin. The spring now lies in a ring of fitted stones, dark water in a sunk bed, with the dark basalt stone standing at the back of the ring in the first one's place and height and the branch scratched pale on both its faces. The water is on the side the road comes by.

`tests/unit/markers.test.ts` reads both GLBs and holds the build order.

## The field walls

`tools/blender/walls.py` builds `low_wall`, the low dry-stone wall round the lanes' yards, the sheepfold, the farm's pasture and Nain's town, and `exterior_steps`, the stone stair up the side of the big house in the lanes, in place of the Capernaum kit's first models of the same names (`neighborhood.py`). It was modelled and reviewed through Blender MCP and is rebuilt headlessly with:

```sh
npm run assets:build:walls
```

It exports and finishes only its own GLBs, and the full `npm run assets:build` runs it last, so its exports are the ones that ship. The source is `assets/source/walls-kit.blend`.

`low_wall` (172 triangles, **11,532 bytes**) was a grey box under a sandstone slab, which read from the game camera as a poured kerb. It is now laid in three courses of basalt field stones of uneven length, in three shades, each face set a little proud of a dark core so the joints show between them and breaking joint with the course below, with a stone at each end of every course and a row of five rough sandstone coping stones along the top. It is still one draw and keeps the first wall's length, thickness and height, so every wall stands where it stood and closes the same ground; walls scaled to half length simply have shorter stones.

`exterior_steps` (260 triangles, **15,848 bytes**) was ten grey blocks, which read as a concrete stair. It is built as the wall is: a dark stepped core, every riser faced with one or two basalt stones, both sides coursed a step high and breaking joint, and a worn sandstone tread on every step whose lip overhangs its riser. Only faces that can be seen are drawn, since the stair stands on the ground against a house, and it keeps the first stair's width, run and height.

`quay_stones` (92 triangles, **6,608 bytes**), one 1.06 m cell of the Capernaum landing's paving, in place of the Capernaum kit's (`capernaum.py`), was four pale boxes on a dark slab; laid cell by cell across the landing it read as bathroom tiles. It is now seven flagstones of uneven size and outline, two of them long stones over two cells of the grid beneath so no joint runs straight through, drawn in from their outlines so the dark bed shows between them, each at its own height, in pale, worn and grey limestone with here and there a slab of basalt. The landing turns each cell its own quarter, so the paving does not repeat. It keeps the first cell's square and height and costs 8,880 bytes less: Capernaum keeps 10,224 bytes of its allowance.

`roof_opening` (313 triangles, **20,524 bytes**) and `roof_panel` (252 triangles, **16,288 bytes**), the gathering house's roof dug through and whole, in place of the Capernaum kit's (`neighborhood.py`), were flat earth-coloured slabs over two or three round beams. They are now a flat roof as it was built: packed mud on top, laid over an uneven grid so its patches lie at slightly different heights in three shades, the cut edges and the underside a bed of brushwood, and six squared beams under it whose ends stand out past the walls. In the opened roof the edge of the opening is crumbled where it was dug, the cut shows the mud over the brushwood, and what was dug out lies heaped at a corner, clods of mud with broken sticks in them. They keep the first roofs' square, thickness and opening, and cost the gathering house and the bakehouse, which load them, 25,416 bytes more: the gathering house keeps 496,268 bytes of its allowance and the bakehouse 415,188.

`well` (392 triangles, **24,184 bytes**), in place of the main kit's (`generate_kit.py`), was a ring of ten tall pale blocks under a bare beam on two posts, with a rope hanging from the beam to nothing. It is now a curb of field stones in three courses that break joint, in the landing's limestone shades and set proud of a dark core so the joints show, under a ring of ten worn coping stones each at its own height; the shaft goes down dark to water far below; a windlass turns in the two posts above head height, its rope wound on and its crank at one end, and the rope comes down to a bucket of water hung over the shaft; and someone has left a water jar standing on the rim. It is as wide and as high as the first curb, its posts stand inside the square the walking grid keeps clear, and it costs 12,128 bytes less, which Capernaum, the lanes and Nain's gate each keep: they now have 15,840, 25,620 and 154,096 bytes of their allowances.

`farm_shelter` (294 triangles, **22,640 bytes**), in place of the road kit's (`road.py`), was a board painted in stripes on four posts over a grey slab, though Examine called it a field shelter of poles and branches. It is now poles and branches: four rough poles, a beam along each side and three rafters across, brushwood laid over them for the shade, and cut palm fronds laid across that, butt and tip turn about, in dry, pale and still-green shades, each a rib with its leaflets swept along it; a low dry-stone wall at its back, its face to the shade laid in coursed basalt under coping; and a reed mat on the ground. It stands on the first one's posts with its roof as high and its front as open, so the traveler still walks under it and the roof still fades as it did. It costs 3,432 bytes more, which leaves the roadside farm 1,612 of its allowance, the open water 429,700 and the cove 240,084.

`passage_marker` (115 triangles, **8,696 bytes**), in place of the connection kit's (`connection.py`), stands beside every passage on to the next place, and Examine calls it a signpost that points the way; it was a stake wrapped in rope with a pale block on top, on a pale stone, and pointed nowhere. It is now a signpost: a rough post held upright in a little cairn of field stones, an arm of split board cut to a point and lashed on, and a strip of pale cloth tied at its head to mark a deliberate way, still with no lettering. The game turns each one so its arm points from the middle of the place out through the passage beside it. Everything of it stays inside the footprint the walking grid closes round it, however it is turned, so its post stands off its middle, behind its arm. It costs 1,484 bytes less, which every region keeps: the roadside farm now has 3,096 bytes of its allowance.

`oven` (287 triangles, **18,436 bytes**), in place of the Capernaum kit's (`neighborhood.py`), Hannah's oven in the bakehouse, was a smooth terracotta cone under a dome on a grey slab, with a square box for a mouth. It is now a bread oven as a household built one: clay laid up in coils, each a shade of its own and a little out of true above the mouth, drawn in to a smoke hole at the top; a rounded mouth, black inside, with the soot it has breathed out on the clay over it; flat stones for its hearth; the ash raked out in front; the stone that closes the mouth leaned beside it; and sticks for the fire laid at its side. Its mouth stands where the first one's did, just behind where the game draws the fire across it, and everything above the hearth stays inside the cells the walking grid closes round it. It costs 4,508 bytes more; the bakehouse keeps 423,808 of its allowance.

`doorway` (320 triangles, **20,124 bytes**), in place of the Capernaum kit's (`neighborhood.py`), was two plain plaster posts under a slab of pale wood three metres long and 0.7 m deep. Set against two house fronts in the lanes, its posts vanished into the plaster and the slab read as a blank sign over the door. It is now a gateway in plastered walling: a basalt footing, the opening dressed in basalt quoins long and short by turns, a lintel of three poles bedded in the jambs with their ends standing out, and the walling over it set back under a coping. It keeps the first one's frame and its opening, 1.4 m wide and 2.3 m high, which the rooms and the lanes walk through. It costs 10,404 bytes more, which the lanes keep: they have 46,844 bytes of their allowance.

`terrace_wall` (332 triangles, **21,128 bytes**), in place of the road kit's (`road.py`), was twenty-four bevelled blocks laid in three rows like bricks. It is now laid as the low wall is, by the same recipe: three courses of basalt field stones of uneven length in three shades, breaking joint over a dark core, under flat capstones laid level where the terrace's earth comes up to them. It keeps the first one's length, thickness and height, and costs 48,636 bytes less, which the road keeps: it has 402,320 bytes of its allowance.

`gate` (388 triangles, **23,376 bytes**), in place of the Capernaum kit's (`neighborhood.py`), closes the lanes' passage until the cart is moved, and was three flat rails between two posts. It is now a field gate in two leaves: split palings of uneven width in two shades, each cut to a point, nailed to a rail top and bottom with a brace from the hinge's foot up to the latch, hung on rough posts by rope and tied shut in the middle. It keeps the first one's span, depth and height. It costs 17,864 bytes more, which the lanes keep: they have 28,980 bytes of their allowance.

`tests/unit/walls.test.ts` reads the first five GLBs and holds the build order, `tests/unit/well.test.ts` reads the well, `tests/unit/shelter.test.ts` the shelter, `tests/unit/connection-staging.test.ts` the signpost and `tests/unit/oven.test.ts` the oven. The wall costs every region that loads it 4,636 bytes more and the stair, which only the lanes load, 7,476: the lanes have 18,724 bytes of their allowance left, the road 321,168 and Nain 145,096 (the roadside farm's is given with the flour sack above). The **121-model catalog totals 6,949,348 bytes (6.63 MiB)** against the unchanged 7.5 MiB cap.
