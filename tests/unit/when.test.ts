import { describe, expect, it } from 'vitest';
import { savedWhen } from '../../src/ui/when';

const evening = '2026-12-18T21:54:00.000Z';
const morning = '2026-03-05T09:07:00.000Z';
const when = (iso: string, ...languages: string[]) => savedWhen(iso, languages, 'UTC');

describe('when a journey was saved', () => {
  it('is written as a reader of English writes it where they live', () => {
    expect(when(evening, 'en-US')).toBe('Dec 18, 9:54 PM');
    expect(when(evening, 'en-GB')).toBe('18 Dec, 21:54');
    expect(when(morning, 'en-US')).toBe('Mar 5, 9:07 AM');
  });
  it('writes an early hour as that clock writes it', () => {
    // Twenty-four hours keep their leading nought; twelve do not take one.
    expect(when(morning, 'en-GB')).toBe('5 Mar, 09:07');
    expect(when(morning, 'fr-FR')).toBe('5 Mar, 09:07');
    expect(when(morning, 'en-US')).toBe('Mar 5, 9:07 AM');
    expect(when(morning, 'en-AU')).toBe('5 Mar, 9:07 am');
    expect(when(morning, 'ar-EG')).toBe('Mar 5, 9:07 AM');
  });
  it('is in English for a device set to another language, with that reader’s clock', () => {
    // Twenty-four hours in France, Germany and Japan; twelve in Egypt and India.
    expect(when(evening, 'fr-FR')).toBe('18 Dec, 21:54');
    expect(when(evening, 'de-DE', 'de')).toBe('18 Dec, 21:54');
    expect(when(evening, 'ja-JP')).toBe('18 Dec, 21:54');
    expect(when(evening, 'ar-EG')).toBe('Dec 18, 9:54 PM');
    expect(when(evening, 'hi-IN')).toBe('Dec 18, 9:54 PM');
  });
  it('takes the reader’s English where they list it second', () => {
    expect(when(evening, 'fr-FR', 'en-GB')).toBe('18 Dec, 21:54');
    expect(when(evening, 'ja', 'en-US')).toBe('Dec 18, 9:54 PM');
  });
  it('uses only letters and figures the pixel face has', () => {
    for (const language of ['ar-EG', 'fa-IR', 'th-TH', 'zh-CN', 'he-IL', 'en-US', 'bn-BD', 'my-MM'])
      expect(when(evening, language), language).toMatch(/^[A-Za-z0-9 ,:]+$/);
  });
  it('falls back plainly with no language, or one the browser does not know', () => {
    expect(when(evening)).toBe('Dec 18, 9:54 PM');
    expect(when(evening, 'not a language tag')).toBe('Dec 18, 9:54 PM');
  });
});
