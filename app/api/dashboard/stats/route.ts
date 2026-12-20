import { NextRequest, NextResponse } from 'next/server';
import { userCanAccessSite, verifyUserRequest } from '../../../../lib/auth';
import { getDatabaseEnvName, getDb, isDatabaseConfigured } from '../../../../lib/mongodb';

export async function GET(request: NextRequest) {
  const session = await verifyUserRequest(request);

  if (!session) {
    return new NextResponse(JSON.stringify({ message: 'Unauthorized' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const sources = ['atlanticdunes', 'adrobiofarm', 'mastertemp'];
  const allowedSources = sources.filter((dbName) => userCanAccessSite(session.user, dbName));
  const configuredSources = allowedSources.filter(isDatabaseConfigured);
  const unconfiguredSources = allowedSources.filter((dbName) => !isDatabaseConfigured(dbName));

  const counts = await Promise.all(
    configuredSources.map(async (dbName) => {
      const db = await getDb(dbName);
      return db.collection('contacts').countDocuments();
    }),
  );

  const totalContacts = counts.reduce((sum, count) => sum + count, 0);
  const stats: Record<string, unknown> = {
    role: session.user.role,
    websitesMonitored: configuredSources.length,
    databases: configuredSources.length,
    contacts: totalContacts,
    health: unconfiguredSources.length > 0 ? 'Degraded' : 'Healthy',
    unconfiguredDatabases: unconfiguredSources.map((dbName) => ({
      db: dbName,
      envName: getDatabaseEnvName(dbName),
    })),
  };

  if (session.user.role === 'admin') {
    const mouhibhubDb = await getDb('mouhibhub');
    stats.users = await mouhibhubDb.collection('users').countDocuments();
  }

  return NextResponse.json(stats);
}
