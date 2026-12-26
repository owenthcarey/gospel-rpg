import { describe, expect, it } from 'vitest';
import { atmosphereIcon, environmentProfiles, stormProfile } from '../../src/content/environment';

describe('The HUD’s time-of-day glyph', () => {
  it('follows the hour and the weather rather than showing a full sun everywhere', () => {
    expect(atmosphereIcon(environmentProfiles.capernaum.label)).toBe('sun');
    expect(atmosphereIcon('Evening light in the cove')).toBe('dawn');
    expect(atmosphereIcon('Dawn over the lake')).toBe('dawn');
    expect(atmosphereIcon('The warmth of the bakehouse')).toBe('door');
    expect(atmosphereIcon('Inside the gathering house')).toBe('door');
    expect(atmosphereIcon(stormProfile.label)).toBe('wave');
    // A line no profile carries keeps the ordinary sun.
    expect(atmosphereIcon('Some days later')).toBe('sun');
  });
});
