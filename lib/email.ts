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

const SENDER_EMAIL = process.env.RESEND_SENDER_EMAIL || 'onboard@resend.dev';

// Get BASE_URL with optional production validation (called at runtime, not import time)
export function getBaseUrl(): string {
  const baseUrl = process.env.NEXT_PUBLIC_BASE_URL;
  
  if (!baseUrl) {
    throw new Error(
      'NEXT_PUBLIC_BASE_URL environment variable is not set. ' +
      'Email links cannot be generated without a valid base URL.'
    );
  }
  
  // In production, enforce HTTPS
  if (process.env.NODE_ENV === 'production' && !baseUrl.startsWith('https://')) {
    throw new Error(
      `NEXT_PUBLIC_BASE_URL must use HTTPS in production. Got: ${baseUrl}`
    );
  }
  
  return baseUrl;
}

const MOCK_EMAIL = process.env.EMAIL_MOCK_MODE === 'true';

export type EmailTokenType = 'email-verification' | 'password-reset' | 'registration';

export async function hashToken(token: string): Promise<string> {
  // Use SHA-256 for deterministic hashing (suitable for tokens)
  // Bcrypt with random salts doesn't work for tokens since we need exact hash matching
  // Tokens are:
  // - High entropy (32+ bytes)
  // - Short-lived (15 minutes)
  // - Single-use (deleted after verification)
  // - Rate-limited (prevents brute-force)
  return crypto.createHash('sha256').update(token).digest('hex');
}

export async function verifyHashedToken(token: string, hash: string): Promise<boolean> {
  try {
    // Use constant-time comparison to prevent timing attacks
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    // timingSafeEqual returns a boolean but needs both values to be buffers
    const hashBuffer = Buffer.from(hash, 'hex');
    const tokenBuffer = Buffer.from(tokenHash, 'hex');
    
    // Check lengths match first (also constant-time)
    if (hashBuffer.length !== tokenBuffer.length) {
      return false;
    }
    
    return crypto.timingSafeEqual(hashBuffer, tokenBuffer);
  } catch (error) {
    // If hash is not valid hex or lengths don't match, fail securely
    return false;
  }
}

export function generateToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

export function generateCode(): string {
  // Generate 12-character alphanumeric code for better security (~63 bits entropy)
  // Using uppercase letters A-Z and digits 0-9
  const chars = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  let code = '';
  const randomBytes = crypto.randomBytes(12);
  for (let i = 0; i < 12; i++) {
    code += chars[randomBytes[i] % chars.length];
  }
  return code;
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
  // Mock mode: log to console instead of sending
  if (MOCK_EMAIL) {
    console.log(`
╔════════════════════════════════════════════════════════╗
║          📧 EMAIL VERIFICATION CODE (MOCK MODE)        ║
╠════════════════════════════════════════════════════════╣
║ To: ${email.padEnd(50)}║
║ Code: ${code.padEnd(44)}║
║                                                        ║
║ For testing: Use this code in the registration form   ║
╚════════════════════════════════════════════════════════╝
`);
    return { ok: true, messageId: 'mock-123' };
  }

  try {
    const baseUrl = getBaseUrl();
    const result = await getResend().emails.send({
      from: SENDER_EMAIL,
      to: email,
      subject: 'Verify your email - MouhibHub',
      html: `
        <p>Welcome to MouhibHub!</p>
        <p>Please verify your email address to complete registration.</p>
        <p style="font-size: 24px; font-weight: bold; letter-spacing: 2px; margin: 20px 0;">${code}</p>
        <p>Or enter this code on the verification page.</p>
        <p><a href="${baseUrl}/register/verify" style="background-color: #4f46e5; color: white; padding: 10px 20px; text-decoration: none; border-radius: 5px; display: inline-block;">Go to Verification Page</a></p>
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
  // Mock mode: log to console instead of sending
  if (MOCK_EMAIL) {
    const baseUrl = getBaseUrl();
    const resetUrl = `${baseUrl}/reset-password?token=${resetToken}`;
    // Only show first 5 chars of token for security in logs
    const tokenPreview = resetToken.substring(0, 5);
    console.log(`
╔════════════════════════════════════════════════════════╗
║           📧 PASSWORD RESET LINK (MOCK MODE)           ║
╠════════════════════════════════════════════════════════╣
║ To: ${email.padEnd(50)}║
║ Link: ${resetUrl.substring(0, 50).padEnd(50)}║
║                                                        ║
║ For testing: Click link or copy token to reset form   ║
╚════════════════════════════════════════════════════════╝
`);
    return { ok: true, messageId: 'mock-123' };
  }

  try {
    const baseUrl = getBaseUrl();
    const resetUrl = `${baseUrl}/reset-password?token=${resetToken}`;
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
