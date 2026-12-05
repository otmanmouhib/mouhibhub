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

  const uri = env.MOUHIBHUB_MONGODB_URI || process.env.MOUHIBHUB_MONGODB_URI;
  if (!uri) {
    throw new Error('Missing required database connection string: MOUHIBHUB_MONGODB_URI');
  }

  const client = new MongoClient(uri);
  try {
    await client.connect();
    const db = client.db('mouhibhub');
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
  } finally {
    await client.close();
  }

  console.log('\nSeeding complete.');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
