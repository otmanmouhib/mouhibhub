import { NextRequest, NextResponse } from 'next/server';
import { getDb, getUserByEmail } from '../../../../lib/mongodb';
import { generateCode, sendVerificationEmail, hashToken } from '../../../../lib/email';
import { storeToken } from '../../../../lib/tokens';
import { checkRateLimit } from '../../../../lib/rate-limit';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const REGISTRATION_RATE_LIMIT = 5; // Max 5 registration attempts
const REGISTRATION_RATE_WINDOW = 3600; // 1 hour per IP

type AuthSettings = {
  _id: 'auth';
  registerEnabled?: boolean;
};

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
 * POST /api/auth/register/step-1
 * Step 1: User enters email → verify email is legitimate by sending code
 */
export async function POST(request: NextRequest) {
  const clientIp = getClientIp(request);
  const body = await request.json().catch(() => null);
  const email = String(body?.email ?? '').trim().toLowerCase();

  // Rate limit per IP address
  const rateLimitKey = `register:${clientIp}`;
  const rateLimit = await checkRateLimit(rateLimitKey, REGISTRATION_RATE_LIMIT, REGISTRATION_RATE_WINDOW);

  if (!rateLimit.allowed) {
    return new NextResponse(
      JSON.stringify({
        message: `Too many registration attempts. Please try again in ${rateLimit.resetIn} seconds.`,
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

  if (!EMAIL_REGEX.test(email)) {
    return badRequest('Please provide a valid email address.');
  }

  const db = await getDb('mouhibhub');
  const settings = await db.collection<AuthSettings>('settings').findOne({ _id: 'auth' });

  if (!settings?.registerEnabled) {
    return new NextResponse(JSON.stringify({ message: 'Registration is currently disabled.' }), {
      status: 403,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const existingUser = await getUserByEmail(email);
  if (existingUser) {
    // Don't reveal if email is already registered (prevents account enumeration)
    // Return success message to avoid revealing valid emails to attackers
    return new NextResponse(
      JSON.stringify({
        ok: true,
        message: 'If this email is not already registered, you will receive a verification code. Please check your inbox.',
      }),
      {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      },
    );
  }

  // Generate verification code (12-char alphanumeric) and send email
  const verificationCode = generateCode();
  const tokenHash = await hashToken(verificationCode);
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000);

  // Store token with 'registration' type (not yet a user)
  await storeToken(tokenHash, 'registration', null, email, expiresAt);

  const emailResult = await sendVerificationEmail(email, verificationCode, 'registration');
  if (!emailResult.ok) {
    console.error('Failed to send verification email:', emailResult.error);
    return new NextResponse(
      JSON.stringify({ message: 'Failed to send verification email. Please try again.' }),
      {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      },
    );
  }

  return new NextResponse(
    JSON.stringify({
      ok: true,
      message: 'Verification code sent to your email. Please check your inbox.',
    }),
    {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    },
  );
}
