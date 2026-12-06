import { MongoClient } from 'mongodb';

declare global {
  // eslint-disable-next-line no-var
  var mongoClientPromises: Map<string, Promise<MongoClient>> | undefined;
}

export const supportedDatabases = ['mouhibhub', 'atlanticdunes', 'adrobiofarm'] as const;
export type SupportedDatabase = (typeof supportedDatabases)[number];

const connectionEnvNames: Record<SupportedDatabase, string> = {
  mouhibhub: 'MOUHIBHUB_MONGODB_URI',
  atlanticdunes: 'ATLANTICDUNES_MONGODB_URI',
  adrobiofarm: 'ADROBIOFARM_MONGODB_URI',
};

const clientPromises =
  process.env.NODE_ENV === 'development'
    ? (global.mongoClientPromises ??= new Map<string, Promise<MongoClient>>())
    : new Map<string, Promise<MongoClient>>();

export function isSupportedDatabase(dbName: string): dbName is SupportedDatabase {
  return supportedDatabases.includes(dbName as SupportedDatabase);
}

export function getDatabaseEnvName(dbName: string) {
  if (!isSupportedDatabase(dbName)) {
    throw new Error(`Unsupported database: ${dbName}`);
  }

  return connectionEnvNames[dbName];
}

export function isDatabaseConfigured(dbName: string) {
  const envName = getDatabaseEnvName(dbName);
  return Boolean(process.env[envName]?.trim());
}

function getConnectionConfig(dbName: string) {
  const envName = getDatabaseEnvName(dbName);
  const uri = process.env[envName]?.trim();

  if (!uri) {
    throw new Error(`Please define the ${envName} environment variable.`);
  }

  return { envName, uri };
}

export async function getClient(dbName = 'mouhibhub') {
  const { envName, uri } = getConnectionConfig(dbName);
  let clientPromise = clientPromises.get(envName);

  if (!clientPromise) {
    const mongoOptions = {
      retryWrites: false,
      maxPoolSize: 5,
      minPoolSize: 1,
      maxIdleTimeMS: 30000,
      serverSelectionTimeoutMS: 20000,
      socketTimeoutMS: 60000,
      connectTimeoutMS: 20000,
      tls: false,
      tlsAllowInvalidCertificates: true,
      tlsInsecure: true,
      rejectUnauthorized: false,
      checkServerIdentity: () => undefined,
    };

    clientPromise = new MongoClient(uri, mongoOptions).connect();
    clientPromises.set(envName, clientPromise);
  }

  return clientPromise;
}

export async function getDb(dbName: string) {
  const client = await getClient(dbName);
  return client.db(dbName);
}

export async function getUserByEmail(email: string) {
  const db = await getDb('mouhibhub');
  return db.collection('users').findOne({ email });
}

export async function getContactsFromDb(dbName: string) {
  const db = await getDb(dbName);
  const contacts = await db.collection('contacts').find().sort({ _id: -1 }).limit(50).toArray();

  return contacts.map((record) => ({
    ...record,
    _id: String(record._id),
  }));
}

export async function getAvailableCollections(dbName: string, collections: string[]) {
  const db = await getDb(dbName);
  const available: string[] = [];

  await Promise.all(
    collections.map(async (collectionName) => {
      const exists = await db
        .listCollections({ name: collectionName }, { nameOnly: true })
        .hasNext();
      if (exists) {
        available.push(collectionName);
      }
    }),
  );

  return available;
}

export async function getCollectionCount(dbName: string, collectionName: string) {
  const db = await getDb(dbName);
  return db.collection(collectionName).countDocuments();
}

export async function getReportsFromDb(dbName: string) {
  const db = await getDb(dbName);
  const reports = await db.collection('reports').find().sort({ _id: -1 }).limit(10).toArray();

  if (reports.length > 0) {
    return reports.map((report) => ({
      ...report,
      _id: String(report._id),
    }));
  }

  return [];
}
