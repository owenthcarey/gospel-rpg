import { expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { parseSave } from '../../src/persistence/schema';
import { harborText } from '../../src/content/harbor/conversations';
import { harborContext } from '../../src/ui/views/harbor';
import { dialogueFor } from '../../src/content/story';
import { workSurface } from '../../src/ui/views/exploration';

it.each([
  [
    'v11-landing-observed',
    'loose rope',
    'Loose rope across the entrance',
    'on the rack',
    'north–south',
    'occupy the northern approach',
    'stand at the southern approach',
  ],
  [
    'v11-landing-interrupted',
    'rope is coiled',
    'Entrance rope coiled',
    'south crossing',
    'north–south',
    'occupy the northern approach',
    'stand at the southern approach',
  ],
  [
    'v11-landing-north',
    'rope is coiled',
    'Entrance rope coiled',
    'north crossing',
    'east–west',
    'rest in their marked storage bay',
    'stand at the southern approach',
  ],
  [
    'v11-landing-south',
    'rope is coiled',
    'Entrance rope coiled',
    'south crossing',
    'east–west',
    'occupy the northern approach',
    'rest in their storage bay',
  ],
] as const)(
  '%s keeps current rope, cargo and plank facts consistent across work and inspection',
  (name, rope, ropePlan, plank, direction, nets, jars) => {
    const raw = JSON.parse(readFileSync(`tests/fixtures/saves/${name}.json`, 'utf8'));
    const state = parseSave(raw).state;
    expect(state).toEqual(raw.state);
    const before = structuredClone(state);
    for (const [id, fact] of [
      ['harbor-entrance', rope],
      ['harbor-nets', nets],
      ['harbor-jars', jars],
    ] as const) {
      const text = harborText(id, state);
      expect(text).toContain(fact);
      const context = harborContext(id, state)!;
      expect(context.body).toContain(text);
      expect(context.body).toContain('Original narration · A clear way to the water');
      expect(dialogueFor(id, state)).toMatchObject({ text, provenance: 'Original narration' });
      for (const view of [context.body, workSurface(state, id)]) {
        expect(view).toContain(ropePlan);
        expect(view).toContain(`Plank: ${plank} · ${direction}.`);
        expect(view).toContain(
          `Net cargo: ${state.harbor.cargo.nets ? 'stored' : 'north approach'}.`,
        );
        expect(view).toContain(
          `Jar cargo: ${state.harbor.cargo.jars ? 'stored' : 'south approach'}.`,
        );
        if (state.harbor.stage === 'complete')
          expect(view).not.toContain('data-action="harbor-action"');
      }
      if (state.harbor.cleared && id === 'harbor-entrance')
        expect(text).not.toContain('A loose rope');
      if (state.harbor.cargo.nets && id === 'harbor-nets')
        expect(text).not.toContain('occupy the northern approach');
      if (state.harbor.cargo.jars && id === 'harbor-jars')
        expect(text).not.toContain('stand at the southern approach');
    }
    expect(state).toEqual(before);
  },
);

it('lets Eliab follow the notes and the last attempt', () => {
  const save = (name: string) =>
    parseSave(JSON.parse(readFileSync(`tests/fixtures/saves/${name}.json`, 'utf8'))).state;
  const s = save('v11-landing-observed');
  s.harbor = { ...s.harbor, stage: 'working', notes: [], tested: false };
  expect(harborText('eliab', s)).toContain('Look at the marks on the stone');
  s.harbor.notes = ['water', 'passage'];
  expect(harborText('eliab', s)).toContain('You have read the marks and the passage.');
  s.harbor.tested = true;
  expect(harborText('eliab', s)).toContain('That last try showed where the way still catches.');
});

it('describes the plank where it lies and how it is turned', () => {
  const s = parseSave(
    JSON.parse(readFileSync('tests/fixtures/saves/v11-landing-observed.json', 'utf8')),
  ).state;
  expect(harborText('harbor-plank', s)).toContain('rests on a low rack');
  s.harbor = { ...s.harbor, plank: 'south', turn: 1 };
  expect(harborText('harbor-plank', s)).toContain(
    'at the south crossing, running north–south along the water',
  );
  s.harbor.turn = 0;
  expect(harborText('harbor-plank', s)).toContain(
    'turned east–west so both ends rest on dry stone',
  );
});
