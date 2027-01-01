import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { conversationContinues } from '../../src/content/campaign/actions';
import { parseSave } from '../../src/persistence/schema';
import { neighborhoodText } from '../../src/content/campaign/conversations';
import { district } from '../helpers/campaign';
import { contextView } from '../../src/ui/views/campaign';
import type { GameState } from '../../src/game/types';

function table(
  delivered: ('bread' | 'water')[],
  carrying: GameState['campaign']['carrying'] = null,
) {
  const s = district();
  s.campaign.table = { stage: 'preparing', location: 'courtyard', delivered };
  s.campaign.carrying = carrying;
  return s;
}

describe('Hannah follows the table once a place is chosen', () => {
  it('still offers the choice before a table is picked', () => {
    const s = district();
    s.campaign.table = { stage: 'preparing', location: null, delivered: [] };
    expect(neighborhoodText('hannah', s)).toContain('choose the place');
  });
  it('names what is still to bring', () => {
    expect(neighborhoodText('hannah', table([]))).toBe(
      '“The courtyard table it is,” Hannah says. “The bread waits on the shelf, and the jug still needs filling at the water point. Bring them in whichever order suits your walk.”',
    );
    expect(neighborhoodText('hannah', table(['bread']))).toContain(
      'The bread is already there. The jug still needs filling at the water point.',
    );
    expect(neighborhoodText('hannah', table(['water']))).toContain(
      'The water is already there. The bread waits on the shelf.',
    );
  });
  it('notices what is in your hands', () => {
    expect(neighborhoodText('hannah', table(['water'], 'bread-basket'))).toContain(
      'The bread is in your hands.',
    );
    expect(neighborhoodText('hannah', table(['bread'], 'empty-jug'))).toContain(
      'The jug in your hands still needs filling',
    );
    expect(neighborhoodText('hannah', table([], 'water-jug'))).toContain(
      'The bread waits on the shelf, and the filled jug is in your hands.',
    );
  });
  it('asks to finish once both are placed', () => {
    expect(neighborhoodText('hannah', table(['bread', 'water']))).toContain('both in place');
  });
});

describe('Amos moves on from his invitation once it is accepted', () => {
  it('asks only which way once you have agreed to walk', () => {
    const s = district();
    expect(neighborhoodText('amos', s)).toContain('Would you walk with me?');
    s.campaign.walk = { ...s.campaign.walk, stage: 'invited', route: null };
    const asked = neighborhoodText('amos', s);
    expect(asked).toContain('Which way shall we go?');
    expect(asked).not.toContain('Would you walk with me?');
  });
});

describe('the shelves and tables follow the bread and water', () => {
  it('describe the bread shelf by where its basket is', () => {
    expect(neighborhoodText('bread-shelf', table([]))).toContain(
      'A woven basket holds fresh bread.',
    );
    expect(neighborhoodText('bread-shelf', table([], 'bread-basket'))).toContain(
      'There is a gap on the shelf while you carry its basket of bread.',
    );
    expect(neighborhoodText('bread-shelf', table(['bread']))).toBe(
      'There is a gap on the shelf. Its basket of bread is on the courtyard table.',
    );
  });
  it('describe the jug shelf by where its jug is', () => {
    expect(neighborhoodText('jug-shelf', table([], 'empty-jug'))).toContain(
      'Fill it at the water point',
    );
    expect(neighborhoodText('jug-shelf', table([], 'water-jug'))).toContain(
      'its jug, now filled. Bring it to your chosen table.',
    );
    expect(neighborhoodText('jug-shelf', table(['water']))).toContain('on the courtyard table');
  });
  it('describe the chosen table by what is on it, and leave the other one aside', () => {
    expect(neighborhoodText('courtyard-table', table([]))).toContain('It is still bare.');
    expect(neighborhoodText('courtyard-table', table(['water']))).toContain(
      'The filled jug is already here, waiting for the bread.',
    );
    expect(neighborhoodText('courtyard-table', table(['bread', 'water']))).toContain(
      'Bread and water stand on it together',
    );
    expect(neighborhoodText('bakehouse-table', table(['bread']))).toContain(
      'You chose the courtyard table for your welcome',
    );
  });
});

describe('the handle’s place follows the handcart handle', () => {
  it('is bare while the handle is carried and settled once the passage is open', () => {
    const s = district();
    expect(neighborhoodText('tool-shelf', s)).toContain('The removable handle fits the handcart');
    s.campaign.carrying = 'cart-handle';
    expect(neighborhoodText('tool-shelf', s)).toContain(
      'The place by the wall is bare while you carry',
    );
    expect(neighborhoodText('passage', s)).toContain(
      'The handle in your hands fits the iron sockets at its front',
    );
    s.campaign.walk = { ...s.campaign.walk, stage: 'invited', route: 'passage' };
    expect(neighborhoodText('amos', s)).toContain('“You have the handle,” Amos says.');
    s.campaign.carrying = null;
    s.campaign.walk = { ...s.campaign.walk, gateOpen: true };
    expect(neighborhoodText('tool-shelf', s)).toContain('the passage stays open');
  });
});

