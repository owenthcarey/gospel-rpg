import { describe, expect, it } from 'vitest';
import { galileeText } from '../../src/content/galilee/conversations';
import { galileeContext } from '../../src/ui/views/galilee';
import { workTarget } from '../../src/content/exploration/work';
import { localGalileePlaces } from '../../src/content/galilee/places';
import { roadStart } from '../helpers/road';
import { galileeAction, connectSpring } from '../helpers/galilee';

function borrowScoop() {
  let s = roadStart();
  for (const id of ['spring-start', 'spring-note-source', 'spring-note-basins', 'spring-borrow'])
    s = galileeAction(s, id);
  return s;
}

describe('spring inspections follow the physical work', () => {
  it('keeps the initial source and rack clues', () => {
    const s = roadStart();
    expect(galileeText('spring-source', s)).toBe(
      'A small source enters the stone channel from the west. Loose stones interrupt the inlet and silt fills the entry trough. Beyond it, loose sections can be turned by hand. The water will only reach a basin if their open ends meet.',
    );
    expect(galileeText('spring-tools', s)).toBe(
      'A wooden scoop lies on a low rack. Use it to lift the inlet stones and entry silt. Put it back before turning the channel with both hands.',
    );
  });

  it('describes an empty rack while the scoop is borrowed, then restores its place on return', () => {
    const carrying = borrowScoop();
    expect(carrying.campaign.carrying).toBe('channel-scoop');
    expect(galileeText('spring-tools', carrying)).toContain('rack is empty while you carry');
    expect(galileeText('spring-tools', carrying)).toContain('lift the inlet stones and entry silt');
    const returned = galileeAction(carrying, 'spring-return');
    expect(galileeText('spring-tools', returned)).toContain('scoop lies on a low rack');
    expect(galileeText('spring-tools', returned)).not.toContain('rack is empty');
  });

  for (const first of ['inlet', 'silt'] as const) {
    it(`describes the actual remaining work after clearing ${first} first and returning early`, () => {
      let s = galileeAction(borrowScoop(), 'spring-clear-' + first);
      const source = galileeText('spring-source', s);
      expect(source).toContain('enters the stone channel from the west');
      expect(source).toContain('open ends meet');
      if (first === 'inlet') {
        expect(source).toContain('inlet stones lie beside the source');
        expect(source).toContain('Silt still fills the entry trough');
        expect(source).not.toContain('stones still interrupt');
      } else {
        expect(source).toContain('Loose stones still interrupt the inlet');
        expect(source).toContain('entry trough is clear of silt');
        expect(source).not.toContain('Silt still fills');
      }
      const remaining = first === 'inlet' ? 'entry silt' : 'inlet stones';
      expect(galileeText('spring-tools', s)).toContain('clear the remaining ' + remaining);
      s = galileeAction(s, 'spring-return');
      expect(galileeText('spring-tools', s)).toContain('scoop lies on a low rack');
      expect(galileeText('spring-tools', s)).toContain('clear the remaining ' + remaining);
      expect(galileeText('spring-tools', s)).not.toContain('lift the inlet stones and entry silt');
    });

    it(`keeps both-clear, carried and returned inspections truthful after ${first} first`, () => {
      let s = borrowScoop();
      for (const id of [first, first === 'inlet' ? 'silt' : 'inlet'])
        s = galileeAction(s, 'spring-clear-' + id);
      const source = galileeText('spring-source', s);
      expect(source).toContain('inlet stones lie beside the source');
      expect(source).toContain('entry trough is clear of silt');
      expect(source).not.toContain('interrupt');
      expect(source).not.toContain('fills the entry');
      expect(workTarget(s, 'spring-source')?.text).toBe(source);
      expect(galileeContext('spring-source', s)?.body).toContain(source);
      const held = galileeText('spring-tools', s);
      expect(held).toContain('rack is empty while you carry');
      expect(held).toContain('inlet and entry trough are clear');
      expect(held).toContain('Put the scoop back before turning');
      expect(held).not.toContain('Use it to');
      s = galileeAction(s, 'spring-return');
      const returned = galileeText('spring-tools', s);
      expect(returned).toContain('scoop lies on a low rack');
      expect(returned).toContain('Turn the channel sections with free hands');
      expect(returned).not.toContain('Put the scoop back');
      expect(galileeContext('spring-tools', s)?.body).toContain(returned);
    });
  }

  it('preserves the completed source and describes the rack after the work is settled', () => {
    const s = galileeAction(connectSpring(), 'spring-finish-patience');
    expect(s.galilee.spring.stage).toBe('complete');
    expect(galileeText('spring-source', s)).toBe(
      'A narrow ribbon of water follows the connected channel. The scoop rests on its rack, and the cleared stones lie beside the source. A traveler pauses at the receiving basin.',
    );
    expect(galileeText('spring-tools', s)).toBe(
      'The wooden scoop rests on its low rack. The inlet stones lie beside the source and the entry trough is clear of silt. Water follows the channel to a roadside basin.',
    );
  });
});

