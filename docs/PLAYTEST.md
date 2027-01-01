# Playing the four-chapter build

Run `npm ci` and `npm run dev`, then open the printed local URL. A fresh journey begins on the shore. Complete the net-and-bread prelude, return to Simon, prepare the landing and gathering, witness Into the Deep, and finish its aftermath with a reflection. The next chapter appears in the journal and on the way up into the lanes.

For a focused Chapter II review, choose **Saves & settings → Import** and select `tests/fixtures/saves/v4-complete-episode.json`. Importing replaces the current autosave, so export a journey you want to keep first. The supplied save contains completed Chapter I progress and automatically migrates to v10.

## Through the Roof

1. Choose **Continue to the lanes** on the map and continue through the gateway. Notice the explicit passage of some days.
2. Choose **Enter the gathering house**, then **A place in the house**. Neighborhood tasks are optional; the account is already available.
3. Witness the eight scenes. Check the separation of original narration and WEB scripture. Pause motion, read a scene description, and open the complete transcript.
4. At a checkpoint, return to the house, export or reload, then resume at the same scene. Alternatively, finish with the summary; the journal retains all scene memories.
5. After the account, remember the room, sit with Ruth in the courtyard, and share the afternoon with Hannah in the bakehouse. These can be done in any order.
6. Return to the gathering house and choose a reflection: welcome, persistence or amazement. The chapter is complete; the optional stories and original shore remain available.

## A way together

1. Offer Amos your company near the water point. Choose the narrow passage or the outer lane.
2. For the passage, enter the bakehouse, borrow the handcart handle leaning against the wall, return to the cart, and move it aside. The passage stays open. For the outer lane, no tool is needed.
3. Return to Amos and begin the walk. Select **Walk with Amos** on the map for each meeting point. The automatic approach uses a shared walking pace.
4. Pause in a menu or visit another region. Amos waits. If you move far ahead manually, return toward him; the map shows his current position. There is no countdown.
5. At the courtyard, speak with him to remember the walk. The chosen route and his final position persist.

`v5-interrupted-walk.json` is a portable example of a walk in progress. `v5-interrupted-roof.json` preserves that walk while the traveler is witnessing the roof account.

## A table for neighbors

1. Speak with Hannah and choose the courtyard table or the bakehouse table.
2. Carry the bread basket from its shelf and place it on the chosen table.
3. Carry the jug from the opposite shelf, fill it at the neighborhood water point, and bring it to the same table. Bread and water can be delivered in either order.
4. Return to Hannah when both are placed. Re-enter the region and check that the arrangement and seated company remain visible and neighbors acknowledge its location.
5. Try returning a held object to its shelf. Your opportunity to help remains available, and you can carry it again later. Only one neighborhood object can be held at a time.

`v5-carrying-water.json` is a portable example with a filled jug and interrupted companion walk. Optional stories can start or finish before or after the Gospel account.

## A familiar thread

1. After Into the Deep, visit Ruth in the neighborhood courtyard and accept her invitation to find her sewing pouch.
2. Examine the blue thread by the lane water point and the paired stitches on the bakehouse mending cloth. Try both orders. The journal’s Stories view shows which evidence is known; Memories can be filtered to this story.
3. Return to the shore resting place and compare both details. Trying before both clues are known offers a hint instead of claiming the pouch.
4. Close the reading panel and carry the pouch with the nearby-action tray. Put it back, reload and recover it. Stand still and then walk: the held pose should be stationary until you move.
5. Carry it through the lanes to Ruth and return it. Choose to recount the route or share a quiet welcome. Both complete the story and leave the pouch beside her. Reload and check the memory and visible result.

## A place to rest

1. Inspect the landing bench on the shore after Into the Deep. Choose lashing cord or a wooden brace.
2. Clear the loose pieces and fetch material in either order. Cord is near the landing; the brace is in the bakehouse. Use the nearby tray for practical actions. Return material to its source and recover it later.
3. Save or reload while holding the material. Return to the bench, fit the repair and sit to check the seat. Open a menu during the motion: it should pause and then finish after closing. Reduced motion shows the completed result immediately.
4. Compare the two repair appearances. A neighbor uses the completed seat, and Miriam acknowledges it. Revisit from another region and after a reload.
5. While carrying a pouch, jug or handle, track the bench story. Guidance should identify the held object’s real return point. Use **Satchel → Find the return point**, then follow the offered doorways. No item should be replaced by another pickup.

## Journal and continuity

