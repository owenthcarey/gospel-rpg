import { newHarbor } from '../game/harbor/types';
import { ToldError } from '../game/told';
import { parseHarbor } from './harbor';
import { harborJournalIds } from '../game/harbor/progress';
import { parseConnection } from './connection';
import { newConnection } from '../game/connection/types';
import { homeJournalIds } from '../game/connection/progress';
import { newLake, isLakeRegion } from '../game/lake/types';
import { lakeJournalIds } from '../game/lake/progress';
import { parseLake } from './lake';
import { parseGalilee } from './galilee';
import { newGalilee, GALILEE_ITEMS } from '../game/galilee/types';
import { galileeJournalIds } from '../game/galilee/progress';
import { newCampaign, REGION_IDS, STORY_TRACKS } from '../game/campaign/types';
import { campaignJournalIds } from '../game/campaign/progress';
import { parseCampaign, regionBounds, validPoint } from './campaign';
import { newEpisode, type RegionId } from '../game/episode/types';
import { episodeJournalIds } from '../game/episode/progress';
import { parseEpisode } from './episode';
import { journalEntries } from '../content/story';
import type { GameState, Settings } from '../game/types';
import { DEFAULT_SETTINGS } from '../game/types';
import { newLife } from '../game/life/types';
import { lifeJournalIds } from '../game/life/progress';
import { parseLife } from './life';
import { newRoad, isRoadRegion } from '../game/road/types';
import { roadJournalIds } from '../game/road/progress';
import { parseRoad } from './road';

export const SAVE_VERSION = 11;
export const MAX_SAVE_BYTES = 128 * 1024;
export interface SaveFile {
  version: 11;
  region: RegionId;
  savedAt: string;
  state: GameState;
}
export class SaveError extends ToldError {
  override name = 'SaveError';
}
/**
 * A part's own complaint about a save, told to the player as written. Anything else a part
 * throws over damaged data (a missing field read, say) is still a save that cannot be read.
 */
function told<T>(parse: () => T): T {
  try {
    return parse();
  } catch (error) {
    throw new SaveError(
      error instanceof Error && error.message.startsWith('This save ')
        ? error.message
        : 'This file is not a valid journey save.',
    );
  }
}
const record = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const finite = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);
function stringList(value: unknown, allowed: readonly string[]): value is string[] {
  return (
    Array.isArray(value) &&
    value.length <= allowed.length &&
    new Set(value).size === value.length &&
    value.every((v) => typeof v === 'string' && allowed.includes(v))
  );
}

export function makeSave(state: GameState): SaveFile {
  return parseSave({
    version: SAVE_VERSION,
    region: state.region,
    savedAt: new Date().toISOString(),
    state: structuredClone(state),
  });
}

