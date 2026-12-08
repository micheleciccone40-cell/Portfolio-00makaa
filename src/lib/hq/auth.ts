import crypto from 'crypto';
import { cookies } from 'next/headers';

export const HQ_COOKIE_NAME = 'hq_session';
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 days

function getExpectedPassword(): string {
  const configured = process.env.HQ_PASSWORD;
  if (configured && configured.trim().length > 0) {
    return configured.trim();
  }
  // Dev-only fallback so local testing works before setting .env.local
  if (process.env.NODE_ENV !== 'production') {
    return 'michele2026';
  }
  return '';
}

function getSigningSecret(): string {
  const explicit = process.env.HQ_SESSION_SECRET;
  if (explicit && explicit.trim().length > 0) {
    return explicit.trim();
  }
  const pw = getExpectedPassword();
  return crypto.createHash('sha256').update(`hq-signing:${pw}`).digest('hex');
}

export function isAuthConfigured(): boolean {
  return getExpectedPassword().length > 0;
}

export function verifyPassword(candidate: string): boolean {
  const expected = getExpectedPassword();
  if (!expected) return false;

  const a = crypto.createHash('sha256').update(candidate.trim()).digest();
  const b = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

export function createSessionToken(): string {
  const expiresAt = Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS;
  const payload = `hq.${expiresAt}`;
  const sig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(payload)
    .digest('hex');
  return `${payload}.${sig}`;
}

export function verifySessionToken(token: string | undefined): boolean {
  if (!token) return false;
  const parts = token.split('.');
  if (parts.length !== 3 || parts[0] !== 'hq') return false;

  const expiresAt = Number(parts[1]);
  if (!Number.isFinite(expiresAt) || expiresAt < Math.floor(Date.now() / 1000)) {
    return false;
  }

  const payload = `${parts[0]}.${parts[1]}`;
  const expectedSig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(payload)
    .digest('hex');

  const actualBuf = Buffer.from(parts[2], 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (actualBuf.length !== expectedBuf.length) return false;

  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

export async function isAuthenticated(): Promise<boolean> {
  if (!isAuthConfigured()) return false;
  const cookieStore = await cookies();
  const token = cookieStore.get(HQ_COOKIE_NAME)?.value;
  return verifySessionToken(token);
}

export function getSessionCookieOptions() {
  return {
    name: HQ_COOKIE_NAME,
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: SESSION_TTL_SECONDS,
  };
}