Visit Stories, People, Places and Memories. Filter the story cards and memories, read evidence and all four transcripts, and follow a person/place destination from a lake or roof presentation. The presentation should return to exploration with its current checkpoint preserved. After the fishermen depart, their entries should point to remembered accounts rather than unavailable people.

Check the compact action tray with mouse, keyboard and touch; the original shoreline preparation tasks also use it. Conversations, clue reading and choices retain their reading panels. Repeat on a narrow portrait viewport and 844×390 landscape with large text. Labels should avoid controls and one another; the map retains destinations hidden by crowding. On a phone the hint under the chatbox should read “Tap to walk” (“Tap to steer” afloat) with a hand, and the nearby-action button should name its action without an E key; with a mouse both read as before.

| Portable fixture             | Starting point                                                     |
| ---------------------------- | ------------------------------------------------------------------ |
| `v6-carrying-pouch.json`     | Identified pouch held on the shore; return it or put it back.      |
| `v6-interrupted-repair.json` | Cleared bench; wooden brace held in the bakehouse.                 |
| `v6-living-capernaum.json`   | Both stories complete, repaired bench and courtyard table company. |

These are in `tests/fixtures/saves/`. The original v1–v5 fixtures remain valid. `node tools/generate_life_fixtures.mjs` regenerates the v6 examples using real reducers and validation.

## The Old School frame

On a desktop with a mouse, play a few minutes as you would a classic browser RPG:

