import { describe, expect, it } from 'vitest';
import { GROUND_COVER, assets } from '../../src/content/assets';
import { campaignLayout } from '../../src/content/campaign/layouts';
import { capernaumScenery } from '../../src/content/harbor/scenery';
import { lakeLayouts } from '../../src/content/lake/layouts';
import { roadLayouts } from '../../src/content/road/layouts';
import {
  BUTTERFLY_EXAMINE,
  FISHING_SPOT_EXAMINE,
  TRAVELER_EXAMINE,
  sceneryExaminations,
  sceneryExamine,
} from '../../src/content/scenery-examine';
import { examinations } from '../../src/content/examine';
import { examinable } from '../../src/scene/interaction';

const mesh = (metadata: Record<string, string> | null, visible = true, enabled = true) => ({
  metadata,
  isVisible: visible,
  isEnabled: () => enabled,
});

describe('scenery examine', () => {
  it('names real assets with short, original lines that end like sentences', () => {
    const ids = new Set(assets.map((asset) => asset.id));
    for (const [id, line] of Object.entries(sceneryExaminations)) {
      expect(ids.has(id as never), id).toBe(true);
      expect(line!.name.length, id).toBeLessThanOrEqual(16);
      expect(line!.text, id).toMatch(/^[A-Z].{8,70}[.!]$/);
      expect(Object.values(examinations), id).not.toContain(line!.text);
    }
    expect(FISHING_SPOT_EXAMINE.text).toMatch(/[.]$/);
    expect(BUTTERFLY_EXAMINE.text).toMatch(/^[A-Z].{8,70}[.]$/);
    expect(BUTTERFLY_EXAMINE.living).toBe(true);
  });

  it('says of a thing what its model shows', () => {
    // The nets hang from a pole, the crate has slats and no pegs, the board holds loaves and
    // dough, a room's wall is bare stone below, and the lanes' passage runs between low walls.
    const shown: [string, RegExp, RegExp][] = [
      [sceneryExaminations.house!.text, /plaster/, /stone house/],
      [sceneryExaminations.nets!.text, /hung/, /spread/],
      [sceneryExaminations.crate!.text, /slatted/, /pegged/],
      [sceneryExaminations.bread_board!.text, /loaves.*dough/, /crumbs/],
      [sceneryExaminations.room_wall!.text, /stones below/, /whitewash/],
      [sceneryExaminations.mooring!.text, /post/, /^$/],
      [examinations.passage!, /between the walls/, /houses/],
    ];
    for (const [text, says, never] of shown) {
      expect(text).toMatch(says);
      expect(text).not.toMatch(never);
    }
  });

  it('gives each thing its own line, not a near copy of another thing’s', () => {
    // Hannah's oven and a plain oven elsewhere both said their fire was kept low and steady for
    // bread, one word apart.
    const words = (line: string) => new Set(line.toLowerCase().match(/[a-z’']+/g));
    const near = (a: string, b: string) => {
      const [x, y] = [words(a), words(b)];
      const shared = [...x].filter((word) => y.has(word)).length;
      return shared / (x.size + y.size - shared);
    };
    const scenery = Object.values(sceneryExaminations).map((line) => line!.text);
    const others = [...scenery, ...Object.values(examinations)];
    for (const [i, line] of scenery.entries())
      for (const other of others.slice(i + 1))
        expect(near(line, other), `${line} | ${other}`).toBeLessThan(0.6);
  });

  it('leaves no prop or animal model without a line, so none is silent when it is only scenery', () => {
    // A story's prop answers through its story while that is under way, and as scenery
    // before and after. Tufts and pebbles are the ground; the roof pieces and the bier's
    // frame are seen only inside a Gospel account, where nothing is examined.
    const silent = assets
      .filter((asset) => asset.kind !== 'actor' && !sceneryExamine(asset.id))
      .map((asset) => asset.id);
    expect(silent.sort()).toEqual(
      ['grass_tuft', 'pebbles', 'procession_frame', 'roof_opening', 'roof_panel'].sort(),
    );
    expect(sceneryExamine('bench_loose')?.name).toBe(sceneryExamine('bench_braced')?.name);
    expect(sceneryExamine('sewing_pouch')?.name).toBe('Pouch');
  });

  it('answers for every piece of scenery set out in every region', () => {
    // As in the classic games, anything the traveler can see and not otherwise use has a
    // line. Pieces with a story of their own answer through it; a cut-away roof is the
    // roof story's own; ground cover is scattered, not set out, and answers through boxes.
    const regions = [
      'capernaum-lanes',
      'gathering-house',
      'bakehouse',
      ...Object.keys(roadLayouts),
      ...Object.keys(lakeLayouts),
    ];
    const pieces = [
      ...regions.flatMap((region) => campaignLayout(region)!.decor.map((d) => ({ region, ...d }))),
      ...Object.entries(capernaumScenery).flatMap(([region, decor]) =>
        decor.map((d) => ({ region, ...d })),
      ),
    ];
    expect(pieces.length).toBeGreaterThan(200);
    const silent = pieces.filter(
      (d) =>
        !d.interactionId &&
        !(GROUND_COVER as readonly string[]).includes(d.asset) &&
        !d.examine &&
        !sceneryExamine(d.asset),
    );
    expect(silent.map((d) => `${d.region} ${d.asset}`)).toEqual([]);
    // The two found by this sweep: a basket in the house and on the bakehouse shelf, and the
    // pale stones by the farm's shelter.
    expect(sceneryExamine('basket_empty')?.text).toBe('A woven basket, empty for now.');
    expect(sceneryExamine('terrace_marker')?.name).toBe('Pale stones');
  });

  it('leaves the traveler and story people to their own options', () => {
    for (const asset of assets)
      if (asset.kind === 'actor' && asset.id !== 'villager')
        expect(sceneryExamine(asset.id), asset.id).toBeUndefined();
    expect(sceneryExamine(undefined)).toBeUndefined();
  });

  it('examines only visible, enabled, non-interactive scenery, and always the fishing spot', () => {
    expect(examinable(mesh({ assetId: 'boat' }))?.name).toBe('Fishing boat');
    expect(examinable(mesh({ assetId: 'boat', interactionId: 'board-capernaum' }))).toBeUndefined();
    // A story's prop standing by before or after its story is scenery for the time being.
    const resting = { interactionId: 'harbor-jars', dormant: true as never };
    expect(examinable(mesh({ assetId: 'amphora', ...resting }))?.name).toBe('Jar');
    expect(examinable(mesh({ assetId: 'bench_loose', ...resting }))?.name).toBe('Bench');
    expect(examinable(mesh({ assetId: 'mooring', ...resting }))?.name).toBe('Coil of rope');
    expect(examinable(mesh({ examine: 'loose-rope', ...resting }))?.name).toBe('Rope');
    expect(
      examinable(mesh({ examine: 'loose-rope', interactionId: 'harbor-entrance' })),
    ).toBeUndefined();
    // A story person who is only standing by has no scenery line, and is simply walked past.
    expect(examinable(mesh({ assetId: 'simon', ...resting }))).toBeUndefined();
    expect(examinable(mesh({ assetId: 'boat' }, false))).toBeUndefined();
    expect(examinable(mesh({ assetId: 'boat' }, true, false))).toBeUndefined();
    expect(examinable(mesh({ assetId: 'grass_tuft' }))).toBeUndefined();
    expect(examinable(mesh(null))).toBeUndefined();
    // Ground cover picks as one base copy at the origin, never the plants on screen.
    expect(examinable({ ...mesh({ assetId: 'boat' }), hasThinInstances: true })).toBeUndefined();
    expect(examinable({ ...mesh({ assetId: 'shrub' }), hasThinInstances: true })).toBeUndefined();
    // The undrawn boxes around its shrubs and flowers are tested copy by copy, and answer.
    const boxes = (examine: string, enabled = true) => ({
      ...mesh({ examine, clickbox: true as never }, true, enabled),
      hasThinInstances: true,
      thinInstanceEnablePicking: true,
    });
    expect(examinable(boxes('shrub'))?.name).toBe('Shrub');
    expect(examinable(boxes('flowers'))?.name).toBe('Wildflowers');
    expect(examinable(boxes('shrub', false))).toBeUndefined();
    // Tufts and pebbles are the ground itself and have no line to give.
    expect(sceneryExamine('grass_tuft') ?? sceneryExamine('pebbles')).toBeUndefined();
    // The spot's pick target is never drawn; the bubbles above it are too small to aim at.
    expect(examinable(mesh({ examine: 'fishing-spot' }, false))).toBe(FISHING_SPOT_EXAMINE);
    // A butterfly's target is undrawn too, and goes with the butterflies when they are off.
    expect(examinable(mesh({ examine: 'butterfly' }, false))).toBe(BUTTERFLY_EXAMINE);
    expect(examinable(mesh({ examine: 'butterfly' }, false, false))).toBeUndefined();
    // A field's crop is thin instances; the undrawn box over it answers as the wheat.
    expect(examinable(mesh({ examine: 'wheat' }, false))?.name).toBe('Wheat');
    expect(examinable({ ...mesh({ assetId: 'wheat' }), hasThinInstances: true })).toBeUndefined();
  });

  it('calls the villager model a traveler where it stands for one, on the road and at the cove', () => {
    const villager = (placement: string) => examinable(mesh({ assetId: 'villager', placement }));
    for (const placement of [
      'galilee-water-traveler',
      'galilee-resting-traveler-0',
      'cove-resting-company',
    ])
      expect(villager(placement), placement).toBe(TRAVELER_EXAMINE);
    for (const placement of [
      'neighbor-1',
      'street-neighbor-0',
      'life-resting-neighbor',
      'villager',
    ])
      expect(villager(placement), placement).toBe(sceneryExaminations.villager);
    // Neither line names an hour: the day turns to afternoon and evening.
    for (const line of [TRAVELER_EXAMINE, sceneryExaminations.villager!])
      expect(line.text).not.toMatch(/morning|afternoon|evening/);
    expect(TRAVELER_EXAMINE.text).toMatch(/^[A-Z].{8,70}[.]$/);
  });
});
