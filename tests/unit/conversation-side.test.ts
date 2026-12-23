import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine';
import { Scene } from '@babylonjs/core/scene';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { FOREGROUND_SHARE, ScenerySightline } from '../../src/scene/environment/occlusion';
import {
  BYSTANDER_TURN,
  CONVERSATION_FRONT_ANGLE,
  CONVERSATION_SIDE_ANGLE,
  conversationAlpha,
  pastBystanders,
} from '../../src/scene/presentation/conversation';

/** The angle between the camera's look and the line between the two, from 0 to a right angle. */
function offLine(alpha: number, a: Vector3, b: Vector3): number {
  const look = new Vector3(Math.cos(alpha), 0, Math.sin(alpha)),
    line = b.subtract(a).normalize();
  return Math.acos(Math.min(1, Math.abs(Vector3.Dot(look, line))));
}
const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));

describe('The conversation camera', () => {
  const leah = new Vector3(-5.1, 0, -2.2);

  it('keeps the player’s own view when both people are already in sight', () => {
    for (const alpha of [-2.4, -1.2, 0.3, 1.1, 2.9]) {
      const traveler = leah.add(new Vector3(Math.cos(alpha + 1.2), 0, Math.sin(alpha + 1.2)));
      expect(conversationAlpha(alpha, leah, traveler)).toBe(alpha);
    }
  });

  it('turns the least it can when one would stand in front of the other', () => {
    // From every side, the traveler standing in line with the camera beyond Leah, or nearly so.
    for (let alpha = -Math.PI; alpha < Math.PI; alpha += 0.37)
      for (const skew of [0, 0.15, -0.3]) {
        const traveler = leah.add(
          new Vector3(Math.cos(alpha + skew), 0, Math.sin(alpha + skew)).scale(1.1),
        );
        const turned = conversationAlpha(alpha, leah, traveler);
        expect(offLine(turned, leah, traveler)).toBeCloseTo(CONVERSATION_SIDE_ANGLE, 6);
        // Only as far as needed, and on the side the camera was already on.
        const turn = Math.abs(wrap(turned - alpha));
        expect(turn).toBeLessThanOrEqual(CONVERSATION_SIDE_ANGLE + 1e-9);
        expect(turn).toBeCloseTo(CONVERSATION_SIDE_ANGLE - offLine(alpha, leah, traveler), 6);
      }
  });

  /** Leah, nearer the camera than the traveler she spoke to, was framed from behind. */
  it('never frames the speaker from behind, turning the least it can to see her face', () => {
    for (let alpha = -Math.PI; alpha < Math.PI; alpha += 0.37)
      for (const skew of [Math.PI, Math.PI - 0.2, Math.PI + 0.5, 2]) {
        const traveler = leah.add(
          new Vector3(Math.cos(alpha + skew), 0, Math.sin(alpha + skew)).scale(1.1),
        );
        const turned = conversationAlpha(alpha, leah, traveler);
        const facing = Math.atan2(traveler.z - leah.z, traveler.x - leah.x);
        const round = Math.abs(wrap(turned - facing));
        expect(round).toBeCloseTo(CONVERSATION_FRONT_ANGLE, 6);
        // From the side the camera was already on, and no further than to the speaker's profile.
        expect(Math.abs(wrap(turned - alpha))).toBeCloseTo(
          Math.abs(wrap(alpha - facing)) - CONVERSATION_FRONT_ANGLE,
          6,
        );
      }
  });

  it('leaves the view alone for people standing in the same place', () => {
    expect(conversationAlpha(0.7, leah, leah.add(new Vector3(0.1, 0, 0.1)))).toBe(0.7);
  });

  it('is the orbit every conversation is framed from', () => {
    const source = readFileSync('src/scene/presentation/conversation.ts', 'utf8');
    expect(source).toContain('const from = conversationAlpha(this.bookmark.alpha, a, b);');
  });
});

