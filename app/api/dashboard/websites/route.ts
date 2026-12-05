import { NextRequest, NextResponse } from 'next/server';
import { userCanAccessSite, verifyUserRequest } from '../../../../lib/auth';
import {
  getCollectionCount,
  getAvailableCollections,
  getDatabaseEnvName,
  isDatabaseConfigured,
} from '../../../../lib/mongodb';

const websites = [
  {
    db: 'atlanticdunes',
    label: 'Atlantic Dunes',
    url: 'atlanticdunes.com',
    status: 'Live',
  },
  {
    db: 'adrobiofarm',
    label: 'Adro Bio Farm',
    url: 'adrobiofarm.com',
    status: 'Live',
  },
];

export async function GET(request: NextRequest) {
  const session = await verifyUserRequest(request);

  if (!session) {
    return new NextResponse(JSON.stringify({ message: 'Unauthorized' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const allowedWebsites = websites.filter((site) => userCanAccessSite(session.user, site.db));
  const websiteData = await Promise.all(
    allowedWebsites.map(async (site) => {
      if (!isDatabaseConfigured(site.db)) {
        return {
          ...site,
          status: 'Not configured',
          configured: false,
          configurationVariable: getDatabaseEnvName(site.db),
          contacts: null,
          reports: null,
          availableCollections: [],
          lastSeen: null,
        };
      }

      const availableCollections = await getAvailableCollections(site.db, [
        'contacts',
        'reports',
        'users',
        'poles',
        'domains',
        'products',
        'services',
        'boutique',
        'boutiqueProducts',
        'boutiqueCategories',
        'news',
        'newsCategories',
      ]);
      const contactCount = availableCollections.includes('contacts')
        ? await getCollectionCount(site.db, 'contacts')
        : 0;
      const reportCount = availableCollections.includes('reports')
        ? await getCollectionCount(site.db, 'reports')
        : 0;

      return {
        ...site,
        status: 'Connected',
        configured: true,
        contacts: contactCount,
        reports: reportCount,
        availableCollections,
        lastSeen: 'today',
      };
    }),
  );

  return NextResponse.json({
    websites: websiteData,
  });
}
