import { getDb } from './mongodb';
import { hashToken, verifyHashedToken } from './email';
import crypto from 'crypto';

export type TokenType = 'email-verification' | 'password-reset' | 'registration';

export type TokenRecord = {
  _id?: string;
  hash: string;
  type: TokenType;
  userId: string | null;
  email: string;
  expiresAt: Date;
  createdAt: Date;
};

async function getTokensCollection() {
  const db = await getDb('mouhibhub');
  const tokens = db.collection<TokenRecord>('verificationTokens');

  // Create TTL index to auto-delete expired tokens
  try {
    await tokens.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
  } catch (error) {
    // Index may already exist
  }

  return tokens;
}

export async function storeToken(
  hash: string,
  type: TokenType,
  userId: string | null,
  email: string,
  expiresAt: Date,
) {
  const tokens = await getTokensCollection();
  const result = await tokens.insertOne({
    hash,
    type,
    userId,
    email,
    expiresAt,
    createdAt: new Date(),
  });

  return result.insertedId;
}

export async function verifyToken(
  hash: string,
  type: TokenType,
  userId: string | null,
  email: string,
  consume: boolean = true,
) {
  const tokens = await getTokensCollection();

  // Build query without hash to retrieve candidates
  // Using constant-time comparison protects against timing attacks
  const query: Record<string, unknown> = {
    type,
    email,
    expiresAt: { $gt: new Date() },
  };

  // Only add userId filter if it's provided (some tokens have userId: null)
  if (userId !== null) {
    query.userId = userId;
  } else {
    query.userId = null;
  }

  const potentialRecords = await tokens.find(query).toArray();

  if (potentialRecords.length === 0) {
    // Perform a constant-time operation to maintain consistent timing
    // This prevents timing attacks where an attacker learns about record existence
    await verifyHashedToken(hash, 'invalid-placeholder-hash-to-waste-time');
    return false;
  }

  // Use constant-time comparison to verify hash against stored hashes
  let validRecord = null;
  for (const record of potentialRecords) {
    const isValid = await verifyHashedToken(hash, record.hash);
    if (isValid) {
      validRecord = record;
      break;
    }
  }

  if (!validRecord) {
    return false;
  }

  // Delete after verification (unless consume=false)
  if (consume) {
    await tokens.deleteOne({ _id: validRecord._id });
  }

  return true;
}

export async function revokeUserTokens(userId: string, type?: TokenType) {
  const tokens = await getTokensCollection();
  const query: Record<string, unknown> = { userId };
  if (type) {
    query.type = type;
  }

  await tokens.deleteMany(query);
}