describe('Leaves in the near corners of a conversation shot', () => {
  it('fade when well in front of both people and in view, and only then', () => {
    const engine = new NullEngine();
    try {
      const scene = new Scene(engine),
        sight = new ScenerySightline();
      const camera = new Vector3(0, 6, -8),
        people = [new Vector3(-0.5, 0, 0), new Vector3(0.5, 0, 0)];
      const crown = (x: number, y: number, z: number) => {
        const mesh = CreateBox('crown', { size: 1.2 }, scene);
        mesh.position.set(x, y, z);
        return [mesh];
      };
      const always = () => true,
        never = () => false;
      // Low across the near corner, a few metres from the camera.
      expect(sight.foreground(crown(2.5, 3.5, -5), camera, people, always)).toBe(true);
      // Out of frame, it hides nothing.
      expect(sight.foreground(crown(2.5, 3.5, -5), camera, people, never)).toBe(false);
      // Beside or behind the people it is part of the scene.
      expect(sight.foreground(crown(2.5, 1, 0), camera, people, always)).toBe(false);
      expect(sight.foreground(crown(0, 2, 3), camera, people, always)).toBe(false);
      // A great crown just behind them reaches toward the camera, but stands behind them.
      const great = crown(0, 2, 1.5);
      great[0]!.scaling.setAll(6);
      expect(sight.foreground(great, camera, people, always)).toBe(false);
      // Hidden scenery is never foreground.
      const hidden = crown(2.5, 3.5, -5);
      hidden[0]!.isVisible = false;
      expect(sight.foreground(hidden, camera, people, always)).toBe(false);
      expect(FOREGROUND_SHARE).toBeLessThan(1);
    } finally {
      engine.dispose();
    }
  });

  it('fade only for dialogue, and only leaves', () => {
    const source = readFileSync('src/scene/world.ts', 'utf8');
    expect(source).toMatch(
      /o\.kind === 'foliage' \? SEEN_WHOLE : undefined,\s*\),\s*\) \|\|\s*\(o\.kind === 'foliage' &&\s*this\.scenerySightline\.foreground\(/,
    );
  });
});

describe('A neighbour sitting across a conversation shot', () => {
  const speaker = new Vector3(0, 0, 0),
    traveler = new Vector3(1.4, 0, 0);
  // The camera orbits the pair at a fixed height and distance.
  const eyeAt = (alpha: number) => new Vector3(0.7 + Math.cos(alpha) * 7, 5, Math.sin(alpha) * 7);
  const between = (alpha: number, t: number) =>
    speaker.add(eyeAt(alpha).subtract(speaker).scale(t)).multiply(new Vector3(1, 0, 1));

  it('leaves the shot alone when nobody stands across it', () => {
    expect(pastBystanders(-1.4, eyeAt, [speaker, traveler], [])).toBe(-1.4);
    const aside = [new Vector3(-6, 0, 4)];
    expect(pastBystanders(-1.4, eyeAt, [speaker, traveler], aside)).toBe(-1.4);
  });

  it('turns the least it can until the speaker is in sight again', () => {
    const neighbour = between(-1.4, 0.15);
    const turned = pastBystanders(-1.4, eyeAt, [speaker, traveler], [neighbour]);
    expect(turned).not.toBe(-1.4);
    expect(Math.abs(turned + 1.4)).toBeLessThanOrEqual(BYSTANDER_TURN + 1e-9);
    // One step less would still look through the neighbour.
    const less = -1.4 + Math.sign(turned + 1.4) * (Math.abs(turned + 1.4) - 0.1);
    expect(pastBystanders(less, eyeAt, [speaker, traveler], [neighbour])).not.toBe(less);
    // And from the turned orbit there is nothing left to see past.
    expect(pastBystanders(turned, eyeAt, [speaker, traveler], [neighbour])).toBe(turned);
  });

  /** A neighbour at Miriam's stall stood a shoulder's width off the line and hid her chest. */
  it('sees past a shoulder as well as a body standing square in the way', () => {
    const square = between(-1.4, 0.15),
      aside = new Vector3(-Math.sin(-1.4), 0, Math.cos(-1.4)).scale(0.4);
    const turned = pastBystanders(-1.4, eyeAt, [speaker, traveler], [square.add(aside)]);
    expect(turned).not.toBe(-1.4);
    expect(pastBystanders(turned, eyeAt, [speaker, traveler], [square.add(aside)])).toBe(turned);
  });

  it('keeps to the orbits the shot may take', () => {
    const neighbour = between(-1.4, 0.15);
    const turned = pastBystanders(
      -1.4,
      eyeAt,
      [speaker, traveler],
      [neighbour],
      (alpha) => alpha < -1.4,
    );
    expect(turned).toBeLessThan(-1.4);
  });

  it('is how the conversation shot chooses its orbit', () => {
    const source = readFileSync('src/scene/presentation/conversation.ts', 'utf8');
    expect(source).toContain('alpha: this.pastBystanders(from, a, b, frame)');
    expect(source).toContain('actorsIn(this.camera.getScene())');
  });
});
