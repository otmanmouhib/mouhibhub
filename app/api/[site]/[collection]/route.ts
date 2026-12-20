import { NextRequest, NextResponse } from 'next/server';
import { verifyDatabaseRequest } from '../../../../lib/auth';
import { getSiteDb, isSupportedSite, siteDatabaseUnavailableResponse } from '../../../../lib/site';
import { getCollectionLabel, isAtlanticDunesCollection, isManagedCollectionName, collectionMetadata, resolveDocumentId } from '../../../../lib/db';

function notFound() {
  return new NextResponse(JSON.stringify({ message: 'Collection not found' }), {
    status: 404,
    headers: { 'Content-Type': 'application/json' },
  });
}

function badRequest(message: string) {
  return new NextResponse(JSON.stringify({ message }), {
    status: 400,
    headers: { 'Content-Type': 'application/json' },
  });
}

async function resolveCollectionName(db: any, collection: string) {
  if (collection !== 'boutique') return collection;
  const boutiqueExists = await db.listCollections({ name: 'boutique' }, { nameOnly: true }).hasNext();
  if (boutiqueExists) return 'boutique';
  const boutiqueProductsExists = await db.listCollections({ name: 'boutiqueProducts' }, { nameOnly: true }).hasNext();
  return boutiqueProductsExists ? 'boutiqueProducts' : 'boutique';
}

export async function GET(request: NextRequest, context: { params: Promise<{ site: string; collection: string }> }) {
  const { site, collection } = await context.params;
  const isLegacyCollection = isAtlanticDunesCollection(collection);
  if (!isSupportedSite(site) || (!isLegacyCollection && !isManagedCollectionName(collection))) {
    return notFound();
  }

  const access = await verifyDatabaseRequest(request, site);
  if (!access.ok) return access.response;

  const unavailableResponse = siteDatabaseUnavailableResponse(site);
  if (unavailableResponse) return unavailableResponse;

  const db = await getSiteDb(site);
  if (!isLegacyCollection && !(await db.listCollections({ name: collection }, { nameOnly: true }).hasNext())) {
    return notFound();
  }
  if (!isLegacyCollection) {
    const items = await db.collection(collection).find({}, { sort: { _id: 1 } }).limit(200).toArray();
    return NextResponse.json({
      collection,
      label: getCollectionLabel(collection),
      description: `Documents in the ${collection} collection.`,
      items: items.map((item) => ({ ...item, _id: String(item._id) })),
    });
  }
  const collectionName = await resolveCollectionName(db, collection);

  const pole = request.nextUrl.searchParams.get('pole');
  const domain = request.nextUrl.searchParams.get('domain');
  const category = request.nextUrl.searchParams.get('category');
  const subcategory = request.nextUrl.searchParams.get('subcategory');
  const queryFilter: Record<string, any> = {};
  const conditions: Record<string, any>[] = [];

  if (pole && ['products', 'services'].includes(collection)) {
    conditions.push({
      $or: [
        { poleId: pole },
        { pole: pole },
        { poleSlug: pole },
      ],
    });
  }

  if (domain && ['products', 'services'].includes(collection)) {
    conditions.push({
      $or: [
        { domainId: domain },
        { domain: domain },
        { domainSlug: domain },
      ],
    });
  }

  if (category && ['boutique', 'news'].includes(collection)) {
    if (collection === 'boutique') {
      conditions.push({ category });
    } else {
      conditions.push({ categoryId: category });
    }
  }

  if (subcategory && ['boutique', 'news'].includes(collection)) {
    conditions.push({ subcategory });
  }

  if (conditions.length > 0) {
    queryFilter.$and = conditions;
  }

  const items = await db
    .collection(collectionName)
    .find(queryFilter, { sort: { _id: 1 } })
    .limit(200)
    .toArray();

  return NextResponse.json({ collection, label: collectionMetadata[collection].label, description: collectionMetadata[collection].description, items: items.map((item) => ({ ...item, _id: String(item._id) })) });
}

export async function POST(request: NextRequest, context: { params: Promise<{ site: string; collection: string }> }) {
  const { site, collection } = await context.params;
  const isLegacyCollection = isAtlanticDunesCollection(collection);
  if (!isSupportedSite(site) || (!isLegacyCollection && !isManagedCollectionName(collection))) {
    return notFound();
  }

  const access = await verifyDatabaseRequest(request, site);
  if (!access.ok) return access.response;

  const unavailableResponse = siteDatabaseUnavailableResponse(site);
  if (unavailableResponse) return unavailableResponse;

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return badRequest('Request body must be a JSON object.');
  }

  if (!isLegacyCollection) {
    const db = await getSiteDb(site);
    if (!(await db.listCollections({ name: collection }, { nameOnly: true }).hasNext())) {
      return notFound();
    }
    const document = { ...body } as Record<string, unknown>;
    if (document._id !== undefined && (typeof document._id !== 'string' || !document._id.trim())) {
      return badRequest('The document identifier must be a non-empty string.');
    }
    try {
      const result = await db.collection(collection).insertOne(document);
      return NextResponse.json({ ok: true, document: { ...document, _id: String(document._id ?? result.insertedId) } }, { status: 201 });
    } catch (error) {
      return new NextResponse(JSON.stringify({ message: (error as Error).message || 'Unable to create document' }), {
        status: 409,
        headers: { 'Content-Type': 'application/json' },
      });
    }
  }

  const id = resolveDocumentId(collection, body);
  const now = new Date().toISOString();
  const payload = { ...body, createdAt: now, updatedAt: now } as Record<string, any>;
  if (id) {
    payload._id = id;
  }
  if (collection === 'poles') {
    delete payload.icon;
    delete payload.color;
  }

  try {
    const db = await getSiteDb(site);
    const collectionName = await resolveCollectionName(db, collection);
    const existing = await db.collection(collectionName).findOne({ _id: id as any });
    if (existing) {
      throw new Error('A document with that identifier already exists.');
    }
    await db.collection(collectionName).insertOne(payload);
    return new NextResponse(JSON.stringify({ ok: true, document: payload }), {
      status: 201,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (error) {
    return new NextResponse(JSON.stringify({ message: (error as Error).message || 'Unable to create document' }), {
      status: 409,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}

export async function DELETE(request: NextRequest, context: { params: Promise<{ site: string; collection: string }> }) {
  const { site, collection } = await context.params;
  if (!isSupportedSite(site) || (!isAtlanticDunesCollection(collection) && !isManagedCollectionName(collection))) {
    return notFound();
  }

  const access = await verifyDatabaseRequest(request, site);
  if (!access.ok) return access.response;

  const unavailableResponse = siteDatabaseUnavailableResponse(site);
  if (unavailableResponse) return unavailableResponse;

  if (!isAtlanticDunesCollection(collection)) {
    return NextResponse.json({ message: 'Bulk deletion is not supported for this collection.' }, { status: 405 });
  }

  const db = await getSiteDb(site);
  const collectionName = await resolveCollectionName(db, collection);
  const result = await db.collection(collectionName).deleteMany({});

  return NextResponse.json({ ok: true, deletedCount: result.deletedCount });
}