/** Treat both IndexedDB records and uploaded JSON as untrusted input. */
export function parseSave(raw: unknown): SaveFile {
  if (!record(raw)) throw new SaveError('This file is not a valid journey save.');
  // A newer game may shape its save in ways this one cannot read, so its version speaks first.
  if (typeof raw.version === 'number' && raw.version > SAVE_VERSION)
    throw new SaveError(
      'This save is from a newer version of The Way. Update the game before importing it.',
    );
  // Some other file altogether, rather than a journey whose record is damaged.
  if (typeof raw.version !== 'number' || !record(raw.state))
    throw new SaveError('This file is not a valid journey save.');
  if (raw.version === 1 && record(raw.state)) {
    raw = {
      ...raw,
      version: 2,
      region: 'capernaum',
      state: {
        ...raw.state,
        discoveries: raw.state.discoveries ?? [],
        playTime: raw.state.playTime ?? 0,
      },
    };
  }
  // Existing discoveries count toward Ezra's invitation, including in completed chapters.
  if (record(raw) && raw.version === 2 && record(raw.state)) {
    raw = {
      ...raw,
      version: 3,
      state: { ...raw.state, villageStory: 'not-started' },
    };
  }
  if (record(raw) && raw.version === 3 && raw.region === 'capernaum' && record(raw.state)) {
    raw = {
      ...raw,
      version: 4,
      state: {
        ...raw.state,
        region: 'capernaum',
        episode: newEpisode(),
        tracking: 'main',
        villageMemory: null,
      },
    };
  }
  if (
    record(raw) &&
    raw.version === 4 &&
    ['capernaum', 'lake-gennesaret'].includes(String(raw.region)) &&
    record(raw.state)
  ) {
    raw = { ...raw, version: 5, state: { ...raw.state, campaign: newCampaign() } };
  }
  if (
    !record(raw) ||
    (raw.version !== 5 &&
      raw.version !== 6 &&
      raw.version !== 7 &&
      raw.version !== 8 &&
      raw.version !== 9 &&
      raw.version !== 10 &&
      raw.version !== 11) ||
    !REGION_IDS.some((id) => id === raw.region) ||
    typeof raw.savedAt !== 'string' ||
    !Number.isFinite(Date.parse(raw.savedAt)) ||
    !record(raw.state)
  )
    throw new SaveError('The save format is damaged or unsupported.');
  const s: Record<string, unknown> = {
    ...raw.state,
    ...(Number(raw.version) < 11 ? { harbor: newHarbor() } : {}),
    ...(Number(raw.version) < 10 ? { connection: newConnection() } : {}),
    ...(raw.version === 5 ? { life: newLife() } : {}),
    ...(Number(raw.version) < 7 ? { road: newRoad() } : {}),
    ...(Number(raw.version) < 8 ? { galilee: newGalilee() } : {}),
    ...(Number(raw.version) < 9 ? { lake: newLake() } : {}),
  };
  if (
    Number(raw.version) < 7 &&
    (isRoadRegion(String(raw.region)) ||
      raw.region === 'nain-account' ||
      ['nain', 'trail', 'company'].includes(String(s.tracking)))
  )
    throw new SaveError('This older save contains unknown road progress.');
  if (
    Number(raw.version) < 8 &&
    (['spring', 'shelter'].includes(String(s.tracking)) ||
      (record(s.campaign) &&
        GALILEE_ITEMS.includes(s.campaign.carrying as (typeof GALILEE_ITEMS)[number])))
  )
    throw new SaveError('This older save contains unknown Galilee progress.');
  if (
    Number(raw.version) < 9 &&
    (isLakeRegion(String(raw.region)) ||
      raw.region === 'storm-account' ||
      ['storm', 'crossing'].includes(String(s.tracking)))
  )
    throw new SaveError('This older save contains unknown lake progress.');
  if (
    Number(raw.version) < 10 &&
    (s.tracking === 'home' ||
      (raw.state.connection &&
        JSON.stringify(raw.state.connection) !== JSON.stringify(newConnection())))
  )
    throw new SaveError('This older save contains unknown connected-journey progress.');
  // Old saves cannot introduce newly earned stories, held items, or tracking.
  if (raw.version === 5) {
    if (
      ['belonging', 'rest'].includes(String(s.tracking)) ||
      (record(s.campaign) &&
        ['sewing-pouch', 'lashing-cord', 'wood-brace'].includes(String(s.campaign.carrying)))
    )
      throw new SaveError('This older save contains unknown story progress.');
  }
  if (
    s.region !== raw.region ||
    !STORY_TRACKS.some((id) => id === s.tracking) ||
    typeof s.tracking !== 'string' ||
    (s.villageMemory !== null && !['well', 'olive', 'shore'].includes(String(s.villageMemory)))
  )
    throw new SaveError('This save contains invalid region or story tracking.');
  let episode;
  try {
    episode = parseEpisode(s.episode, s.quest, raw.region as RegionId);
  } catch {
    throw new SaveError('This save contains inconsistent episode progress.');
  }
  if (
    ['roof', 'neighbors', 'table', 'belonging', 'rest'].includes(String(s.tracking)) &&
    episode.stage !== 'complete'
  )
    throw new SaveError('The tracked chapter is not available in this save.');
  let campaign;
  try {
    campaign = parseCampaign(s.campaign, episode.stage, raw.region as RegionId);
  } catch {
    throw new SaveError('This save contains inconsistent chapter or neighborhood progress.');
  }
  let life;
  try {
    life = parseLife(s.life, campaign, episode.stage);
  } catch {
    throw new SaveError('This save contains inconsistent investigation or bench progress.');
  }
  // The road and the lake both read where the traveler stands, so a damaged position is named
  // for what it is before either is asked.
  if (!record(s.position) || !finite(s.position.x) || !finite(s.position.z))
    throw new SaveError('This save contains invalid progress or a damaged player position.');
  let road;
  try {
    road = parseRoad(s.road, campaign.roof.stage, raw.region as RegionId, s.position);
  } catch {
    throw new SaveError('This save contains inconsistent road, companion or Nain progress.');
  }
  if (
    ['nain', 'trail', 'company'].includes(String(s.tracking)) &&
    campaign.roof.stage !== 'complete'
  )
    throw new SaveError('The tracked road story is not available in this save.');
  // The lake, the landing, the spring and the way home each word their own complaint for the
  // player. Thrown bare, it reached them as "Something went wrong. Please try again.", and
  // trying again with the same file never helps.
  const lake = told(() =>
    parseLake(s.lake, road.chapter.stage, raw.region as RegionId, s.position),
  );
  if (['storm', 'crossing'].includes(String(s.tracking)) && road.chapter.stage !== 'complete')
    throw new SaveError('The tracked lake story is not available in this save.');
  const harbor = told(() => parseHarbor(s.harbor));
  if (Number(raw.version) < 11 && s.tracking === 'harbor')
    throw new SaveError('This older save contains unknown landing progress.');
  const galilee = told(() => parseGalilee(s.galilee, campaign));
  if (['spring', 'shelter'].includes(String(s.tracking)) && campaign.roof.stage !== 'complete')
    throw new SaveError('The tracked Galilee story is not available in this save.');
  if (
    !record(s.position) ||
    !finite(s.position.x) ||
    !finite(s.position.z) ||
    !validPoint(s.position, regionBounds(raw.region as RegionId)) ||
    typeof s.quest !== 'string' ||
    !['not-started', 'gathering', 'delivered', 'complete'].includes(s.quest) ||
    !stringList(s.inventory, ['net', 'bread']) ||
    !stringList(s.discoveries, ['shore', 'well', 'olive']) ||
    typeof s.villageStory !== 'string' ||
    !['not-started', 'exploring', 'complete'].includes(s.villageStory) ||
    !stringList(s.journal, Object.keys(journalEntries)) ||
    !finite(s.playTime) ||
    s.playTime < 0 ||
    s.playTime > 1e9
  )
    throw new SaveError('This save contains invalid progress or a damaged player position.');
  if (s.quest !== 'gathering' && s.inventory.length > 0)
    throw new SaveError('This save has inconsistent quest items.');
  if (
    !s.journal.includes('arrival') ||
    (s.quest !== 'not-started' && !s.journal.includes('simon')) ||
    (['delivered', 'complete'].includes(String(s.quest)) && !s.journal.includes('delivered')) ||
    (s.quest === 'complete' && !s.journal.includes('complete')) ||
    s.inventory.some((item) => !(s.journal as string[]).includes(item)) ||
    s.discoveries.some((id) => !(s.journal as string[]).includes(id))
  )
    throw new SaveError('This save has an incomplete journey record.');
  if (
    s.villageMemory !== null &&
    (typeof s.villageMemory !== 'string' ||
      s.discoveries.length !== 3 ||
      s.villageStory === 'not-started')
  )
    throw new SaveError('This save contains an invalid village memory.');
  const connection = told(() =>
    parseConnection(s.connection, {
      ...s,
      harbor,
      episode,
      campaign,
      life,
      road,
      galilee,
      lake,
    } as unknown as GameState),
  );
  const expectedJournal = new Set([
    ...harborJournalIds(harbor),
    ...homeJournalIds(connection.home),
    'arrival',
    ...s.discoveries,
    ...episodeJournalIds(episode),
    ...campaignJournalIds(campaign),
    ...lifeJournalIds(life),
    ...roadJournalIds(road),
    ...galileeJournalIds(galilee),
    ...lakeJournalIds(lake),
  ]);
  if (s.villageStory !== 'not-started') expectedJournal.add('ezra-invitation');
  if (s.villageStory === 'complete') {
    if (s.discoveries.length !== 3)
      throw new SaveError('This save has an incomplete village story.');
    expectedJournal.add('ezra-memory');
  }
  if (s.quest !== 'not-started') expectedJournal.add('simon');
  if (s.quest === 'gathering') s.inventory.forEach((id) => expectedJournal.add(id));
  if (s.quest === 'delivered' || s.quest === 'complete') {
    ['net', 'bread', 'delivered'].forEach((id) => expectedJournal.add(id));
  }
  if (s.quest === 'complete') expectedJournal.add('complete');
  if (
    s.journal.length !== expectedJournal.size ||
    s.journal.some((id) => !expectedJournal.has(id))
  ) {
    throw new SaveError('This save has inconsistent journal progress.');
  }
  return {
    version: 11,
    region: raw.region as RegionId,
    savedAt: raw.savedAt,
    state: {
      region: raw.region as RegionId,
      connection,
      harbor,
      episode,
      campaign,
      life,
      road,
      galilee,
      lake,
      tracking: s.tracking as GameState['tracking'],
      villageMemory: s.villageMemory as GameState['villageMemory'],
      position: { x: s.position.x, z: s.position.z },
      quest: s.quest as GameState['quest'],
      inventory: [...s.inventory] as GameState['inventory'],
      discoveries: [...s.discoveries] as GameState['discoveries'],
      villageStory: s.villageStory as GameState['villageStory'],
      journal: [...s.journal],
      playTime: s.playTime,
    },
  };
}

