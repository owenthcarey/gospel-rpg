import type { GameState, Point, Settings } from '../../game/types';
import { turnToward } from '../../game/presence';
import { passageMarkers, HOME_COMPANY } from '../../content/connection/presentation';
import { groundHeight } from '../../content/campaign/layouts';
import type { AssetLibrary, Model } from '../assets';
import { Actor, ownMoment } from './actor';

/** Saved completion reveals ambient neighbors; it never completes their earlier stories. */
export class ConnectionActivity {
  private markers = new Map<string, Model>();
  private company: Actor[] = [];
  private attention = new Map<Actor, { at: Point; left: number }>();
  private settingsValue?: Settings;
  private complete = false;
  constructor(library: AssetLibrary, s: GameState) {
    for (const p of passageMarkers(s)) {
      const marker = library.instantiate('passage_marker', 'passage-marker-' + p.id, p.id);
      marker.root.position.set(p.x, groundHeight(s.region, p), p.z);
      marker.root.rotation.y = p.heading;
      this.markers.set(p.id, marker);
    }
    if (s.region === 'capernaum')
      for (const [i, p] of HOME_COMPANY.entries()) {
        const actor = new Actor(library.instantiate('villager', 'home-company-' + i), true);
        actor.root.position.set(p.x, 0, p.z);
        actor.root.rotation.y = p.rotation;
        actor.begins = ownMoment(i);
        actor.pose('Idle');
        this.company.push(actor);
      }
    this.update(s);
  }
  update(s: GameState): void {
    for (const p of passageMarkers(s)) this.markers.get(p.id)?.root.setEnabled(p.available);
    this.complete = !!s.connection.home.reflection;
    this.visibility();
  }
  settings(s: Settings): void {
    this.settingsValue = s;
    this.visibility();
  }
  private visibility(): void {
    this.company.forEach((actor, i) =>
      actor.root.setEnabled(this.complete && (i === 0 || this.settingsValue?.quality !== 'low')),
    );
  }
  /**
   * One of the company at the door who has been greeted turns to the traveler for a few
   * seconds, then back to the others.
   */
  attend(placement: string | undefined, at: Point, seconds: number): boolean {
    const actor = this.company.find(({ root }) => root.name === placement);
    if (!actor) return false;
    this.attention.set(actor, { at: { ...at }, left: seconds });
    return true;
  }
  tick(dt: number): void {
    const still = this.settingsValue?.reducedMotion ?? false;
    for (const [i, actor] of this.company.entries()) {
      const attention = this.attention.get(actor);
      if (attention) {
        actor.turnTo(attention.at, still ? 10 : dt, 7);
        attention.left -= dt;
        if (attention.left <= 0) this.attention.delete(actor);
      } else
        actor.root.rotation.y = turnToward(
          actor.root.rotation.y,
          HOME_COMPANY[i]!.rotation,
          still ? 10 : dt,
          5,
        );
      actor.sample('Idle', dt, still);
    }
  }
}