/**
 * The plan's rows stood 13 units apart, so each tile's name ran under the tile below it, and its
 * tiles and basins had soft rounded corners.
 */
describe('the channel plan', () => {
  it('names each tile clear of the next, on square tiles', async () => {
    const { channelPlan } = await import('../../src/ui/views/galilee');
    const s = galileeAction(roadStart(), 'spring-start');
    const plan = channelPlan(s);
    const tiles = [
      ...plan.matchAll(/<rect class="slab" x="([\d.-]+)" y="([\d.-]+)" width="50" height="50"\/>/g),
    ].map((m) => ({ x: +m[1]!, y: +m[2]! }));
    const names = [
      ...plan.matchAll(
        /<text x="([\d.-]+)" y="([\d.-]+)" text-anchor="middle">(Entry|Bending|North|South)</g,
      ),
    ].map((m) => ({ x: +m[1]!, y: +m[2]! }));
    expect(tiles).toHaveLength(4);
    expect(names).toHaveLength(4);
    for (const n of names)
      for (const t of tiles)
        if (Math.abs(n.x - (t.x + 25)) < 25)
          // A 12-unit name, baseline to cap, stays out of every tile in its column.
          expect(n.y - 10 >= t.y + 50 || n.y + 3 <= t.y).toBe(true);
    const viewBox = /viewBox="0 0 228 (\d+)"/.exec(plan)!;
    for (const t of tiles) expect(t.y + 50).toBeLessThanOrEqual(+viewBox[1]!);
    for (const n of names) expect(n.y + 3).toBeLessThanOrEqual(+viewBox[1]!);
    expect(plan).not.toMatch(/ rx=/);
  });
});

describe('the basins after the water flows', () => {
  it.each(['north', 'south'] as const)('name the %s basin as the one that fills', (outlet) => {
    expect(galileeText('spring-basins', borrowScoop())).toContain('Both are useful');
    const s = connectSpring(undefined, outlet);
    expect(s.galilee.spring.stage).toBe('flowing');
    const text = galileeText('spring-basins', s);
    expect(text).toContain(`Water now reaches the ${outlet} basin`);
    expect(text).toContain(`The ${outlet === 'north' ? 'south' : 'north'} basin stays dry`);
  });
});

describe('a channel section says only what still holds it back', () => {
  const reason = (s: ReturnType<typeof roadStart>): string | undefined => {
    const body = galileeContext('channel-south', s)!.body;
    const shown = /galilee-turn.*?<\/button>(?:<p class="action-blocker">(.*?)<\/p>)?<\/div>/.exec(
      body,
    )!;
    expect(body).not.toContain('Turn with free hands after');
    const offered = workTarget(s, 'channel-south')!.actions.find((a) => a.id === 'turn:south')!;
    expect(shown[1]).toBe(offered.blocker);
    return offered.blocker;
  };
  const beside = (s: ReturnType<typeof roadStart>) => {
    const next = structuredClone(s);
    const { x, z } = localGalileePlaces(next).find((p) => p.id === 'channel-south')!;
    next.position = { x, z: z + 1.5 };
    return next;
  };
  it('names each step in turn, then nothing at all', () => {
    let s = roadStart();
    expect(reason(beside(s))).toBe('Inspect both ends of the channel first.');
    s = borrowScoop();
    expect(reason(beside(s))).toBe('Clear the inlet stones and the entry silt first.');
    for (const id of ['spring-clear-inlet', 'spring-clear-silt']) s = galileeAction(s, id);
    expect(reason(beside(s))).toBe('Return the scoop to its rack first: turning takes both hands.');
    s = galileeAction(s, 'spring-return');
    expect(reason(beside(s))).toBeUndefined();
    s.position = { x: -9, z: -9 };
    expect(reason(s)).toBe('Approach this section to turn it.');
  });
});
