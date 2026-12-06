import { NextRequest, NextResponse } from 'next/server';
import { createAuthSession, validateUserCredentials } from '../../../../lib/auth';
import { checkRateLimit, clearRateLimit } from '../../../../lib/rate-limit';

const COOKIE_NAME = 'mouhibhub-auth';
const LOGIN_IP_LIMIT = 10; // Max 10 attempts per IP
const LOGIN_IP_WINDOW = 300; // 5 minutes
const LOGIN_ACCOUNT_LIMIT = 5; // Max 5 failed attempts per account
const LOGIN_ACCOUNT_WINDOW = 600; // 10 minutes

function createCookie(value: string) {
  const secure = process.env.NODE_ENV === 'production' ? 'Secure; ' : '';
  return `${COOKIE_NAME}=${value}; Path=/; HttpOnly; SameSite=Lax; ${secure}Max-Age=3600`;
}

function getClientIp(request: NextRequest): string {
  return (
    request.headers.get('x-forwarded-for')?.split(',')[0].trim() ||
    request.headers.get('x-real-ip') ||
    request.headers.get('cf-connecting-ip') ||
    'unknown'
  );
}

export async function POST(request: NextRequest) {
  const clientIp = getClientIp(request);
  const body = await request.json().catch(() => null);
  const email = String(body?.email || '').trim().toLowerCase();
  const password = String(body?.password || '');

  // Rate limit per IP address (10 attempts in 5 minutes)
  const ipLimitKey = `login:ip:${clientIp}`;
  const ipLimit = await checkRateLimit(ipLimitKey, LOGIN_IP_LIMIT, LOGIN_IP_WINDOW);

  if (!ipLimit.allowed) {
    return new NextResponse(
      JSON.stringify({
        message: `Too many login attempts from this network. Please try again in ${ipLimit.resetIn} seconds.`,
      }),
      {
        status: 429,
        headers: {
          'Content-Type': 'application/json',
          'Retry-After': String(ipLimit.resetIn),
        },
      },
    );
  }

  // Rate limit per account (5 failed attempts in 10 minutes)
  const accountLimitKey = `login:failed:${email}`;
  const accountLimit = await checkRateLimit(accountLimitKey, LOGIN_ACCOUNT_LIMIT, LOGIN_ACCOUNT_WINDOW);

  if (!accountLimit.allowed) {
    return new NextResponse(
      JSON.stringify({
        message: `Too many failed login attempts for this account. Please try again in ${accountLimit.resetIn} seconds or reset your password.`,
        resetInSeconds: accountLimit.resetIn,
      }),
      {
        status: 429,
        headers: {
          'Content-Type': 'application/json',
          'Retry-After': String(accountLimit.resetIn),
        },
      },
    );
  }

  const validation = await validateUserCredentials(email, password);

  if (!validation.ok) {
    const reason =
      validation.reason === 'pending'
        ? 'Your account is pending approval. Contact an administrator for access.'
        : 'Invalid email or password';

    return new NextResponse(JSON.stringify({ message: reason }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  // Clear failed login attempts on successful login
  await clearRateLimit(accountLimitKey);

  const token = await createAuthSession({
    email,
    userId: validation.userId,
    sessionVersion: validation.sessionVersion,
  });
  const response = new NextResponse(JSON.stringify({ ok: true }), {
    status: 200,
    headers: {
      'Content-Type': 'application/json',
      'Set-Cookie': createCookie(token),
    },
  });

  return response;
}
