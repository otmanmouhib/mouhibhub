import { NextRequest, NextResponse } from 'next/server';
import { ObjectId } from 'mongodb';
import { verifyDatabaseRequest } from '../../../../../lib/auth';
import { getSiteDb, isSupportedSite, siteDatabaseUnavailableResponse } from '../../../../../lib/site';
import { isAtlanticDunesCollection, isManagedCollectionName, resolveDocumentId } from '../../../../../lib/db';

function notFound(message = 'Not found') {
  return new NextResponse(JSON.stringify({ message }), {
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

function buildDocumentQuery(id: string) {
  const query = { _id: id as any };
  if (ObjectId.isValid(id)) {
    return { $or: [query, { _id: new ObjectId(id) }] };
  }
  return query;
}

export async function GET(request: NextRequest, context: { params: Promise<{ site: string; collection: string; id: string }> }) {
  const { site, collection, id } = await context.params;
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
    return notFound('Collection not found');
  }
  const document = await db.collection(collection).findOne(buildDocumentQuery(id));

  if (!document) {
    return notFound('Document not found');
  }

  return NextResponse.json({ collection, document: { ...document, _id: String(document._id) } });
}

export async function PUT(request: NextRequest, context: { params: Promise<{ site: string; collection: string; id: string }> }) {
  const { site, collection, id } = await context.params;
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

  const db = await getSiteDb(site);
  const query = buildDocumentQuery(id);
  const existing = await db.collection(collection).findOne(query);
  if (!existing) {
    return notFound('Document not found');
  }

  if (!isLegacyCollection) {
    const updatedDocument = { ...body, _id: existing._id };
    const result = await db.collection(collection).replaceOne(query, updatedDocument, { upsert: false });
    if (result.matchedCount === 0) {
      return notFound('Document not found');
    }
    return NextResponse.json({ ok: true, document: { ...updatedDocument, _id: String(existing._id) } });
  }

  const payload = {
    ...body,
    _id: existing._id,
    createdAt: existing.createdAt ?? body.createdAt ?? new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  } as Record<string, any>;
  if (collection === 'poles') {
    delete payload.icon;
    delete payload.color;
  }
  const result = await db.collection(collection).replaceOne(query, payload, { upsert: false });
  if (result.matchedCount === 0) {
    return notFound('Document not found');
  }

  return NextResponse.json({ ok: true, document: payload });
}

export async function DELETE(request: NextRequest, context: { params: Promise<{ site: string; collection: string; id: string }> }) {
  const { site, collection, id } = await context.params;
  const isLegacyCollection = isAtlanticDunesCollection(collection);
  if (!isSupportedSite(site) || (!isLegacyCollection && !isManagedCollectionName(collection))) {
    return notFound();
  }

  const access = await verifyDatabaseRequest(request, site);
  if (!access.ok) return access.response;

  const unavailableResponse = siteDatabaseUnavailableResponse(site);
  if (unavailableResponse) return unavailableResponse;

  const db = await getSiteDb(site);
  const query = { _id: id as any };
  if (!isLegacyCollection) {
    if (!(await db.listCollections({ name: collection }, { nameOnly: true }).hasNext())) {
      return notFound('Collection not found');
    }
    const result = await db.collection(collection).deleteOne(buildDocumentQuery(id));
    if (result.deletedCount === 0) {
      return notFound('Document not found');
    }
    return NextResponse.json({ ok: true });
  }

  if (ObjectId.isValid(id)) {
    const objectId = new ObjectId(id);
    const result = await db.collection(collection).deleteOne({ $or: [query, { _id: objectId }] });
    if (result.deletedCount === 0) {
      return notFound('Document not found');
    }
    return NextResponse.json({ ok: true });
  }

  const result = await db.collection(collection).deleteOne(query);
  if (result.deletedCount === 0) {
    return notFound('Document not found');
  }

  return NextResponse.json({ ok: true });
}
