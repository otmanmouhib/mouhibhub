import { NextRequest, NextResponse } from 'next/server';
import { ObjectId } from 'mongodb';
import { verifyAdminRequest } from '../../../../../lib/auth';
import { getDb } from '../../../../../lib/mongodb';
import { generateToken, sendPasswordResetEmail, hashToken } from '../../../../../lib/email';
import { storeToken, revokeUserTokens } from '../../../../../lib/tokens';
import { checkRateLimit } from '../../../../../lib/rate-limit';

const PASSWORD_RESET_RATE_LIMIT = 5; // Max 5 reset emails per hour
const PASSWORD_RESET_RATE_WINDOW = 3600; // 1 hour per user

function parseId(id: string) {
  if (!ObjectId.isValid(id)) {
    return null;
  }
  return new ObjectId(id);
}

function getClientIp(request: NextRequest): string {
  return (
    request.headers.get('x-forwarded-for')?.split(',')[0].trim() ||
    request.headers.get('x-real-ip') ||
    request.headers.get('cf-connecting-ip') ||
    'unknown'
  );
}

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const admin = await verifyAdminRequest(request);
  if (!admin) {
    return new NextResponse(JSON.stringify({ message: 'Unauthorized' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const { id } = await context.params;
  const objectId = parseId(id);

  if (!objectId) {
    return new NextResponse(JSON.stringify({ message: 'Invalid user id.' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  // Rate limit per user to prevent abuse
  const rateLimitKey = `password-reset:${id}`;
  const rateLimit = await checkRateLimit(
    rateLimitKey,
    PASSWORD_RESET_RATE_LIMIT,
    PASSWORD_RESET_RATE_WINDOW,
  );

  if (!rateLimit.allowed) {
    return new NextResponse(
      JSON.stringify({
        message: `Too many password reset emails sent. Please try again in ${rateLimit.resetIn} seconds.`,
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

  const db = await getDb('mouhibhub');
  const user = await db.collection('users').findOne({ _id: objectId });

  if (!user) {
    return new NextResponse(JSON.stringify({ message: 'User not found.' }), {
      status: 404,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const userEmail = String(user.email ?? '');
  if (!userEmail) {
    return new NextResponse(JSON.stringify({ message: 'User has no email address.' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  // Revoke any existing password reset tokens for this user
  await revokeUserTokens(String(objectId), 'password-reset');

  // Generate reset token
  const resetToken = generateToken();
  const tokenHash = await hashToken(resetToken);
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000);

  await storeToken(tokenHash, 'password-reset', String(objectId), userEmail, expiresAt);

  // Send email
  const emailResult = await sendPasswordResetEmail(userEmail, resetToken);
  if (!emailResult.ok) {
    console.error('Failed to send reset email:', emailResult.error);
    return new NextResponse(
      JSON.stringify({ message: 'Failed to send reset email. Please try again.' }),
      {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      },
    );
  }

  return new NextResponse(
    JSON.stringify({
      ok: true,
      message: `Password reset email sent to ${userEmail}`,
    }),
    {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    },
  );
}
