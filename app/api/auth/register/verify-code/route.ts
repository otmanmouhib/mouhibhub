import { NextRequest, NextResponse } from 'next/server';
import { hashToken } from '../../../../../lib/email';
import { verifyToken } from '../../../../../lib/tokens';
import { checkRateLimit } from '../../../../../lib/rate-limit';

const VERIFY_CODE_RATE_LIMIT = 10; // Max 10 attempts per code
const VERIFY_CODE_RATE_WINDOW = 300; // 5 minutes

function badRequest(message: string) {
  return new NextResponse(JSON.stringify({ message }), {
    status: 400,
    headers: { 'Content-Type': 'application/json' },
  });
}

function getClientIp(request: NextRequest): string {
  return (
    request.headers.get('x-forwarded-for')?.split(',')[0].trim() ||
    request.headers.get('x-real-ip') ||
    request.headers.get('cf-connecting-ip') ||
    'unknown'
  );
}

/**
 * POST /api/auth/register/verify-code
 * Step 2: User enters code from email → verify code is valid
 * Does NOT create user yet, just confirms code is valid
 */
export async function POST(request: NextRequest) {
  const clientIp = getClientIp(request);
  const body = await request.json().catch(() => null);
  const email = String(body?.email ?? '').trim().toLowerCase();
  const code = String(body?.code ?? '').trim().toUpperCase(); // Normalize to uppercase

  if (!email || !code) {
    return badRequest('Email and verification code are required.');
  }

  // Rate limit per IP address to prevent brute force
  const rateLimitKey = `verify-code:${clientIp}:${email}`;
  const rateLimit = await checkRateLimit(rateLimitKey, VERIFY_CODE_RATE_LIMIT, VERIFY_CODE_RATE_WINDOW);

  if (!rateLimit.allowed) {
    return new NextResponse(
      JSON.stringify({
        message: `Too many verification attempts. Please try again in ${rateLimit.resetIn} seconds.`,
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
