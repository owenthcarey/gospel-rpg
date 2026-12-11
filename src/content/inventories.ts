import { isLakeRegion } from '../game/lake/types';
import { lakePlaces } from './lake/places';
import { galileePlaces } from './galilee/places';
import { GROUND_COVER, VILLAGE_ASSETS, type AssetId } from './assets';
import { campaignLayout } from './campaign/layouts';
import { neighborhoodPlaces } from './campaign/places';
import { heldAssets, lifeRegionAssets } from './life/presentation';
import type { ExplorationRegion } from '../game/campaign/types';
import { isRoadRegion } from '../game/road/types';
import { roadPlaces } from './road/places';
import { villageAssets } from './harbor/scenery';
import { wildlifeAssets } from './wildlife';

/**
 * RFC-011: outdoor spaces also scatter the shared ground-cover kit. Every region loads the
 * animals it shows: on the open lake the gulls, and indoors only the bakehouse cat.
 */
export function explorationAssets(region: ExplorationRegion): AssetId[] {
  const base = regionAssets(region);
  const inside = region === 'gathering-house' || region === 'bakehouse';
  const cover = inside || region === 'galilee-water' ? [] : GROUND_COVER;
  return [...new Set([...base, ...cover, ...wildlifeAssets(region)])];
}
/** Interiors only load their own architecture, actors and activity props. */
function regionAssets(region: ExplorationRegion): AssetId[] {
  const shared = [
    ...villageAssets(region),
    'traveler' as const,
    'passage_marker' as const,
    ...Object.values(heldAssets),
    ...lifeRegionAssets[region],
  ];
  if (region === 'capernaum') return [...new Set([...VILLAGE_ASSETS, ...shared])];
  const layout = campaignLayout(region)!;
  if (isLakeRegion(region))
    return [
      ...new Set([
        ...shared,
        ...layout.decor.map((p) => p.asset),
        ...(layout.fields ?? []).map((field) => field.crop),
        ...lakePlaces[region].flatMap((p) => (p.asset ? [p.asset as AssetId] : [])),
        'boat' as const,
        'oar' as const,
        'villager' as const,
      ]),
    ];
  if (isRoadRegion(region))
    return [
      ...new Set([
        ...shared,
        ...(region === 'galilean-road'
          ? ([
              'channel_straight',
              'channel_bend',
              'water_basin',
              'supply_rack',
              'spring_marker',
              'rock',
              'villager',
            ] as AssetId[])
          : region === 'roadside-farm'
            ? (['leah', 'supply_rack', 'bench', 'villager'] as AssetId[])
            : []),
        ...(galileePlaces[region as keyof typeof galileePlaces] ?? []).flatMap((p) =>
          'asset' in p ? [p.asset as AssetId] : [],
        ),
        ...layout.decor.map((p) => p.asset),
        ...(layout.fields ?? []).map((field) => field.crop),
        // A threshing floor's kerb is the kit's rock, set small.
        ...(layout.floors?.length ? (['rock'] as AssetId[]) : []),
        ...roadPlaces[region].flatMap((p) => (p.asset ? [p.asset as AssetId] : [])),
        'amos' as const,
      ]),
    ];
  const activity: AssetId[] =
    region === 'capernaum-lanes' ? ['villager', 'handcart', 'cart_handle'] : [];
  return [
    ...new Set([
      ...shared,
      ...layout.decor.map((p) => p.asset),
      ...(layout.fields ?? []).map((field) => field.crop),
      ...neighborhoodPlaces[region].flatMap((p) => (p.asset ? [p.asset as AssetId] : [])),
      ...activity,
    ]),
  ];
}
