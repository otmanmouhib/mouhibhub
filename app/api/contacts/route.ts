import { NextRequest, NextResponse } from 'next/server';
import { userCanAccessSite, verifyDatabaseRequest, verifyUserRequest } from '../../../lib/auth';
import {
  getContactsFromDb,
  getDatabaseEnvName,
  getDb,
  isDatabaseConfigured,
  isSupportedDatabase,
} from '../../../lib/mongodb';
import { databaseUnavailableResponse } from '../../../lib/database-response';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const sources = [
  { db: 'atlanticdunes' },
  { db: 'adrobiofarm' },
  { db: 'mastertemp' },
  { db: 'mouhibhub' },
];

function unauthorizedResponse() {
  return new NextResponse(JSON.stringify({ message: 'Unauthorized' }), {
    status: 401,
    headers: { 'Content-Type': 'application/json' },
  });
}

function badRequestResponse(message: string) {
  return new NextResponse(JSON.stringify({ message }), {
    status: 400,
    headers: { 'Content-Type': 'application/json' },
  });
}

function conflictResponse(message: string) {
  return new NextResponse(JSON.stringify({ message }), {
    status: 409,
    headers: { 'Content-Type': 'application/json' },
  });
}

export async function GET(request: NextRequest) {
  const session = await verifyUserRequest(request);
  if (!session) {
    return unauthorizedResponse();
  }

  const selectedDb = request.nextUrl.searchParams.get('db');
  if (selectedDb && !isSupportedDatabase(selectedDb)) {
    return badRequestResponse('Invalid database selected for contacts.');
  }

  if (selectedDb && !userCanAccessSite(session.user, selectedDb)) {
    return new NextResponse(JSON.stringify({ message: 'You do not have access to this database.' }), {
      status: 403,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const sourceList = selectedDb
    ? sources.filter((source) => source.db === selectedDb)
    : sources.filter((source) => userCanAccessSite(session.user, source.db));
  const unavailableSources = sourceList.filter((source) => !isDatabaseConfigured(source.db));

  if (selectedDb && unavailableSources.length > 0) {
    const unavailableResponse = databaseUnavailableResponse(selectedDb);
    if (unavailableResponse) return unavailableResponse;
  }

  const results = await Promise.all(
    sourceList
      .filter((source) => isDatabaseConfigured(source.db))
      .map(async (source) => ({
        db: source.db,
        contacts: await getContactsFromDb(source.db),
      })),
  );

  return NextResponse.json({
    sources: results,
    unavailableSources: unavailableSources.map(({ db }) => ({
      db,
      envName: getDatabaseEnvName(db),
    })),
  });
}

export async function POST(request: NextRequest) {
  const dbName = request.nextUrl.searchParams.get('db') ?? 'mouhibhub';
  if (!isSupportedDatabase(dbName)) {
    return badRequestResponse('Invalid database selected for contacts.');
  }

  const access = await verifyDatabaseRequest(request, dbName);
  if (!access.ok) return access.response;

  const unavailableResponse = databaseUnavailableResponse(dbName);
  if (unavailableResponse) return unavailableResponse;

  const body = await request.json().catch(() => null);
  const name = String(body?.name ?? '').trim();
  const email = String(body?.email ?? '').trim().toLowerCase();
  const message = String(body?.message ?? '').trim();
  const phone = String(body?.phone ?? '').trim();
  const status = String(body?.status ?? '').trim() || 'New';

  if (!name) {
    return badRequestResponse('Name is required.');
  }

  if (!EMAIL_REGEX.test(email)) {
    return badRequestResponse('Please provide a valid email address.');
  }

  if (!message) {
    return badRequestResponse('Message is required.');
  }

  const db = await getDb(dbName);
  const now = new Date().toISOString();

  const duplicate = await db.collection('contacts').findOne({
    email,
    message,
  });
  if (duplicate) {
    return conflictResponse('A similar contact submission already exists.');
  }

  const result = await db.collection('contacts').insertOne({
    name,
    email,
    message,
    phone,
    status,
    createdAt: now,
    updatedAt: now,
    createdBy: String(access.user.email ?? ''),
  });

  const created = await db.collection('contacts').findOne({ _id: result.insertedId });

  return new NextResponse(JSON.stringify({
    ok: true,
    contact: created
      ? {
          ...created,
          _id: String(created._id),
        }
      : null,
  }), {
    status: 201,
    headers: { 'Content-Type': 'application/json' },
  });
}
