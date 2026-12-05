import { getDb } from './mongodb';

export type RateLimitKey = string;

interface RateLimitRecord {
  _id: string;
  key: string;
  count: number;
  expiresAt: Date;
  createdAt: Date;
}

async function getRateLimitCollection() {
  const db = await getDb('mouhibhub');
  const collection = db.collection<RateLimitRecord>('rateLimits');

  // Create TTL index to auto-delete expired records
  try {
    await collection.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
  } catch (error) {
    // Index may already exist
  }

  return collection;
}

export async function checkRateLimit(
  key: RateLimitKey,
  maxAttempts: number,
  windowSeconds: number,
): Promise<{ allowed: boolean; remaining: number; resetIn: number }> {
  const collection = await getRateLimitCollection();
  const now = new Date();
  const expiresAt = new Date(now.getTime() + windowSeconds * 1000);

  const record = await collection.findOne({ key });

  if (!record) {
    // First attempt
    await collection.insertOne({
      _id: `${key}-${Date.now()}`,
      key,
      count: 1,
      expiresAt,
      createdAt: now,
    });

    return {
      allowed: true,
      remaining: maxAttempts - 1,
      resetIn: windowSeconds,
    };
  }

  // Check if record has expired
  if (record.expiresAt < now) {
    // Expired, reset
    await collection.deleteOne({ _id: record._id });
    await collection.insertOne({
      _id: `${key}-${Date.now()}`,
      key,
      count: 1,
      expiresAt,
      createdAt: now,
    });

    return {
      allowed: true,
      remaining: maxAttempts - 1,
      resetIn: windowSeconds,
    };
  }

  // Within window
  const isAllowed = record.count < maxAttempts;

  if (isAllowed) {
    // Increment count
    await collection.updateOne({ _id: record._id }, { $inc: { count: 1 } });
  }

  const remaining = Math.max(0, maxAttempts - record.count - (isAllowed ? 1 : 0));
  const resetIn = Math.ceil((record.expiresAt.getTime() - now.getTime()) / 1000);

  return {
    allowed: isAllowed,
    remaining,
    resetIn,
  };
}

export async function clearRateLimit(key: RateLimitKey) {
  const collection = await getRateLimitCollection();
  await collection.deleteMany({ key });
}
