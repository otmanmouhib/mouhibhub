import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '../../../../lib/mongodb';
import { hashToken } from '../../../../lib/email';
import { verifyToken, revokeUserTokens } from '../../../../lib/tokens';
import { ObjectId } from 'mongodb';

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const token = String(body?.token ?? '').trim();

  if (!token) {
    return new NextResponse(JSON.stringify({ message: 'Verification token is required.' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const tokenHash = await hashToken(token);
  
  // Find the token record to get userId and email before verification
  const db = await getDb('mouhibhub');
  const tokens = db.collection('verificationTokens');
  const record = await tokens.findOne({
    hash: tokenHash,
    type: 'email-verification',
    expiresAt: { $gt: new Date() },
  });

  if (!record) {
    return new NextResponse(JSON.stringify({ message: 'Invalid or expired verification link.' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  // Verify and consume the token
  const isValid = await verifyToken(tokenHash, 'email-verification', record.userId, record.email);
  if (!isValid) {
    return new NextResponse(JSON.stringify({ message: 'Invalid or expired verification link.' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  // Mark email as verified
  await db.collection('users').updateOne(
    { _id: new ObjectId(record.userId) },
    { $set: { emailVerified: true, updatedAt: new Date().toISOString() } },
  );

  // Revoke all other verification tokens for this user
  await revokeUserTokens(record.userId, 'email-verification');

  return new NextResponse(JSON.stringify({ ok: true, message: 'Email verified successfully!' }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}