1. Right-click people, places, houses, trees, boats and the bubbling fishing spot. Each Examine line should read as an original observation in the chatbox and never move the traveler.
2. Right-click the compass for _Look North / East / South / West_, and the run and world map orbs for their own actions. Click a menu's title: it should neither close nor walk. On a phone or tablet, hold a finger on the compass, an orb or a satchel item for the same menu; a tap on the ground puts it away without walking there.
3. Press Enter, say something, then switch the chatbox between All, Game and Public. Reload: the filter you chose should remain.
4. Complete a story (`tests/e2e/story-scroll.spec.ts` shows a quick setup one conversation from the end of Ezra's). Expect the scroll, a short fanfare with the music dipping, fireworks over the traveler and drops rising beside the orbs. With Reduce motion, the fireworks are absent and the drops fade in place.
5. Open the local map: the fishing spot, well and bakery carry round icons that stay upright as the minimap turns. In the residential lanes the well and Hannah's bakehouse carry them too, and on the Galilean road the spring; each map's key lists only its own.
6. Walk among the hens, goats, sheep and donkeys in any outdoor region, and watch the ducks off the Capernaum shore and both lake landings: they paddle, tip up to dabble and leave rings on the water. They should stand, graze and amble on open ground, step aside rather than block the traveler, never walk through walls or water, and appear as small yellow dots on the minimap. Right-click one for its Examine line. Hover a land animal: the corner hint should read Pet and its name, and a click or tap (or Pet in the menu) should send the traveler over to pat it while it waits; a hen should scurry away instead, and an animal behind a wall should not answer. In Capernaum, the residential lanes and at the gate of Nain, stand near the dog: after a few seconds it should trot over, follow at a couple of paces as you walk, go round walls rather than through them, and wander home after about a quarter of a minute or when you leave its streets. In Hannah's bakehouse a grey cat should sit by the oven facing the room, now and then washing a paw, and never get up; the cats in the residential lanes and at the roadside farm should sit for a long while, then get up without snapping, walk a few steps with the tail up and sit again. Each should read Pet Cat on hover and let itself be stroked. Over the Capernaum shore, both landings and the open crossing, gulls should wheel overhead without ever stopping or snapping round, lean into their turns, beat their wings to climb and glide down again; right-click one for its Examine line. In any meadow, look for a white, yellow or blue butterfly by a flower patch: it should flutter near it, settle for a few seconds and lift off again without jumping, and answer a right-click Examine. Stand among any animals for a minute: now and then one should say its word in yellow over its head for a couple of seconds (“Baa!”, “Maa!”, “Hee-haw!”, “Cluck.”, “Quack!”, “Woof!”, “Meow.”), never a whole flock at once, never from an animal hidden behind a building, and never while a panel or conversation is open; a hen that scurries away should say “Bwark!”. Pet an animal and it should answer at once (the cat with “Purr.”, the donkey with a soft “Hrrmf.” rather than its bray), and the dog should say “Woof!” as it starts toward you. With sound on, each word should come with one short cry as it appears: listen that a sheep is lower and longer than a goat, that the donkey's bray drops from a squeal, that an animal further off or to one side sounds so, that none is harsh or louder than the footsteps, and that Effects volume at zero silences them. On the Galilean road, at the roadside farm and at Nain, stand still for a minute with sound on: now and then a bird should sing a few high notes from one side or the other over the wind (a bulbul's bubbling phrase, a lark's falling whistle, a sparrow's three cheeps, or a dove's low coo), never on a beat, never two at once and never louder than the animals; in Capernaum's lanes they should come about half as often and no doves, and indoors, on the water, on the shore and in the storm there should be none. Ambience volume at zero should silence them. Walk with sound on from grass onto a path, along Capernaum's beach, out onto its jetty and into a house: each footstep should change with the ground (a soft brush on grass, a firmer thud on the path, a longer scrunch on sand, a hollow knock on the planks, a crisp tap on the stone floor) without the stride changing or doubling as you cross from one to the next. In the sheltered cove a driftwood fire should burn in a ring of stones near the shelter: faceted orange and yellow flames that never stop moving, a warm light wavering on the ground round it, thin smoke, no plants growing through it, and no way to walk through it; right-click it for its Examine line. In Hannah's bakehouse a small fire should flicker inside the oven's dark mouth from every camera angle, never outside the clay, with a faint warm light on the hearth stone. In the gathering house a clay lamp should burn on a wooden stand against the far wall, right of the stool, a small flame at its nozzle and a warm pool of light on the floor before it that stops at the walls; right-click it for its Examine line, and check that the traveler walks round it. At the roadside farm a wheat field should lie west of the road in: golden wheat standing waist-high in rows on brown earth, stubble and two stooks of sheaves at its west end, no grass or flowers growing in it, and a grain-coloured patch for it on the minimap. Walk into it and the traveler should wade through the stalks; right-click the standing wheat for Examine Wheat and a stook for Examine Sheaves, and check that the traveler walks round the stooks. On the Galilean road, east of the terrace marker, three rows of vines should stand on hoed beds just above the lower terrace wall, with grass alleys between and three dark lines for them on the minimap. Right-click them for Examine Vines; click a vine and the traveler should stop in the alley beside it, walk the alleys freely and never push through a row. At the reed landing, west of the path up from the pier, three bundles of cut reeds should lie in a row with their dark plumes toward the water, a woven screen propped up beside them and a rolled mat at the end of the row; none should float, sink or be walked through, and a right-click on a bundle should offer Examine Cut reeds. South-west of the road's fork the four sheep should stand in a fold of low dry-stone walls with bare trodden earth inside, closed on every side but for a gap in its north wall beside an old olive; walk in through the gap and pet a sheep, check that no wall can be walked through or floats above the grass, and right-click a wall for Examine Sheepfold. North-east of the spring marker, between the trail and the road, and west of the road outside Nain's gate, a fig tree should stand: broader and greener than the olives, a pale trunk forking low, leaves with three points round the edge of its crown and small purple figs on its limbs. Walk right round each trunk and under the leaves without the traveler's head passing through them, see it fade when it stands between the camera and the traveler, and right-click it for Examine Fig tree. At the roadside farm, on the south side of the low wall east of the road in, a stack of five clay hives should stand under a small thatched roof with their pale lids to the south; a few dark bees should loop about in front of the lids, come in to a door, pause and go out again, never through the stack or the wall behind it. Right-click the stack for Examine Beehives and walk round it; with Reduce motion the bees should sit still on the lids. In the sheltered cove, west of the path up from the pier, a rack of two crossed-pole trestles should stand with two rows of fish hung from it by the tail and a jar at its east end; walk right round it and never through it, and right-click it for Examine Drying fish. In the residential lanes, east of the road up from the shore, a black basalt olive mill should stand with its stone on edge in the basin, olives heaped in the trough and a basket beside it, and its beam pointing to the tethered donkey; walk right round it and right-click it for Examine Olive mill. Inside Nain's gate a stone well should stand on the grass west of the street, with a water icon beside it on the map; right-click it for Examine Well. In Hannah's bakehouse a basalt hand mill should sit on its cloth in the corner left of the door, with flour round it and a bowl of grain; right-click it for Examine Hand mill. In the lanes, an upright loom should lean on the front of the gathering house between its corner and the post by the door, its cloth banded with blue and clay weights hanging under the warp, wholly in front of the wall; right-click it for Examine Loom. On the Galilean road the spring should lie in a ring of fitted stones with dark water in it and a dark standing stone at the back, and the terrace marker should be two pale standing stones, weathered and broken off on a slant, with a pebble and grass at their feet (a smaller pair stands by the roadside farm's shelter); each marked stone should carry the branch scratched on both faces, pointing the same way from either side, and none should float or sink. At the roadside farm the table by the path should hold a small jug and a basket of bread, both sitting on its top, neither floating nor sunk into it. Outside Nain's gate, east of the road, a round threshing floor should lie flat on the slope with no edge floating or buried: mottled gold straw inside a kerb of small stones with a gap toward the road, a sledge and a grain heap with its measure on it, a straw heap with a tall fork just outside, and a pale round for it on the minimap. Right-click the floor for Walk here and Examine Threshing floor, and each piece for its own line; walk across the floor and round each piece. Inside the gate the street should run on between the houses to a lane along the four far doors, with a narrower worn way to each near door under a striped awning and no grass tuft standing on any of it; the courtyard bench should have a low wall and an olive behind it to the east, and the traveler should walk round the wall and each tree, never through. In the lanes a thin column of pale smoke should rise from the back of the bakehouse roof, and inside Nain's gate a fainter one from between the two far houses on the west; both should be gone under Reduce motion. Nothing solid should be walked through anywhere: try the trees and the rock in the corners of the residential lanes and the steps up the side of the large house, the stool and the corner jar in the gathering house, the two flour sacks beside the oven, and on Capernaum's beach the boat drawn up on the sand and both net racks. With Reduce motion every animal holds still, each fire holds one shape and the butterflies sit on their flowers; the gulls are gone from the sky and from the minimap, and come back when the setting is turned off.

