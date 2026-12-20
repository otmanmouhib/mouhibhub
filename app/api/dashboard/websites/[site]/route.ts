import { NextRequest, NextResponse } from 'next/server';
import { verifyDatabaseRequest } from '../../../../../lib/auth';
import {
  getCollectionCount,
  getCollectionNames,
} from '../../../../../lib/mongodb';
import { getSiteDb } from '../../../../../lib/site';
import { databaseUnavailableResponse } from '../../../../../lib/database-response';
import { getCollectionLabel, isManagedCollectionName } from '../../../../../lib/db';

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
  {
    db: 'mastertemp',
    label: 'Master Template',
    url: 'Template database',
    status: 'Live',
  },
];

export async function GET(request: NextRequest, { params }: { params: Promise<{ site: string }> }) {
  const resolvedParams = await params;
  const site = websites.find((entry) => entry.db === resolvedParams.site);

  if (!site) {
    return new NextResponse(JSON.stringify({ message: 'Website not found' }), {
      status: 404,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const access = await verifyDatabaseRequest(request, site.db);
  if (!access.ok) return access.response;

  const unavailableResponse = databaseUnavailableResponse(site.db);
  if (unavailableResponse) return unavailableResponse;

  const availableCollections = await getCollectionNames(site.db);
  const collections = await Promise.all(availableCollections.map(async (name) => ({
    name,
    label: getCollectionLabel(name),
    count: await getCollectionCount(site.db, name),
    managed: isManagedCollectionName(name),
  })));

  const boutiqueCollectionName = availableCollections.includes('boutique')
    ? 'boutique'
    : availableCollections.includes('boutiqueProducts')
      ? 'boutiqueProducts'
      : undefined;

  const contactCount = availableCollections.includes('contacts')
    ? await getCollectionCount(site.db, 'contacts')
    : 0;
  const reportCount = availableCollections.includes('reports')
    ? await getCollectionCount(site.db, 'reports')
    : 0;
  const servicesCount = availableCollections.includes('services')
    ? await getCollectionCount(site.db, 'services')
    : 0;
  const productsCount = availableCollections.includes('products')
    ? await getCollectionCount(site.db, 'products')
    : 0;
  const boutiqueCount = boutiqueCollectionName
    ? await getCollectionCount(site.db, boutiqueCollectionName)
    : 0;

  const siteDb = site.db;
  const normalizedAvailableCollections = boutiqueCollectionName === 'boutiqueProducts'
    ? [...availableCollections.filter((name) => name !== 'boutiqueProducts'), 'boutique']
    : availableCollections;

  async function countNestedDomains() {
    const db = await getSiteDb(siteDb);
    const docs = await db.collection('poles').find({}, { projection: { domains: 1, productDomains: 1, serviceDomains: 1 } }).toArray();
    return docs.reduce((sum, doc) => {
      const domainsCount = Array.isArray(doc.domains) ? doc.domains.length : 0;
      const productDomainsCount = Array.isArray(doc.productDomains) ? doc.productDomains.length : 0;
      const serviceDomainsCount = Array.isArray(doc.serviceDomains) ? doc.serviceDomains.length : 0;
      return sum + domainsCount + productDomainsCount + serviceDomainsCount;
    }, 0);
  }

  const polesCount = availableCollections.includes('poles')
    ? await getCollectionCount(site.db, 'poles')
    : 0;
  const domainsCount = availableCollections.includes('domains')
    ? await getCollectionCount(site.db, 'domains')
    : await countNestedDomains();
  const newsCount = availableCollections.includes('news')
    ? await getCollectionCount(site.db, 'news')
    : 0;
  const newsCategoriesCount = availableCollections.includes('newsCategories')
    ? await getCollectionCount(site.db, 'newsCategories')
    : 0;
  const imagesCount = availableCollections.includes('images')
    ? await getCollectionCount(site.db, 'images')
    : 0;

  return NextResponse.json({
    site: {
      ...site,
      contacts: contactCount,
      reports: reportCount,
      services: servicesCount,
      products: productsCount,
      boutique: boutiqueCount,
      poles: polesCount,
      domains: domainsCount,
      news: newsCount,
      newsCategories: newsCategoriesCount,
      images: imagesCount,
      availableCollections: normalizedAvailableCollections,
      collections,
      lastSeen: 'today',
    },
  });
}
