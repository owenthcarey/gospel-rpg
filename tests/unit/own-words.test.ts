import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { activeInteractables } from '../../src/content/region';
import { dialogueFor } from '../../src/content/story';
import { EXPLORATION_REGIONS } from '../../src/game/campaign/types';
import { parseSave } from '../../src/persistence/schema';
import { ownWords } from '../../src/ui/speech';
import { contextView } from '../../src/ui/views/campaign';
import { homeContext } from '../../src/ui/views/connection';
import { harborContext } from '../../src/ui/views/harbor';

const saves = 'tests/fixtures/saves/';

/**
 * Half the village spoke plainly in their own windows and the other half in quotation marks,
 * though each window names its speaker.
 */
describe('A neighbor’s own window', () => {
  it('quotes nobody where the line is all their own words', () => {
    const quoted = new Set<string>();
    const plain = new Set<string>();
    for (const file of readdirSync(saves)) {
      const { state } = parseSave(JSON.parse(readFileSync(saves + file, 'utf8')));
      for (const region of EXPLORATION_REGIONS) {
        const s = { ...structuredClone(state), region };
        for (const place of activeInteractables(s)) {
          if (place.kind !== 'person') continue;
          const view =
            harborContext(place.id, s) ?? homeContext(place.id, s) ?? contextView(place.id, s);
          const lines = view
            ? [...view.body.matchAll(/<p class="panel-lead">([\s\S]*?)<\/p>/g)].map((m) => m[1]!)
            : [dialogueFor(place.id, s).text];
          for (const line of lines) (/^\s*“[^”]*”\s*$/.test(line) ? quoted : plain).add(place.id);
        }
      }
    }
    expect(plain).toContain('miriam');
    for (const id of ['joel', 'eliab', 'dalia', 'leah']) expect(plain, id).toContain(id);
    expect([...quoted]).toEqual([]);
  });
  it('keeps the marks where the telling shares the line', () => {
    expect(ownWords('“Here we are.”')).toBe('Here we are.');
    expect(ownWords('“Here we are.” “Sit down.” ')).toBe('Here we are. Sit down.');
    for (const mixed of [
      '“Here we are,” Amos says. “Sit down.”',
      'Tamar smiles. “Thank you.”',
      'The water lies still.',
    ])
      expect(ownWords(mixed)).toBe(mixed);
  });
});
