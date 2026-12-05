import { NextRequest, NextResponse } from 'next/server';
import { createAuthSession, validateUserCredentials } from '../../../../lib/auth';
import { checkRateLimit } from '../../../../lib/rate-limit';

const COOKIE_NAME = 'mouhibhub-auth';
const LOGIN_RATE_LIMIT = 5; // Max 5 attempts
const LOGIN_RATE_WINDOW = 900; // 15 minutes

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

  // Rate limit per IP address
  const rateLimitKey = `login:${clientIp}`;
  const rateLimit = await checkRateLimit(rateLimitKey, LOGIN_RATE_LIMIT, LOGIN_RATE_WINDOW);

  if (!rateLimit.allowed) {
    return new NextResponse(
      JSON.stringify({
        message: `Too many login attempts. Please try again in ${rateLimit.resetIn} seconds.`,
      }),
      {
        status: 429,
        headers: {
          'Content-Type': 'application/json',
          'Retry-After': String(rateLimit.resetIn),
        },
      },
    );
  }

  const validation = await validateUserCredentials(email, password);

  if (!validation.ok) {
    const message =
      validation.reason === 'pending'
        ? 'Your account is pending approval. Contact an administrator for access.'
        : 'Invalid email or password';

    return new NextResponse(JSON.stringify({ message }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }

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