## Review observations to record

- Which objective or doorway was unclear, with the current region and tracked story.
- Whether keyboard, ground clicks, names and destination lists led to the same places.
- Whether the room cutaways and held objects remained readable at the chosen zoom.
- Whether every scene action remained reachable in portrait and landscape, including large reading size.
- Whether the text's provenance, the traveler's role and the fictional neighbors were clear.
- Actual reading and exploration time. RFC-002’s 35–50 minute target and RFC-003’s 20–35 minute target for their respective optional content remain human pacing targets; automated tests deliberately advance quickly.
- Device, browser, graphics setting, and F3 measurements for performance observations. Phone viewport emulation on a laptop is not a physical-device result.

See [verification](VERIFICATION.md) for completed automated checks, captured rendering data, and the remaining hardware/editorial review limits.

## Beyond Capernaum — The Road to Nain

Import `v7-beyond-capernaum.json` for a completed Chapter II journey with both new optional stories unstarted. Leave the gathering house, cross the lanes and take **The road beyond Capernaum**. The route compresses an imagined journey; it does not represent surveyed distances or a precise Gospel chronology.

1. Open **Map → Journey map**. Verify the current place, visited/unvisited distinction, connected paths and next doorway. Use the local map for individual people and landmarks. Travel remains on foot.
2. Speak with **Tamar** and accept **A way remembered**. Inspect the spring marker and terrace marker in either order. Compare their modeled details and readable inspection studies with her recollection.
3. Return to Tamar with both clues. Try an unsupported interpretation, read the mismatch, then try again. **Show a more specific hint** advances through three optional levels; the last offers an exact destination. Until then no arrow, map ring or “Next stop” should give the place away.
4. Visit the roadside farm’s shelter, confirm its split olive and two pale stones, then return to Tamar. Choose careful observation or shared company as your ending. Repeat from a fresh fixture for the other order/ending.
5. Speak with **Neri** at the farm. Choose the shade or terrace route and begin walking. Select **Walk with Neri** for each meeting point; stay nearby and let him reach each boundary before continuing through its gateway. The doorway text says whether he will come with you.
6. Open menus, walk away, take a different exit, export/reload/import, or witness the Gospel account during the walk. Neri stays in his actual region. **Journal → Company on the road → Find Neri** and the journey map explain where to regroup. Both routes end with a final conversation and visible seated company at Nain.
7. At **A place at the gate**, enter **At the gate** without completing either optional story. Read all six scenes; pause, describe, inspect the full Luke 7:11–17 transcript, leave and reload at a checkpoint. Try finish-with-summary on a second journey.
8. Afterward, visit the gate, courtyard and Adina in any order, then return to the gate and choose compassion, restoration or shared wonder. The road back and all earlier stories stay open.
9. Carry a legacy jug or pouch through the new regions, including while walking with Neri. Use the satchel’s return-point guidance to return it to its original location. Check feet, labels and route markers on slopes and walk around the gate walls and farm shelter.
10. Repeat inspection, maps, story guidance and Gospel controls with keyboard, large text, reduced motion, phone portrait and phone landscape. Check that the toast remains a short notice above the scene, without obscuring the figures.

