import bcrypt from 'bcryptjs';
import { NextRequest, NextResponse } from 'next/server';
import { ObjectId } from 'mongodb';
import { getDb } from '../../../../lib/mongodb';
import { hashToken } from '../../../../lib/email';
import { verifyToken, revokeUserTokens } from '../../../../lib/tokens';
import { revokeAuthToken } from '../../../../lib/auth';

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const token = String(body?.token ?? '').trim();
  const newPassword = String(body?.password ?? '');

  if (!token) {
    return new NextResponse(JSON.stringify({ message: 'Reset token is required.' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  if (newPassword.length < 8) {
    return new NextResponse(JSON.stringify({ message: 'Password must be at least 8 characters long.' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const tokenHash = await hashToken(token);
  const db = await getDb('mouhibhub');
  const tokens = db.collection('verificationTokens');
  
  // Find the token record to get userId and email before verification
  const record = await tokens.findOne({
    hash: tokenHash,
    type: 'password-reset',
    expiresAt: { $gt: new Date() },
  });

  if (!record) {
    return new NextResponse(JSON.stringify({ message: 'Invalid or expired reset link.' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  // Verify and consume the token
  const isValid = await verifyToken(tokenHash, 'password-reset', record.userId, record.email);
  if (!isValid) {
    return new NextResponse(JSON.stringify({ message: 'Invalid or expired reset link.' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const userId = new ObjectId(record.userId);

  // Update password and increment session version to invalidate all sessions
  const passwordHash = await bcrypt.hash(newPassword, 10);
  const result = await db.collection('users').updateOne(
    { _id: userId },
    {
      $set: {
        passwordHash,
        updatedAt: new Date().toISOString(),
      },
      $inc: { sessionVersion: 1 },
    },
  );

  if (result.matchedCount === 0) {
    return new NextResponse(JSON.stringify({ message: 'User not found.' }), {
      status: 404,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  // Revoke all password reset tokens for this user
  await revokeUserTokens(record.userId, 'password-reset');

  return new NextResponse(
    JSON.stringify({
      ok: true,
      message: 'Password reset successfully. Please sign in with your new password.',
    }),
    {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    },
  );
}
