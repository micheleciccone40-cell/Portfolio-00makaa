import { NextResponse } from 'next/server';
import {
  createSessionToken,
  getSessionCookieOptions,
  HQ_COOKIE_NAME,
  isAuthConfigured,
  isAuthenticated,
  verifyPassword,
} from '@/lib/hq/auth';

const NO_STORE = { 'Cache-Control': 'no-store, max-age=0' };

export async function GET() {
  const authed = await isAuthenticated();
  return NextResponse.json(
    {
      authenticated: authed,
      configured: isAuthConfigured(),
    },
    { headers: NO_STORE }
  );
}

export async function POST(req: Request) {
  try {
    if (!isAuthConfigured()) {
      return NextResponse.json(
        {
          error:
            'HQ_PASSWORD non configurata nelle Environment Variables del server.',
        },
        { status: 503, headers: NO_STORE }
      );
    }

    const body = (await req.json()) as { password?: string };
    const password = typeof body.password === 'string' ? body.password : '';

    if (!verifyPassword(password)) {
      return NextResponse.json(
        { error: 'Password non corretta.' },
        { status: 401, headers: NO_STORE }
      );
    }

    const token = createSessionToken();
    const res = NextResponse.json(
      { authenticated: true },
      { headers: NO_STORE }
    );
    res.cookies.set({
      ...getSessionCookieOptions(),
      value: token,
    });
    return res;
  } catch {
    return NextResponse.json(
      { error: 'Richiesta non valida.' },
      { status: 400, headers: NO_STORE }
    );
  }
}

export async function DELETE() {
  const res = NextResponse.json(
    { authenticated: false },
    { headers: NO_STORE }
  );
  res.cookies.set({
    name: HQ_COOKIE_NAME,
    value: '',
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 0,
  });
  return res;
}
