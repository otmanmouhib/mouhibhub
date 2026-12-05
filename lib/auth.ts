import bcrypt from 'bcryptjs';
import { randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { NextResponse, type NextRequest } from 'next/server';
import { getDb, getUserByEmail } from './mongodb';
import { isSupportedSite } from './site';

const SECRET = process.env.AUTH_SECRET ?? (process.env.NODE_ENV !== 'production' ? 'dev-secret-mouhibhub' : undefined);

if (!SECRET) {
  throw new Error('Missing AUTH_SECRET environment variable.');
}

export type AuthTokenPayload = {
  email: string;
  userId?: string;
  sessionId?: string;
  sessionVersion?: number;
  iat?: number;
  exp?: number;
};

export type UserCredentialsValidationResult =
  | { ok: true; userId: string; sessionVersion: number }
  | { ok: false; reason: 'missing' | 'invalid' | 'pending' | 'forbidden' };

type AuthSessionRecord = {
  _id: string;
  userId: string;
  sessionVersion: number;
  expiresAt: Date;
};

let authSessionIndexPromise: Promise<string> | undefined;

async function getAuthSessionCollection() {
  const sessions = (await getDb('mouhibhub')).collection<AuthSessionRecord>('authSessions');

  if (!authSessionIndexPromise) {
    authSessionIndexPromise = sessions
      .createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 })
      .catch((error) => {
        authSessionIndexPromise = undefined;
        throw error;
      });
  }

  await authSessionIndexPromise;
  return sessions;
}

function createAuthToken(payload: { email: string; userId: string; sessionId: string; sessionVersion: number }) {
  return jwt.sign(payload, SECRET as string, { expiresIn: '1h' });
}

export async function createAuthSession(payload: { email: string; userId: string; sessionVersion: number }) {
  const sessionId = randomUUID();
  const expiresAt = new Date(Date.now() + 61 * 60 * 1000);
  const sessions = await getAuthSessionCollection();

  await sessions.insertOne({
    _id: sessionId,
    userId: payload.userId,
    sessionVersion: payload.sessionVersion,
    expiresAt,
  });

  return createAuthToken({ ...payload, sessionId });
}

export function verifyAuthToken(token: string) {
  try {
    const payload = jwt.verify(token, SECRET as string);
    if (typeof payload === 'object' && typeof payload.email === 'string') {
      return payload as AuthTokenPayload;
    }
    return null;
  } catch {
    return null;
  }
}

async function verifyUserToken(token: string) {
  const payload = verifyAuthToken(token);
  if (
    !payload
    || !payload.userId
    || !payload.sessionId
    || typeof payload.sessionVersion !== 'number'
  ) {
    return null;
  }

  const user = await getUserByEmail(payload.email);
  if (!user || !['admin', 'active'].includes(user.role)) {
    return null;
  }

  const userVersion = typeof user.sessionVersion === 'number' ? user.sessionVersion : 0;
  if (
    payload.sessionVersion !== userVersion
    || payload.userId !== String(user._id)
  ) {
    return null;
  }

  const sessions = await getAuthSessionCollection();
  const activeSession = await sessions.findOne({
    _id: payload.sessionId,
    userId: String(user._id),
    sessionVersion: userVersion,
    expiresAt: { $gt: new Date() },
  });
  if (!activeSession) {
    return null;
  }

  return { payload, user };
}

export async function verifyAdminToken(token: string) {
  const session = await verifyUserToken(token);
  return session?.user.role === 'admin' ? session : null;
}

export async function revokeAuthToken(token: string) {
  const payload = verifyAuthToken(token);
  if (!payload?.sessionId) {
    return;
  }

  const sessions = await getAuthSessionCollection();
  await sessions.deleteOne({ _id: payload.sessionId });
}

export async function verifyUserRequest(request: NextRequest) {
  const safeMethods = ['GET', 'HEAD', 'OPTIONS'];
  if (!safeMethods.includes(request.method.toUpperCase())) {
    const origin = request.headers.get('origin');
    if (!origin) {
      return null;
    }

    try {
      if (new URL(origin).origin !== request.nextUrl.origin) {
        return null;
      }
    } catch {
      return null;
    }
  }

  const token = request.cookies.get('mouhibhub-auth')?.value ?? null;
  return token ? verifyUserToken(token) : null;
}

export async function verifyAdminRequest(request: NextRequest) {
  const session = await verifyUserRequest(request);
  return session?.user.role === 'admin' ? session : null;
}

export async function verifyDatabaseRequest(request: NextRequest, dbName: string) {
  const session = await verifyUserRequest(request);
  if (!session) {
    return {
      ok: false as const,
      response: NextResponse.json({ message: 'Unauthorized' }, { status: 401 }),
    };
  }

  const hasAccess =
    session.user.role === 'admin'
    || (
      session.user.role === 'active'
      && isSupportedSite(dbName)
      && Array.isArray(session.user.websites)
      && session.user.websites.includes(dbName)
    );

  if (!hasAccess) {
    return {
      ok: false as const,
      response: NextResponse.json({ message: 'You do not have access to this website.' }, { status: 403 }),
    };
  }

  return { ok: true as const, ...session };
}

export function userCanAccessSite(user: unknown, site: string) {
  if (!user || typeof user !== 'object' || !('role' in user)) {
    return false;
  }

  const role = user.role;
  const websites = 'websites' in user ? user.websites : undefined;

  return role === 'admin'
    || (
      role === 'active'
      && isSupportedSite(site)
      && Array.isArray(websites)
      && websites.includes(site)
    );
}

export async function validateUserCredentials(email: string, password: string): Promise<UserCredentialsValidationResult> {
  if (!email || !password) {
    return { ok: false, reason: 'missing' };
  }

  const user = await getUserByEmail(email);
  if (!user || typeof user.passwordHash !== 'string') {
    return { ok: false, reason: 'invalid' };
  }

  const validPassword = await bcrypt.compare(password, user.passwordHash);
  if (!validPassword) {
    return { ok: false, reason: 'invalid' };
  }

  if (user.role === 'pending') {
    return { ok: false, reason: 'pending' };
  }

  if (user.role !== 'admin' && user.role !== 'active') {
    return { ok: false, reason: 'forbidden' };
  }

  return {
    ok: true,
    userId: String(user._id),
    sessionVersion: typeof user.sessionVersion === 'number' ? user.sessionVersion : 0,
  };
}
