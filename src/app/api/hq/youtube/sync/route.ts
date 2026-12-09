import { NextResponse } from 'next/server';
import { isAuthenticated } from '@/lib/hq/auth';
import {
  getDashboardData,
  getStoredYouTubeRefreshToken,
  saveYouTubeSync,
} from '@/lib/hq/store';
import {
  refreshAccessToken,
  syncProofChannelFromYouTube,
} from '@/lib/hq/youtube';

const NO_STORE = { 'Cache-Control': 'no-store, max-age=0' };

export async function POST() {
  if (!(await isAuthenticated())) {
    return NextResponse.json({ error: 'Non autorizzato' }, { status: 401, headers: NO_STORE });
  }

  try {
    const refreshToken = await getStoredYouTubeRefreshToken();
    const accessToken = await refreshAccessToken(refreshToken);
    const syncResult = await syncProofChannelFromYouTube(accessToken);
    await saveYouTubeSync(syncResult);

    const data = await getDashboardData();
    return NextResponse.json(
      {
        syncedCount: syncResult.longFormVideos.length,
        usedEngagedMetric: syncResult.usedEngagedMetric,
        data,
      },
      { headers: NO_STORE }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Errore sync YouTube';
    return NextResponse.json({ error: message }, { status: 500, headers: NO_STORE });
  }
}
