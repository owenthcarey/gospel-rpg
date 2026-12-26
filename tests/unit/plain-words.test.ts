import { readdirSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { activeInteractables } from '../../src/content/region';
import { EXPLORATION_REGIONS } from '../../src/game/campaign/types';
import { parseSave } from '../../src/persistence/schema';
import { contextView, roofTranscript } from '../../src/ui/views/campaign';
import { transcriptView } from '../../src/ui/views/episode';
import { stormTranscript } from '../../src/ui/views/lake';
import { nainTranscript } from '../../src/ui/views/road';
import { workSurface } from '../../src/ui/views/exploration';
import { harborNotice } from '../../src/content/harbor/actions';
import { roadGoal } from '../../src/game/road/objectives';
import { transition } from '../../src/game/quest';
import { TRAIL_EVIDENCE } from '../../src/game/road/types';
import { at } from '../helpers/campaign';
import { chosenShelter, preparedSpring } from '../helpers/galilee';
import { preparedHarbor } from '../helpers/harbor';
import { roadAction, roadAt, roadStart } from '../helpers/road';

// “Choose a nearby work target. Select a target to approach it. Actions become available within
// reach.” stood in every working window: the program's words for itself, not a traveler's.
it('speaks to a traveler, not of targets, sites and actions', () => {
  const spring = preparedSpring();
  const farm = chosenShelter(roadStart(), 'breeze');
  const windows = [
    ...['spring-source', 'spring-basins', 'spring-tools', 'channel-entry'].map((id) =>
      workSurface(at(spring, id), id),
    ),
    ...['rest-breeze', 'rest-shade', 'rest-supplies'].map((id) => workSurface(at(farm, id), id)),
  ];
  for (const html of windows) {
    const words = html.replace(/<[^>]+>/g, ' ');
    expect(words).toMatch(/Places around the (channel|farm)/);
    expect(words).not.toMatch(/\b(targets?|sites?|actions?|available|selected)\b/i);
  }
  const hint = harborNotice(preparedHarbor(), { type: 'harbor-action', id: 'hint' });
  expect(hint).not.toContain('available');
});

it('sends a traveler back to Tamar without talk of supported routes', () => {
  let s = roadAction(roadStart(), 'trail-accept');
  for (const id of TRAIL_EVIDENCE)
    s = transition(roadAt(s, 'road-' + id), { type: 'road-evidence', id });
  const text = roadGoal({ ...s, tracking: 'trail' })!.text;
  expect(text).toBe(
    'Tell Tamar which way both markers point. If a way doesn’t fit, you can try another.',
  );
});

it('says why a thing cannot be done yet as one traveler would to another', () => {
  let read = 0;
  for (const file of readdirSync('tests/fixtures/saves')) {
    const { state } = parseSave(JSON.parse(readFileSync('tests/fixtures/saves/' + file, 'utf8')));
    for (const region of EXPLORATION_REGIONS) {
      const s = { ...structuredClone(state), region };
      for (const { id } of activeInteractables(s)) {
        const words = (contextView(id, s)?.body ?? '').replace(/<[^>]+>/g, ' ');
        read += words.length;
        expect(words, id).not.toMatch(/\bobjects?\b|Approach this|repair method|[Uu]nplaced/);
      }
    }
  }
  expect(read).toBeGreaterThan(50_000);
});

// Three of the four had a bare link at the foot, 13px tall under a finger, each worded its own way.
it('gives every transcript the same link to its Scripture, and names what is Scripture', () => {
  const state = parseSave(
    JSON.parse(readFileSync('tests/fixtures/saves/v10-way-home-complete.json', 'utf8')),
  ).state;
  for (const [html, passage] of [
    [transcriptView(state), 'Luke 5:1–11'],
    [roofTranscript(), 'Mark 2:1–12'],
    [nainTranscript(), 'Luke 7:11–17'],
    [stormTranscript(), 'Mark 4:35–41'],
  ] as const) {
    expect(html.match(/<a [^>]*>/g)!.every((link) => link.includes('class="source-link"'))).toBe(
      true,
    );
    const link = html.indexOf(`>${passage} · World English Bible <`);
    expect(link, passage).toBeGreaterThan(0);
    expect(link).toBeLessThan(html.indexOf('<article'));
    // What is Scripture and what is the game's own is said over each, scene by scene: the roof's
    // transcript ran the two together with neither named.
    for (const scene of html.split('<article').slice(1))
      expect(scene).toMatch(/caption-source">[^<]*Original narration/);
    const quoted = html.match(/<blockquote>/g)!.length;
    expect(quoted).toBeGreaterThan(5);
    expect(html.match(/caption-source">[^<]*Scripture · WEB[^<]*<\/p><blockquote>/g)).toHaveLength(
      quoted,
    );
  }
});
