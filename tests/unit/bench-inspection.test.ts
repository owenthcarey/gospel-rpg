import { describe, expect, it } from 'vitest';
import { lifeText } from '../../src/content/life/conversations';
import { examineText } from '../../src/content/examine';
import { activeInteractables, allInteractables } from '../../src/content/region';
import { contextView } from '../../src/ui/views/campaign';
import { importSave, makeSave } from '../../src/persistence/schema';
import { action, at, district } from '../helpers/campaign';

for (const [method, source, item, otherSource] of [
  ['lashing', 'cord-basket', 'lashing-cord', 'brace-shelf'],
  ['brace', 'brace-shelf', 'wood-brace', 'cord-basket'],
] as const) {
  describe(`${method} observations follow the earned bench material`, () => {
    const initial = district();
    const planning = action(initial, 'life-bench-inspect');
    const chosen = action(planning, 'life-method-' + method);
    const held = action(chosen, 'life-take-' + method);
    const returned = action(held, 'life-return-' + method);
    const cleared = action(held, 'life-clear-bench');
    const fitted = action(cleared, 'life-fit-' + method);
    const complete = action(fitted, 'life-test-bench');
    const preparation = 'Choose this repair method at the landing bench, then free your hands.';

    for (const [stage, earned] of [
      ['initial', initial],
      ['planning', planning],
      ['chosen', chosen],
      ['returned', returned],
    ] as const) {
      it(`preserves the available material observation while ${stage}`, () => {
        const local = at(earned, source);
        // Once the method is chosen its material is offered plainly; until then it is only described.
        const baseline = at(stage === 'initial' || stage === 'planning' ? initial : chosen, source);
        expect(lifeText(source, local)).toBe(lifeText(source, baseline));
        expect(lifeText(source, local)).not.toContain('if you chose');
        const place = activeInteractables(local).find((p) => p.id === source)!;
        expect(examineText(place, local)).toBe(examineText(place));
        expect(local.campaign.carrying).toBeNull();
        const body = contextView(source, local)!.body;
        if (stage === 'initial' || stage === 'planning') expect(body).toContain(preparation);
        else expect(body).toContain(`data-value="life-take-${method}"`);
      });
    }

    for (const [stage, earned] of [
      ['held', held],
      ['fitted', fitted],
      ['complete', complete],
    ] as const) {
      it(`describes the empty source and actual material location while ${stage}`, () => {
        const saved = importSave(JSON.stringify(makeSave(at(earned, source)))).state;
        const before = structuredClone(saved);
        const place = activeInteractables(saved).find((p) => p.id === source)!;
        const narration = lifeText(source, saved)!;
        const observation = examineText(place, saved);
        expect(narration).toContain('empty');
        expect(observation).toContain('empty');
        if (stage === 'held') {
          expect(saved.campaign.carrying).toBe(item);
          expect(narration).toContain('while you carry');
          expect(observation).toContain('in your hands');
        } else {
          expect(saved.campaign.carrying).toBeNull();
          expect(saved.life.bench.stage).toBe(stage);
          expect(narration).toContain('landing bench');
          expect(observation).toContain('landing bench');
          expect(narration).not.toContain('Borrow');
          expect(narration).not.toContain('Return');
        }
        const body = contextView(source, saved)!.body;
        expect(body).toContain(narration);
        if (stage === 'held') expect(body).toContain(`data-value="life-return-${method}"`);
        else {
          expect(body).toContain(
            stage === 'fitted'
              ? 'Return to the landing bench to sit and check the seat.'
              : 'The repair is complete. A neighbor has a steady place to rest beside the landing.',
          );
          expect(body).not.toContain(preparation);
          expect(body).not.toContain('data-action="campaign-action"');
          // The other method's material is left unused, and its window asks nothing of you.
          const unused = contextView(otherSource, at(saved, otherSource))!.body;
          expect(unused).toContain('unused');
          expect(unused).not.toContain(preparation);
        }
        expect(saved).toEqual(before);
        expect(lifeText(otherSource, saved)).toContain(stage === 'held' ? 'not needed' : 'unused');
        // The bench itself is described as repaired once fitted; nothing else changes.
        for (const other of allInteractables.filter(
          (p) => p.id !== source && p.id !== 'landing-bench',
        ))
          expect(examineText(other, saved)).toBe(examineText(other, initial));
      });
    }

    // The choosing line ("Choose this repair method…, then free your hands") stood under the
    // borrow action's own free-hands reason, after the method had been chosen.
    it('gives the free-hands guidance once when other work occupies your hands', () => {
      const invited = action(chosen, 'walk-accept');
      const passage = action(invited, 'walk-passage');
      const local = at(action(passage, 'borrow-handle'), source);
      const before = structuredClone(local);
      expect(local.campaign.carrying).toBe('cart-handle');
      expect(local.life.bench.stage).toBe('working');
      const body = contextView(source, local)!.body;
      expect(body).not.toContain(preparation);
      expect(body).toContain(
        'To free your hands, return the handcart handle to its shelf in the bakehouse.',
      );
      const bench = contextView('landing-bench', at(local, 'landing-bench'))!.body;
      expect(bench).not.toContain('Choose a repair method.');
      expect(bench).toContain('To free your hands, return the handcart handle');
      expect(body).not.toContain(`data-value="life-take-${method}"`);
      expect(body).not.toContain('The repair is in place.');
      expect(body).not.toContain('The repair is complete.');
      expect(local).toEqual(before);
    });

    for (const [earned, ready] of [
      [held, false],
      [cleared, true],
    ] as const) {
      it(`keeps held material instructions consistent with ${ready ? 'cleared' : 'loose'} pieces`, () => {
        const local = at(earned, 'landing-bench');
        const narration = lifeText('landing-bench', local)!;
        expect(narration).toContain('in your hands');
        expect(narration).not.toContain('waits');
        expect(narration).not.toContain('fetching');
        expect(narration).toContain(
          ready ? 'You can fit the repair now.' : 'while holding the chosen material',
        );
        expect(contextView('landing-bench', local)?.body).toContain(narration);
      });
    }
  });
}