| Portable v7 fixture          | Starting point                                            |
| ---------------------------- | --------------------------------------------------------- |
| `v7-beyond-capernaum.json`   | Chapter II complete; leave the house for the road.        |
| `v7-road-investigation.json` | Tamar’s invitation accepted; terrace evidence recorded.   |
| `v7-companion-waiting.json`  | Neri waits at the farm while the traveler is on the road. |
| `v7-nain-checkpoint.json`    | The stopped bearers and command, Luke 7:14.               |
| `v7-road-complete.json`      | Chapter III and both road adventures complete.            |

All examples are in `tests/fixtures/saves/`. `npm run fixtures:road` regenerates the v7 examples using the real reducers and save validator. The older v1–v6 examples remain importable. Human reading/pacing, editorial review and physical-device observations should be recorded separately from automated results.

## Living Galilee

Import an older completed-Chapter-II journey or `v7-beyond-capernaum.json`, then walk to the road. The two new stories are independent of Tamar, Neri and Nain. They can be tracked from **Journal → Stories**.

1. Visit **The spring channel** east of the road and offer to help. Inspect its source and both receiving basins. Inspect a channel section before borrowing the scoop; its turn remains unavailable until the preparation is done.
2. Borrow the scoop from its rack, then clear the inlet and entry silt in either order. Leave/reload while carrying it. The satchel retains the return point; returning it early lets you borrow it again while clearing remains unfinished.
3. Return the scoop, then test the unconnected route at the source. Read where the water stops. Turn sections and test again: the 3D openings, plan, direction list and wet route must agree. A changed piece invalidates the earlier test.
4. Try solving without hints, then open **Help with the channel**. Three increasingly specific hints remain optional and persist after reloading. For the north basin use entry east/west, turn west/north, north east/south. For the south basin use entry east/west, turn south/west, south north/east. The unused branch may remain dry.
5. Complete with either memory. Revisit after changing quality or leaving the region: water should still reach the chosen basin and a traveler should be using it. Tamar acknowledges the work.
6. At the farm speak with **Leah**. Inspect both resting places, choose either, and carry the mat, water and screen from **The resting supplies**, one at a time in any order. The chosen site's colored ground guides and readable plan identify unplaced supplies.
7. Place the screen on its initial southern side and check the arrangement. The blocked approach is explained without losing work. Move the screen clockwise to north or west for the shaded place, or north/east for the open place. Missing supplies and an exposed seat produce different explanations.
8. Before finishing, pick each supply up again and return it to the rack. Choose the other site after all placed and held supplies are returned. Rebuild and check the arrangement, then return to Leah for either memory. Company should remain seated at that site on later visits.
9. Carry a mat or screen into another region, read part of a Gospel account, reload there, and return to the rack. Keep a waiting Neri in a different region during this interruption. The held item, checkpoint and his actual position must all survive.
10. Try an older saved position now occupied by a rack or basin. Import should still work and place the traveler on nearby clear ground. Placing a screen over a standing position must also leave a route out.
11. In Settings choose **Explore with fewer markers**, large reading size and reduced motion. Destination lists, hints and nearby interactions remain available. Select a distant destination, use **Cancel walk**, and verify that selection clears without progress. Keyboard movement and opening a menu also cancel the approach.
12. Review the plan and screen controls in desktop, phone portrait and phone landscape. Close an inspection to view work motions and placement guides. Confirm that tree cutaways reveal the traveler without changing walking obstacles. The welcome and save controls should appear before models download; a failed continue/import must leave retry available and preserve the autosave.

| Portable v8 fixture                | Starting point                                                      |
| ---------------------------------- | ------------------------------------------------------------------- |
| `v8-channel-prepared.json`         | Both ends inspected and cleared; scoop returned; solve and test.    |
| `v8-supply-on-the-road.json`       | Screen in hand on the road; shaded site selected at the farm.       |
| `v8-resting-place-unfinished.json` | Mat placed at the shaded site; water and screen remain at the rack. |
| `v8-living-galilee-complete.json`  | North basin flowing and the open farm resting place occupied.       |