describe('Hannah after the roof account', () => {
  it('keeps her reflection for the aftermath and the table work after it', () => {
    const s = table(['bread']);
    s.campaign.roof = { ...s.campaign.roof, stage: 'aftermath' };
    expect(neighborhoodText('hannah', s)).toContain('the room before, and the room after');
    s.campaign.roof = { ...s.campaign.roof, stage: 'complete' };
    expect(neighborhoodText('hannah', s)).toContain('The bread is already there.');
    s.campaign.table = { stage: 'preparing', location: null, delivered: [] };
    expect(neighborhoodText('hannah', s)).toContain('choose the place');
    s.campaign.table = { stage: 'not-started', location: null, delivered: [] };
    expect(neighborhoodText('hannah', s)).toContain('the room before, and the room after');
  });
});

describe('the people directory remembers every finished story', () => {
  it('gives the neighbours of finished stories their own remembered line', async () => {
    const { journalPeople } = await import('../../src/ui/views/journal');
    const s = district();
    expect(journalPeople(s)).not.toContain('you prepared with her');
    s.campaign.table = { stage: 'complete', location: 'bakehouse', delivered: ['bread', 'water'] };
    s.campaign.visited = { ...s.campaign.visited, bakehouse: { x: 0, z: 0 } };
    s.villageStory = 'complete';
    s.harbor = { ...s.harbor, stage: 'complete', plank: 'north' };
    const html = journalPeople(s);
    expect(html).toContain('Bread and water remain on the bakehouse table you prepared with her.');
    expect(html).toContain(
      'He keeps a seat in the shade, with room beside him after your ordinary morning.',
    );
    expect(html).toContain('The north crossing stays clear at his landing.');
  });
});

describe('Ruth and Hannah look toward the finished table', () => {
  it('say “the table” when it stands where they are', () => {
    const s = district();
    s.campaign.table = { stage: 'complete', location: 'courtyard', delivered: ['bread', 'water'] };
    expect(neighborhoodText('ruth', s)).toContain('Ruth smiles toward the table.');
    expect(neighborhoodText('hannah', s)).toContain('Hannah glances toward the courtyard.');
    s.campaign.table.location = 'bakehouse';
    expect(neighborhoodText('ruth', s)).toContain('Ruth smiles toward the bakehouse.');
    expect(neighborhoodText('hannah', s)).toContain('Hannah glances toward the table.');
  });
});

