import { describe, expect, it } from 'vitest';
import { spokenLine } from '../../src/ui/speech';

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
  it('collapse spaces and keep to the length of a line', () => {
    expect(spokenLine('  a   b\n c ')).toBe('A b c');
    expect(spokenLine('x'.repeat(100))).toHaveLength(80);
    expect(spokenLine('   ')).toBe('');
  });
});
