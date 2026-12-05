import { NextRequest, NextResponse } from 'next/server';
import { hashToken } from '../../../../../lib/email';
import { verifyToken } from '../../../../../lib/tokens';

function badRequest(message: string) {
  return new NextResponse(JSON.stringify({ message }), {
    status: 400,
    headers: { 'Content-Type': 'application/json' },
  });
}

/**
 * POST /api/auth/register/verify-code
 * Step 2: User enters code from email → verify code is valid
 * Does NOT create user yet, just confirms code is valid
 */
export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const email = String(body?.email ?? '').trim().toLowerCase();
  const code = String(body?.code ?? '').trim();

  if (!email || !code) {
    return badRequest('Email and verification code are required.');
  }

  // Verify the code (don't consume it yet - will be consumed on password set)
  const tokenHash = await hashToken(code);
  const isValid = await verifyToken(tokenHash, 'registration', null, email, false);

  if (!isValid) {
    return badRequest('Invalid or expired verification code. Please request a new code.');
  }

  // Code is valid! Return success
  return new NextResponse(
    JSON.stringify({
      ok: true,
      message: 'Verification code confirmed. Please set your password.',
    }),
    {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    },
  );
}
