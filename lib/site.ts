import { getDb } from './mongodb';
import { databaseUnavailableResponse } from './database-response';

export const supportedSites = ['atlanticdunes', 'adrobiofarm'] as const;
export type SiteName = (typeof supportedSites)[number];

export function isSupportedSite(site: string): site is SiteName {
  return supportedSites.includes(site as SiteName);
}

export function parseSiteAccess(value: unknown): SiteName[] | null {
  if (!Array.isArray(value)) {
    return null;
  }

  const sites: SiteName[] = [];
  for (const site of value) {
    if (typeof site !== 'string' || !isSupportedSite(site)) {
      return null;
    }
    if (!sites.includes(site)) {
      sites.push(site);
    }
  }

  return sites;
}

export function getSiteAccess(value: unknown): SiteName[] {
  return parseSiteAccess(value) ?? [];
}

export function siteDatabaseUnavailableResponse(site: SiteName) {
  return databaseUnavailableResponse(site);
}

export async function getSiteDb(site: string) {
  if (!isSupportedSite(site)) {
    throw new Error(`Unsupported site: ${site}`);
  }

  return getDb(site);
}
