import { describe, expect, it } from 'vitest';
import { interactionVerb } from '../../src/scene/interaction';
import { allInteractables, menuName, namesAction, thingName } from '../../src/content/region';
import { campaignLayout } from '../../src/content/campaign/layouts';

describe('the first option a place offers', () => {
  it('names what is done there, in the classic hyphenated form, where Visit says too little', () => {
    const well = allInteractables.find((p) => p.id === 'well')!;
    expect(interactionVerb(well.kind, well.name, well.verb)).toBe('Pause-at');
    expect(interactionVerb('place', 'A quiet corner')).toBe('Visit');
    expect(interactionVerb('object', 'A jar')).toBe('Inspect');
    expect(interactionVerb('person', 'Ruth')).toBe('Talk-to');
  });

  // Going to Jesus opens narration among those listening, never a conversation.
  it('offers to listen to Jesus and to watch Simon’s partners, none given invented speech', () => {
    const jesus = allInteractables.find((p) => p.id === 'jesus')!;
    expect(interactionVerb(jesus.kind, jesus.name, jesus.verb)).toBe('Listen-to');
    // James and John are introduced in narration at their work by the boats.
    for (const id of ['james', 'john']) {
      const partner = allInteractables.find((p) => p.id === id)!;
      expect(interactionVerb(partner.kind, partner.name, partner.verb)).toBe('Watch');
    }
  });

  it('keeps a name that is already an action alone, whatever verb it carries', () => {
    expect(interactionVerb('place', 'Return to the lanes', 'Look-at')).toBe('');
  });

  it('agrees with a role that already says the verb', () => {
    for (const place of allInteractables) {
      if (place.verb) expect(place.verb).toMatch(/^[A-Z][a-z]+(-[a-z]+)?$/);
      if (place.kind !== 'place' || namesAction(place.name)) continue;
      const said = /^(Inspect) ·/.exec(place.role)?.[1];
      if (said) expect(interactionVerb(place.kind, place.name, place.verb), place.name).toBe(said);
    }
  });
});

describe('a name in the classic menu', () => {
  it('drops its article, as Water point rather than The water point', () => {
    expect(menuName('The water point')).toBe('Water point');
    expect(menuName('An empty jug')).toBe('Empty jug');
    expect(menuName('A spare wooden brace')).toBe('Spare wooden brace');
    expect(menuName('Amos')).toBe('Amos');
    expect(menuName('Return to the lanes')).toBe('Return to the lanes');
    expect(menuName('Theophilus')).toBe('Theophilus');
    expect(menuName('Andrew')).toBe('Andrew');
  });

  it('leaves no menu name of a place empty or still opening with an article', () => {
    for (const place of allInteractables) {
      const name = menuName(place.name);
      expect(name.length, place.name).toBeGreaterThan(2);
      expect(name, place.name).not.toMatch(/^(The|An?) /);
      expect(name[0], place.name).toBe(name[0]!.toUpperCase());
    }
  });
});

// The bakehouse oven and the farm's shelter examined only as a bare Oven and Shelter, while the
// landmarks named for them stood as invisible points a step away.
describe('a landmark drawn as scenery', () => {
  it.each([
    ['bakehouse', 'oven', 'oven-note'],
    ['roadside-farm', 'farm_shelter', 'farm-landmark'],
    ['roadside-farm', 'split_olive', 'farm-landmark'],
    ['galilee-water', 'split_rock', 'lake-split-rock'],
  ])('answers for itself in %s: %s', (region, asset, id) => {
    const decor = campaignLayout(region)!.decor.find((d) => d.asset === asset)!;
    expect(decor.interactionId).toBe(id);
    const place = allInteractables.find((p) => p.id === id)!;
    expect(Math.hypot(place.x - decor.x, place.z - decor.z)).toBeLessThan(6);
  });
});

describe('the thing Examine names', () => {
  it('is what a gateway leads to or opens, not the action its name says', () => {
    expect(thingName('Continue to the road')).toBe('Way to the road');
    expect(thingName('Return to the lanes')).toBe('Way to the lanes');
    expect(thingName('Continue to Nain')).toBe('Way to Nain');
    expect(thingName('Enter the gathering house')).toBe('Gathering house');
    expect(thingName('Enter Hannah’s bakehouse')).toBe('Hannah’s bakehouse');
    expect(thingName('Simon')).toBe('Simon');
    expect(thingName('Fishing net')).toBe('Fishing net');
  });

  it('never reads as an action for any place', () => {
    for (const place of allInteractables) {
      const name = menuName(thingName(place.name));
      expect(namesAction(name), place.name).toBe(false);
      expect(name[0], place.name).toBe(name[0]!.toUpperCase());
    }
  });
});
