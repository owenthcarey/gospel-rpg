import { describe, expect, it } from 'vitest';
import { spokenEffect, spokenLine } from '../../src/ui/speech';

describe('spoken lines', () => {
  it('raise the first letter of each sentence, as the classic chat did', () => {
    expect(spokenLine('peace be with you')).toBe('Peace be with you');
    expect(spokenLine('hello there. where is simon? over here!  thanks')).toBe(
      'Hello there. Where is simon? Over here! Thanks',
    );
  });
  it('leave other letters, numbers and accented words as typed', () => {
    expect(spokenLine('ÉMILE said HI')).toBe('ÉMILE said HI');
    expect(spokenLine('élan')).toBe('Élan');
    expect(spokenLine('3 loaves. two fish')).toBe('3 loaves. Two fish');
  });
  it('never ends a long line on half a character', () => {
    const line = spokenLine('a'.repeat(79) + '😀 and more');
    expect(line).toBe('A' + 'a'.repeat(78));
    expect(spokenLine('a'.repeat(78) + '😀 and more')).toBe('A' + 'a'.repeat(77) + '😀');
    // Every unit left is half of nothing.
    expect(/[\ud800-\udbff](?![\udc00-\udfff])/.test(line)).toBe(false);
  });
  it('collapse spaces and keep to the length of a line', () => {
    expect(spokenLine('  a   b\n c ')).toBe('A b c');
    expect(spokenLine('x'.repeat(100))).toHaveLength(80);
    expect(spokenLine('   ')).toBe('');
  });
});

describe('spoken effects', () => {
  it('take a leading colour and then a motion, and say the words alone', () => {
    expect(spokenEffect('red:wave:hello there')).toEqual({
      line: 'Hello there',
      colour: 'red',
      motion: 'wave',
    });
    expect(spokenEffect('GLOW2: shalom')).toEqual({ line: 'Shalom', colour: 'glow2' });
    expect(spokenEffect('scroll:on the road')).toEqual({
      line: 'On the road',
      colour: 'yellow',
      motion: 'scroll',
    });
  });
  it('leave the words as typed when a prefix is not one, or out of order', () => {
    expect(spokenEffect('note: bread at noon')).toEqual({
      line: 'Note: bread at noon',
      colour: 'yellow',
    });
    expect(spokenEffect('wave:red:hi')).toEqual({
      line: 'Red:hi',
      colour: 'yellow',
      motion: 'wave',
    });
    expect(spokenEffect('time 3:15')).toEqual({ line: 'Time 3:15', colour: 'yellow' });
  });
  it('say a prefix with nothing after it as typed', () => {
    expect(spokenEffect('red:')).toEqual({ line: 'Red:', colour: 'yellow' });
    expect(spokenEffect('cyan:shake:  ')).toEqual({ line: 'Cyan:shake:', colour: 'yellow' });
    expect(spokenEffect('   ')).toEqual({ line: '', colour: 'yellow' });
  });
});