Run `npm run fixtures:galilee` to regenerate these with the real reducers and validator. The historical generators retain their original envelope versions. Record how long both stories take, whether repeated trips remain enjoyable, and where the plan, props or directions become unclear. The 25–40 minute combined pacing target, physical touch/screen-reader usability and sustained device performance require human review.

## Across the Lake

Use **Settings → Import** with a v9 fixture from `tests/fixtures/saves` to enter a review point directly:

| Fixture                            | Review point                                                  |
| ---------------------------------- | ------------------------------------------------------------- |
| `v9-ready-to-cross.json`           | Chapter III complete; return to Joel and the Capernaum boat   |
| `v9-afloat.json`                   | Fractional saved water position and heading                   |
| `v9-crossing-evidence.json`        | Both clues, a wrong interpretation and one hint               |
| `v9-cove-berthed.json`             | Boat waiting at the cove; Gospel and optional story untouched |
| `v9-storm-waking.json`             | Interrupted fourth Gospel scene                               |
| `v9-afloat-with-supply.json`       | Farm screen aboard and Neri waiting in his earlier region     |
| `v9-across-the-lake-complete.json` | Both stories complete; all prior journeys remain available    |

1. From the shore, approach Joel and listen to his recollection. Approach the **Lake boat**, read the controls, then choose **Board the boat**. Arrows/WASD or clicks/taps steer; named map destinations find clear routes. Approach a landing before explicitly docking. Simply arriving beside it must leave the traveler afloat.
2. Visit the reed landing, remember the open shore, and reboard. Reeds should stand along its south, east and west shores, at the water's edge and never across a path. Study **The reed bank** and **The split rock** in either order. Choose **Review the clues**, or filter the journal to **A sheltered way**. Try the exposed landing and the rock itself before selecting the sheltered cove. The split rock should look like two worn pale stones broken off across their tops, not crystals or eggs. Wrong answers retain all observations. Open the optional hints and advance through all three levels; each new hint should stay in view with keyboard focus retained.
3. Dock at the sheltered cove and confirm **The inward landing**. Reboard, return to Capernaum and speak with Joel. Compare **Remember looking closely** and **Remember the welcome** using a restored fixture; both should complete the story without a higher-ranked result.
4. Independently of that investigation, approach **A view over the lake** at the cove. Read all seven Gospel scenes, open each description, pause motion, leave, reload and resume. Read the complete Mark 4:35–41 transcript and try **Finish with a summary** in a separate run. Neither steering nor an optional task should gate the account.
5. After the presentation, visit the inward landing, quiet lookout and Dalia. Return to the viewpoint and compare stillness, trust and wonder. Revisit the cove after completion and inspect its resting company.
6. While afloat, steer, cancel a selected route, open Settings and export. Reload and compare position/heading, then dock and reboard at each landing. Repeat with the carried-screen fixture; it appears stowed aboard, returns to the traveler's hands ashore and retains its original return destination. Neri's saved region and position should stay unchanged while the traveler is elsewhere.
7. On a narrow viewport, use large text, reduced motion and restrained guidance. Complete the same approaches with destination lists. In landscape, check Continue, pause, transcript, summary and return controls. Record readability, focus, accidental touches and whether the boat/landmarks remain understandable without distant labels.

The geography is compressed and imagined. Record human completion times, hesitation at boarding/docking, whether both clues are understandable without hints, and whether the distinction between ordinary sailing and Gospel presentation is clear. Physical device, screen-reader, editorial and historical review remain separate from automated browser emulation.

## A Connected Journey

Use `npm run fixtures:connection` to regenerate the four v10 examples through the actual reducers:

| Save                          | Starting point and useful check                                                                                                             |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `v10-saved-route.json`        | At the cove after Chapter IV, with the farm selected across lake and land. Resume, board, dock, cross each passage and reach Leah.          |
| `v10-interrupted-replay.json` | The same journey paused on Nain’s command scene in replay. Check the separate cursor, transcript, scene selection, reload and exact return. |
| `v10-return-visits.json`      | Leah’s return visit remembered. Visit Hannah and Miriam in either order; the remaining ending is local to Miriam.                           |
| `v10-way-home-complete.json`  | All three visits and Carry the welcome onward remembered, at Miriam’s shore. Check company, recap, journal status and unfinished stories.   |

