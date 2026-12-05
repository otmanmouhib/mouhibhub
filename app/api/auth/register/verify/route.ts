import bcrypt from 'bcryptjs';
import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '../../../../../lib/mongodb';
import { hashToken } from '../../../../../lib/email';
import { verifyToken, revokeUserTokens } from '../../../../../lib/tokens';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function badRequest(message: string) {
  return new NextResponse(JSON.stringify({ message }), {
    status: 400,
    headers: { 'Content-Type': 'application/json' },
  });
}

/**
 * POST /api/auth/register/verify
 * Step 2: User enters code from email and password → create account as pending user
 */
export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const email = String(body?.email ?? '').trim().toLowerCase();
  const code = String(body?.code ?? '').trim();
  const password = String(body?.password ?? '');

  if (!EMAIL_REGEX.test(email)) {
    return badRequest('Please provide a valid email address.');
  }

  if (!code) {
    return badRequest('Please enter the verification code from your email.');
  }

  if (password.length < 8) {
    return badRequest('Password must be at least 8 characters long.');
  }

  // Verify the code
  const tokenHash = await hashToken(code);
  const isValid = await verifyToken(tokenHash, 'registration', null, email);

  if (!isValid) {
    return badRequest('Invalid or expired verification code. Please request a new code.');
  }

  const db = await getDb('mouhibhub');

  // Create user with 'pending' status (awaiting admin approval)
  const passwordHash = await bcrypt.hash(password, 10);
  const now = new Date().toISOString();

  const user = await db.collection('users').insertOne({
    email,
    passwordHash,
    role: 'pending',
    emailVerified: true,
    websites: [],
    sessionVersion: 1,
    createdAt: now,
    updatedAt: now,
  });

  // Revoke the used token
  await revokeUserTokens(String(user.insertedId), 'registration');

  return new NextResponse(
    JSON.stringify({
      ok: true,
      message: 'Account created successfully. Your account is pending admin approval.',
    }),
    {
      status: 201,
      headers: { 'Content-Type': 'application/json' },
    },
  );
}
