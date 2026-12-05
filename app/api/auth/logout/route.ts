import { NextRequest, NextResponse } from 'next/server';
import { revokeAuthToken } from '../../../../lib/auth';

const COOKIE_NAME = 'mouhibhub-auth';

export async function POST(request: NextRequest) {
  const token = request.cookies.get(COOKIE_NAME)?.value;
  if (token) {
    await revokeAuthToken(token);
  }

  const cookie = `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
  return new NextResponse(JSON.stringify({ ok: true }), {
    status: 200,
    headers: {
      'Content-Type': 'application/json',
      'Set-Cookie': cookie,
    },
  });
}
