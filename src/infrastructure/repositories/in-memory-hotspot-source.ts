import { clusterByDistance, type HotspotCase, type HotspotCluster } from '@/domain/hotspot';
import type { HotspotSource } from './contracts';

/** HotspotSource di memori untuk uji dan demo tanpa database; pengelompokan memakai clusterByDistance. */
export class InMemoryHotspotSource implements HotspotSource {
  constructor(private readonly cases: readonly HotspotCase[]) {}

  async listHotspotClusters(sinceIso: string): Promise<HotspotCluster[]> {
    const sinceMs = Date.parse(sinceIso);
    return clusterByDistance(this.cases.filter((c) => Date.parse(c.createdAt) >= sinceMs));
  }
}
