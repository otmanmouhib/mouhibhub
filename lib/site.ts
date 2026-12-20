import { getDb } from './mongodb';
import { databaseUnavailableResponse } from './database-response';

export const supportedSites = ['atlanticdunes', 'adrobiofarm', 'mastertemp'] as const;
export type SiteName = (typeof supportedSites)[number];

const legacySiteAliases: Record<string, SiteName> = {
  mastertrmp: 'mastertemp',
};

export function isSupportedSite(site: string): site is SiteName {
  return supportedSites.includes(site as SiteName);
}

function normalizeSiteName(site: string): SiteName | undefined {
  return isSupportedSite(site) ? site : legacySiteAliases[site];
}

export function parseSiteAccess(value: unknown): SiteName[] | null {
  if (!Array.isArray(value)) {
    return null;
  }

  const sites: SiteName[] = [];
  for (const site of value) {
    if (typeof site !== 'string') {
      return null;
    }
    const normalizedSite = normalizeSiteName(site);
    if (!normalizedSite) {
      return null;
    }
    if (!sites.includes(normalizedSite)) {
      sites.push(normalizedSite);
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
