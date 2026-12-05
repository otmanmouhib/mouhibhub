import { getDb } from './mongodb';
import { hashToken } from './email';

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

  const record = await tokens.findOne({
    hash,
    type,
    userId,
    email,
    expiresAt: { $gt: new Date() },
  });

  if (!record) {
    return false;
  }

  // Delete after verification (unless consume=false)
  if (consume) {
    await tokens.deleteOne({ _id: record._id });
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
