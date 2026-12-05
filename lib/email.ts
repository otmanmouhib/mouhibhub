import { Resend } from 'resend';
import crypto from 'crypto';

let resend: Resend | null = null;

function getResend() {
  if (!resend) {
    if (!process.env.RESEND_API_KEY) {
      throw new Error('RESEND_API_KEY environment variable is not set');
    }
    resend = new Resend(process.env.RESEND_API_KEY);
  }
  return resend;
}

const SENDER_EMAIL = process.env.RESEND_SENDER_EMAIL || 'noreply@mouhibhub.app';
const BASE_URL = process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:3000';

export type EmailTokenType = 'email-verification' | 'password-reset' | 'registration';

export async function hashToken(token: string): Promise<string> {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function generateToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

export function generateCode(): string {
  return crypto.randomBytes(3).toString('hex').toUpperCase();
}

export async function sendVerificationEmail(
  email: string,
  token: string,
  type: 'registration' | 'password-reset' = 'password-reset'
) {
  if (type === 'registration') {
    const code = token;
    return sendRegistrationCodeEmail(email, code);
  } else {
    return sendPasswordResetLinkEmail(email, token);
  }
}

async function sendRegistrationCodeEmail(email: string, code: string) {
  try {
    const result = await getResend().emails.send({
      from: SENDER_EMAIL,
      to: email,
      subject: 'Verify your email - MouhibHub',
      html: `
        <p>Welcome to MouhibHub!</p>
        <p>Please verify your email address to complete registration.</p>
        <p style="font-size: 24px; font-weight: bold; letter-spacing: 2px; margin: 20px 0;">${code}</p>
        <p>Or enter this code on the verification page.</p>
        <p><a href="${BASE_URL}/register/verify" style="background-color: #4f46e5; color: white; padding: 10px 20px; text-decoration: none; border-radius: 5px; display: inline-block;">Go to Verification Page</a></p>
        <p>This code expires in 15 minutes.</p>
        <p>If you did not create this account, ignore this email.</p>
      `,
    });

    if (result.error) {
      console.error('Resend error:', result.error);
      return { ok: false, error: result.error };
    }

    return { ok: true, messageId: result.data?.id };
  } catch (error) {
    console.error('Failed to send registration code email:', error);
    return { ok: false, error: String(error) };
  }
}

async function sendPasswordResetLinkEmail(email: string, resetToken: string) {
  const resetUrl = `${BASE_URL}/reset-password?token=${resetToken}`;

  try {
    const result = await getResend().emails.send({
      from: SENDER_EMAIL,
      to: email,
      subject: 'Reset your MouhibHub password',
      html: `
        <p>Someone requested a password reset for your MouhibHub account.</p>
        <p>Click the link below to set a new password:</p>
        <p><a href="${resetUrl}" style="background-color: #4f46e5; color: white; padding: 10px 20px; text-decoration: none; border-radius: 5px; display: inline-block;">Reset Password</a></p>
        <p>Or copy this link: ${resetUrl}</p>
        <p>This link expires in 15 minutes.</p>
        <p>If you did not request this reset, ignore this email.</p>
      `,
    });

    if (result.error) {
      console.error('Resend error:', result.error);
      return { ok: false, error: result.error };
    }

    return { ok: true, messageId: result.data?.id };
  } catch (error) {
    console.error('Failed to send password reset email:', error);
    return { ok: false, error: String(error) };
  }
}

export async function sendPasswordResetEmail(email: string, resetToken: string) {
  return sendPasswordResetLinkEmail(email, resetToken);
}
