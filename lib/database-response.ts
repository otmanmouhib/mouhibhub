import { NextResponse } from 'next/server';
import { getDatabaseEnvName, isDatabaseConfigured } from './mongodb';

export function databaseUnavailableResponse(dbName: string) {
  if (isDatabaseConfigured(dbName)) {
    return null;
  }

  const configurationVariable = getDatabaseEnvName(dbName);
  return NextResponse.json(
    {
      message: `This database is unavailable until ${configurationVariable} is configured on the server.`,
      configurationVariable,
    },
    { status: 503 },
  );
}
