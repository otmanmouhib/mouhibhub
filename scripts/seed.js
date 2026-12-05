const fs = require('fs');
const bcrypt = require('bcryptjs');
const { MongoClient } = require('mongodb');

function loadEnv() {
  const envPath = '.env.local';
  if (!fs.existsSync(envPath)) {
    return process.env;
  }

  const content = fs.readFileSync(envPath, 'utf8');
  const env = {};
  content.split(/\r?\n/).forEach((line) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) return;
    const [key, ...rest] = trimmed.split('=');
    env[key] = rest.join('=');
  });
  return env;
}

async function main() {
  const env = loadEnv();
  const targets = [
    { dbName: 'mouhibhub', envName: 'MOUHIBHUB_MONGODB_URI' },
    { dbName: 'atlanticdunes', envName: 'ATLANTICDUNES_MONGODB_URI' },
    { dbName: 'adrobiofarm', envName: 'ADROBIOFARM_MONGODB_URI' },
  ];
  const sample = [
    {
      name: 'Test User',
      email: 'test@example.com',
      message: 'This is a sample contact submission created for development.',
      createdAt: new Date().toISOString(),
    },
    {
      name: 'Jane Doe',
      email: 'jane.doe@example.com',
      message: 'Please contact me with more information about your services.',
      createdAt: new Date().toISOString(),
    },
  ];
  const adminEmail = process.env.INITIAL_ADMIN_EMAIL?.trim().toLowerCase();
  const adminPassword = process.env.INITIAL_ADMIN_PASSWORD;

  if (!adminEmail || !adminPassword) {
    throw new Error('INITIAL_ADMIN_EMAIL and INITIAL_ADMIN_PASSWORD are required to seed the initial admin user.');
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(adminEmail)) {
    throw new Error('INITIAL_ADMIN_EMAIL must be a valid email address.');
  }
  if (adminPassword.length < 8) {
    throw new Error('INITIAL_ADMIN_PASSWORD must be at least 8 characters long.');
  }

  const missingUris = targets
    .filter(({ envName }) => !(env[envName] || process.env[envName]))
    .map(({ envName }) => envName);
  if (missingUris.length > 0) {
    throw new Error(`Missing required database connection strings: ${missingUris.join(', ')}`);
  }

  for (const { dbName, envName } of targets) {
    const uri = env[envName] || process.env[envName];
    const client = new MongoClient(uri);
    try {
      await client.connect();
      const db = client.db(dbName);
      const result = await db.collection('contacts').insertMany(sample);
      console.log(`Inserted ${result.insertedCount} documents into ${dbName}.contacts`);

      if (dbName === 'mouhibhub') {
        const passwordHash = bcrypt.hashSync(adminPassword, 10);
        await db.collection('users').updateOne(
          { email: adminEmail },
          {
            $set: {
              email: adminEmail,
              passwordHash,
              role: 'admin',
              updatedAt: new Date().toISOString(),
            },
            $setOnInsert: {
              createdAt: new Date().toISOString(),
            },
            $inc: {
              sessionVersion: 1,
            },
          },
          { upsert: true },
        );
        console.log('Seeded the initial admin user into mouhibhub.users.');
      }
    } finally {
      await client.close();
    }
  }

  console.log('\nSeeding complete.');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