Select a final destination from the journey map or journal. The travel strip should name both the destination and current leg. Pause in menus, replace the route, stop with the movement keys, reload and import. Explicit cancellation clears the destination; manual movement leaves Resume route available. A restored route must wait for input. Cross gateways deliberately. Boarding and docking never occur automatically. A companion left elsewhere retains their actual place, and a carried supply retains its return point. Repeat with a blocked model request and retry: state must remain at the previous scene until loading succeeds.

Continue’s compact recap names the place, tracked chapter, last memory and replay if active. Expand Where you left off for held items, waiting companions and unfinished work. In the journal, Journey recap adds usable story/return/route buttons. Check All statuses, Active, Available and Completed, including empty filtered views. Keyboard focus should remain on the selected status tab. After selecting Completed, close the journal and use Review the clues or Choose a story: the requested content should reopen under All statuses. Cancelling a route inside the recap should remove its route card; doing so during replay first returns to exploration. Use large text in phone portrait and landscape; the page must not overflow horizontally.

Visit the three new return destinations in every order across separate journeys. Compare two players: one who completed no optional work, and one with the spring, either farm site, table, pouch, both companion walks and either bench repair. Only earned details should appear. Both choices at each visit and both final reflections must feel complete. Reload after one or two visits. Revisit an encounter after choosing and after completing the interlude. The additional shore company appears only after the closing reflection, with a smaller count at Low quality. Earlier bench/table company still depends on those tasks.

Open Replay Gospel scenes from the journal. Uncompleted accounts are unavailable. Revisit each completed account, select any scene, move backward/forward, read its transcript, pause, reload and return. The last replay scene returns directly to exploration. Earlier reflections, journals, held supplies, boat heading/berth, waiting companions and the traveler’s exact saved position must remain unchanged. A first-time Gospel scene must be left before opening replay. Test failed startup and failed return with retry.

Inspect passage-marker footing/collision, pier edge and post silhouettes, grounded return neighbors, supported seated neighbors, carried-object hand contact and visible physical work after its panel closes. Review High/Low and reduced motion in the actual browser. Automated desktop/phone emulation and Blender checks do not establish physical mobile performance, screen-reader usability or human pacing; record those separately with device/browser and participant context.

## The Journey in Your Hands

Use the [RFC-008 practical review guide](verification/rfc008/README.md) for new overview, work, preview, camera, focus and gesture checks. The complete Stories category, all transcripts, recap and replay library remain accessible from the journal. **Your journey** restores the overview after choosing another category.

Review the same cases on a physical touchscreen and with a screen reader. Browser emulation and DOM focus assertions do not establish touch comfort, reading order or announcement quality with assistive technology. Record the device, browser, graphics setting, viewport and the step where an issue occurs.

## Capernaum, Fully Realized

Read [RFC-009](rfcs/009-capernaum-fully-realized.md) for the scope. Start a fresh traveler, open Journal → nearby invitations, and follow **A clear way to the water** to Eliab. It is available before Chapter I preparation and remains optional.

1. Accept the invitation. Inspect the western passage and water marks in either order. Try a physical action while carrying the chapter's basket; return guidance should remain available.
2. Test before clearing the rope. Read the specific failure. Coil the rope and place the plank north; test while it runs north–south, then turn it east–west. The remaining failure should identify the net cargo. Store that cargo, retest and choose patient work with Eliab.
3. Try the other solution: clear the rope, store jar cargo, put the plank south and turn it east–west. The net cargo may remain where it was. Choose making room. Both solutions should remain visible after reloading.
4. Before completion, return cargo or move the plank to its rack. The previous test must clear. Leave, save, change regions or replay an earned Gospel account, then return. No arrangement or existing story progress should disappear.
5. Compare clicking the world, the map and the work target list. Use Tab/Enter, full inspection, Return to the work, Escape and walking away. Ask for each hint; it should describe rather than perform the solution. Try large text, phone portrait and short landscape.
6. Compare High/Low and reduced motion in the four village spaces. Observe water tending in the lanes, bread work at its own table, and earned company in the gathering house. Menus and hidden pages should pause activity; important actors and companions must remain reachable. Check feet, working hands and facing while turning the camera.
7. Finish an older story, cross regions with Amos/Neri, carry and return supplies, and revisit all four Gospel accounts. The landing must not become a new prerequisite.

Portable v11 saves in `tests/fixtures/saves/`:

- `v11-landing-observed.json`: both observations, no arrangement changes.
- `v11-landing-interrupted.json`: cleared entrance and south placement, wrong orientation, cargo still blocking.
- `v11-landing-north.json`: north crossing, patient-work reflection.
- `v11-landing-south.json`: south crossing, making-room reflection.

