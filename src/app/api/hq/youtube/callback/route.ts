import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { isAuthenticated } from '@/lib/hq/auth';
import { saveYouTubeRefreshToken, saveYouTubeSync } from '@/lib/hq/store';
import {
  exchangeCodeForTokens,
  syncProofChannelFromYouTube,
} from '@/lib/hq/youtube';

export async function GET(req: Request) {
  const reqUrl = new URL(req.url);
  const origin = reqUrl.origin;

  if (!(await isAuthenticated())) {
    return NextResponse.redirect(`${origin}/hq`);
  }

  const code = reqUrl.searchParams.get('code');
  const state = reqUrl.searchParams.get('state');
  const error = reqUrl.searchParams.get('error');

  if (error || !code) {
    return NextResponse.redirect(
      `${origin}/hq?tab=proof&yt_err=${encodeURIComponent(error || 'missing_code')}`
    );
  }

  const cookieStore = await cookies();
  const savedState = cookieStore.get('hq_yt_state')?.value;
  if (!savedState || savedState !== state) {
    return NextResponse.redirect(`${origin}/hq?tab=proof&yt_err=invalid_state`);
  }

  try {
    const redirectUri = `${origin}/api/hq/youtube/callback`;
    const tokens = await exchangeCodeForTokens(code, redirectUri);

    if (tokens.refresh_token) {
      await saveYouTubeRefreshToken(tokens.refresh_token);
    }

    const syncResult = await syncProofChannelFromYouTube(tokens.access_token);
    await saveYouTubeSync(syncResult);

    const res = NextResponse.redirect(`${origin}/hq?tab=proof&yt=ok`);
    res.cookies.set({ name: 'hq_yt_state', value: '', path: '/', maxAge: 0 });
    return res;
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'sync_error';
    const res = NextResponse.redirect(
      `${origin}/hq?tab=proof&yt_err=${encodeURIComponent(msg.slice(0, 180))}`
    );
    res.cookies.set({ name: 'hq_yt_state', value: '', path: '/', maxAge: 0 });
    return res;
  }
}