describe('The note beneath a conversation with nothing left to choose', () => {
  const note = (id: string, s: GameState) =>
    contextView(id, s)!.body.match(/<p class="content-note">([^<]*)<\/p>/)?.[1];

  it('names the step still ahead on a walk with Amos, not the one behind', () => {
    const s = district();
    s.campaign.walk.stage = 'walking';
    s.campaign.walk.route = 'outer';
    expect(note('amos', s)).toBe('Reach the courtyard together.');
    s.campaign.walk.stage = 'complete';
    expect(note('amos', s)).toBeUndefined();
  });

  it('says nothing stale once a story is finished', () => {
    const s = district();
    s.life.thread = { ...s.life.thread, stage: 'complete' };
    s.campaign.table = { stage: 'complete', location: 'courtyard', delivered: ['bread', 'water'] };
    for (const id of ['thread-clue', 'cloth-clue', 'sewing-rest', 'bread-shelf', 'jug-shelf'])
      expect(note(id, s), id).toBeUndefined();
    expect(note('water-point', s) ?? '').not.toContain('empty jug');
    expect(note('bakehouse-table', s)).toBeUndefined();
  });

  it('still says what comes first before a story begins', () => {
    const s = district();
    expect(note('thread-clue', s)).toBe('First speak with Ruth about her missing sewing pouch.');
    expect(note('bread-shelf', s)).toBe('Choose a table with Hannah first.');
  });

  it('asks nothing of hands that do not hold the thing to set back', () => {
    const s = district();
    s.campaign.walk = { ...s.campaign.walk, stage: 'complete', route: 'outer' };
    expect(note('tool-shelf', s)).toBeUndefined();
    expect(contextView('tool-shelf', s)!.body).toContain('You took the outer lane with Amos');
    for (const place of ['tool-shelf', 'bread-shelf', 'jug-shelf', 'sewing-rest', 'cord-basket'])
      expect(note(place, s) ?? '', place).not.toContain('While carrying');
  });

  it('tells the jug’s bearer where it goes, and sends the pouch’s finder to Ruth', () => {
    const s = district();
    expect(note('water-point', s)).toBe(
      'Choose a table with Hannah first, then bring the empty jug from her bakehouse.',
    );
    expect(note('sewing-rest', s)).toBe('First speak with Ruth about her missing sewing pouch.');
    s.campaign.table = { stage: 'preparing', location: 'courtyard', delivered: [] };
    expect(note('water-point', s)).toBe('Bring the empty jug from the bakehouse shelf.');
    s.campaign.carrying = 'water-jug';
    expect(note('water-point', s)).toBe('Your jug is full. Take it to your chosen table.');
    s.campaign.carrying = null;
    s.campaign.table.delivered = ['water'];
    expect(note('water-point', s)).toBe('The water is already on the table you chose.');
  });

  it('asks at the chosen table only for what is not on it yet', () => {
    const s = district();
    s.campaign.table = { stage: 'preparing', location: 'courtyard', delivered: [] };
    expect(note('courtyard-table', s)).toBe('Bring bread and water here, in either order.');
    s.campaign.table.delivered = ['bread'];
    expect(note('courtyard-table', s)).toBe('Fill the jug at the water point and bring it here.');
    s.campaign.table.delivered = ['water'];
    expect(note('courtyard-table', s)).toBe('Bring the bread from its shelf in the bakehouse.');
  });

  it('asks at the bench only for the material once the loose pieces are stacked', () => {
    const s = district();
    s.life.bench = { ...s.life.bench, stage: 'working', method: 'lashing', cleared: false };
    expect(contextView('landing-bench', s)!.body).toContain('Clear the loose pieces or fetch');
    s.life.bench.cleared = true;
    const { body } = contextView('landing-bench', s)!;
    expect(body).toContain('stacked safely');
    expect(body).not.toContain('Clear the loose pieces');
    expect(body).toContain('Bring the spare cord from its basket beside the landing.');
  });

  it('gives every place kept for its note something of its own to see', () => {
    const s = district();
    for (const place of ['water-point', 'lane-note', 'house-note', 'beam-note', 'oven-note'])
      expect(contextView(place, s)!.body, place).not.toContain('look around');
  });

  it('speaks of full hands only when they alone stand in the way', () => {
    const s = district();
    s.campaign.carrying = 'cart-handle';
    expect(note('bread-shelf', s)).toBe('Choose a table with Hannah first.');
    s.campaign.table = { stage: 'preparing', location: 'courtyard', delivered: [] };
    expect(note('bread-shelf', s)).toMatch(/^To free your hands, return the /);
    s.campaign.carrying = null;
    expect(note('bread-shelf', s)).toBeUndefined();
    s.campaign.table.delivered = ['bread'];
    expect(note('bread-shelf', s)).toBe('The bread is already on the table you chose.');
    s.campaign.table.delivered = ['water'];
    expect(note('jug-shelf', s)).toBe('The water is already on the table you chose.');
  });
});

describe('A conversation that goes on after something changes hands', () => {
  const fixture = (file: string) =>
    parseSave(JSON.parse(readFileSync(`tests/fixtures/saves/${file}`, 'utf8'))).state;

  it('keeps Ruth talking once her pouch is back, with the endings still to choose', () => {
    const carrying = fixture('v6-carrying-pouch.json');
    const returned = structuredClone(carrying);
    returned.region = 'capernaum-lanes';
    returned.position = { x: 6, z: 4 };
    returned.campaign.carrying = null;
    returned.life.thread.stage = 'returned';
    expect(conversationContinues('life-return-pouch', returned)).toBe(true);
  });

  it('lets a shelf or table close the panel, since no one is there to go on talking', () => {
    const s = district();
    expect(conversationContinues('take-jug', s)).toBe(false);
    expect(conversationContinues('return-bread', s)).toBe(false);
  });
});

describe('The people directory after the fishermen have gone', () => {
  it('no longer places Jesus by the water once he has gone on', async () => {
    const { journalPeople } = await import('../../src/ui/views/journal');
    const s = parseSave(
      JSON.parse(readFileSync('tests/fixtures/saves/v8-living-galilee-complete.json', 'utf8')),
    ).state;
    const jesus = journalPeople(s).match(/<h3>Jesus<\/h3><p>([^<]+)<\/p>/)![1];
    expect(jesus).toBe('Teacher from Nazareth');
    const arrival = parseSave(
      JSON.parse(readFileSync('tests/fixtures/saves/v1-arrival.json', 'utf8')),
    ).state;
    expect(journalPeople(arrival)).toMatch(/<h3>Jesus<\/h3><p>By the water<\/p>/);
  });
});