Regenerate only these examples with `npm run fixtures:harbor`. Historical v1–v10 files remain migration evidence. Record human play duration, confusing choices, missed visual cues, physical touch behavior and screen-reader experience separately; automated completion times are not reading-time estimates.

## The Way, Brought to Life

Use the [focused presentation guide](verification/rfc010/README.md) alongside the existing portable story saves. This review evaluates how the existing game feels, without requiring a new story or resetting a valued save.

1. Begin a fresh journey. Before using the map, find Simon, Miriam and Eliab from their names and surroundings. Note whether the first guidance explains approaching and speaking without crowding the scene. Observe walking speed, turns and stopping.
2. Speak to Simon and Miriam, then visit Hannah in the bakehouse and a later companion. Compare each portrait with the world figure. Watch greeting/listening, pause motion, change reading size, rotate the device, close and reopen. Confirm people remain visible and the exploration camera returns comfortably. Try keyboard-only choices.
3. Work on either landing crossing, deliver a basket, repair the bench and adjust a spring/resting arrangement. Watch the accepted physical result, interrupted action, unsuccessful test and recovery. Record whether the action is clear without relying on an animation or toast.
4. Compare the shore, lanes, gathering house and bakehouse at High and Low. Check paths, water edges, entrances, roof/wall cutaways, nearby faces and floor textiles. Look for floating feet, clipped hands, hidden supplies or decoration that appears to block a walkable route.
5. Read every Into the Deep scene without rushing. Compare the opening fishermen, teaching, rowing invitation, response, net lowering, catch, partners, astonishment, calling and return. Test pause, leave/resume, transcript and replay with standard/large text at desktop, portrait and short landscape sizes. Continue must stay available; loaded boat interiors should remain dry.
6. Revisit the roof, Nain and storm accounts. Check camera/reading balance, frame contacts, the sleeping figure and coherent storm-to-calm water. Turn reduced motion on and off and verify that the still composition communicates each event.
7. Return after a reload with a carried object, a waiting companion and an unfinished route. Check that presentation has changed no durable progress. Export a save and verify the expected story, companion and boat state.

Record task completion, points of confusion, discomfort, perceived pacing and any visual defect with the scene, device, browser, graphics setting and text size. Physical touch, screen-reader, human pacing, historical/editorial and sustained GPU reviews are still external acceptance work. Automated browser viewports and geometry measurements do not substitute for those results.

## A World in Light

A 30–45 minute focused review of RFC-011. Play in a normal browser (automation skips the cold open). Use a fresh browser profile for the first-run section, then any saves from `tests/fixtures/saves/` for the rest. Record what you actually observed; automation does not establish comfort, readability or pacing.

**First run**

1. Open the game and watch the title view for 20 seconds. Does the dawn over the lake read as the Sea of Galilee rather than an empty backdrop? Is the welcome text comfortable to read over it?
2. Select **Begin your journey**. Read the cold open at your own pace, try **Continue**, then start again in a new profile and try **Skip** and Escape. Is the narration clearly original and unhurried, and is it obvious how to leave it?
3. After the veil, watch the establishing move into Capernaum. Does it orient you (lake, boats, Simon) and hand control back naturally? Does the "Northern shore · Capernaum" title card get in the way of anything?
4. **Settings → Watch the opening again** replays it without changing your journey.

**The world**

5. Walk the shore, lanes, road, farm and Nain gate at High, then Low. Note any place where light, fog or colour makes people, labels or paths hard to read, or where ground cover hides something you needed to see.
6. Walk around trees and buildings. Do dissolving trees and lowering walls keep the traveler visible without feeling glitchy?
7. Approach two or three villagers. Do their glances feel natural or distracting? Open and close a conversation: is the camera's return comfortable?
8. Row across the lake. Does the boat feel like a boat, gathering way and running on? Do its wake, the foam and the bands of blue help you judge the shore and your heading?

**Gospel accounts**

9. Read at least three scenes in each account. Do the eased camera moves support the reading, and does selecting Continue during a move feel responsive? In Peace, be still, is the storm's rain, darkness and shake powerful but not uncomfortable? Try with **Reduced motion** on.
10. Is scripture still clearly distinguished from original narration in the new reading surface?

**Interface**

11. Check the journal, map, satchel, settings and dialogue at standard and large text, on a phone if possible. Is anything cramped, low-contrast or hard to find?

Report device, browser, quality setting and the region or scene for each note.
