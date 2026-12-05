import { NextRequest, NextResponse } from 'next/server';
import { createAuthSession, validateUserCredentials } from '../../../../lib/auth';

const COOKIE_NAME = 'mouhibhub-auth';

function createCookie(value: string) {
  const secure = process.env.NODE_ENV === 'production' ? 'Secure; ' : '';
  return `${COOKIE_NAME}=${value}; Path=/; HttpOnly; SameSite=Lax; ${secure}Max-Age=3600`;
}

export async function POST(request: NextRequest) {
  const body = await request.json();
  const email = String(body?.email || '').trim().toLowerCase();
  const password = String(body?.password || '');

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