export function importSave(text: string): SaveFile {
  if (new TextEncoder().encode(text).length > MAX_SAVE_BYTES)
    throw new SaveError('This file is too large to be a journey save (maximum 128 KB).');
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new SaveError('The file is not readable JSON. Choose an exported journey file.');
  }
  return parseSave(data);
}

export function parseSettings(raw: unknown): Settings {
  if (!record(raw)) return { ...DEFAULT_SETTINGS };
  return {
    guidance: raw.guidance === 'explore' ? 'explore' : 'full',
    textSize: raw.textSize === 'large' ? 'large' : 'standard',
    sound: typeof raw.sound === 'boolean' ? raw.sound : DEFAULT_SETTINGS.sound,
    volume: finite(raw.volume) ? Math.max(0, Math.min(1, raw.volume)) : DEFAULT_SETTINGS.volume,
    musicVolume: finite(raw.musicVolume)
      ? Math.max(0, Math.min(1, raw.musicVolume))
      : DEFAULT_SETTINGS.musicVolume,
    ambienceVolume: finite(raw.ambienceVolume)
      ? Math.max(0, Math.min(1, raw.ambienceVolume))
      : DEFAULT_SETTINGS.ambienceVolume,
    effectsVolume: finite(raw.effectsVolume)
      ? Math.max(0, Math.min(1, raw.effectsVolume))
      : DEFAULT_SETTINGS.effectsVolume,
    quality: raw.quality === 'low' ? 'low' : 'high',
    reducedMotion:
      typeof raw.reducedMotion === 'boolean' ? raw.reducedMotion : DEFAULT_SETTINGS.reducedMotion,
    ...(raw.openingSeen === true ? { openingSeen: true } : {}),
  };
}
