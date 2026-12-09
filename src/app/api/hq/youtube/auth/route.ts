import crypto from 'crypto';
import { NextResponse } from 'next/server';
import { isAuthenticated } from '@/lib/hq/auth';
import { buildYouTubeAuthUrl, isYouTubeOAuthConfigured } from '@/lib/hq/youtube';

const NO_STORE = { 'Cache-Control': 'no-store, max-age=0' };

export async function GET(req: Request) {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: 'Non autorizzato' }, { status: 401, headers: NO_STORE });
  }

  if (!isYouTubeOAuthConfigured()) {
    return NextResponse.json(
      {
        error:
          'Configura YT_CLIENT_ID e YT_CLIENT_SECRET nelle Environment Variables di Vercel.',
      },
      { status: 503, headers: NO_STORE }
    );
  }

  const reqUrl = new URL(req.url);
  const redirectUri = `${reqUrl.origin}/api/hq/youtube/callback`;
  const state = crypto.randomBytes(16).toString('hex');
  const authUrl = buildYouTubeAuthUrl(redirectUri, state);

  const res = NextResponse.redirect(authUrl);
  res.cookies.set({
    name: 'hq_yt_state',
    value: state,
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 600,
  });
  return res;
}
