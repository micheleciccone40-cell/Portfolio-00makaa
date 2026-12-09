import type { HqProofVideo } from './types';

const YT_DATA_BASE = 'https://www.googleapis.com/youtube/v3';
const YT_ANALYTICS_BASE = 'https://youtubeanalytics.googleapis.com/v2/reports';
const GOOGLE_AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';

const GOOGLE_SCOPES = [
  'https://www.googleapis.com/auth/yt-analytics.readonly',
  'https://www.googleapis.com/auth/youtube.readonly',
];

// Soglia Long-Form: > 180 secondi (esclude tutti gli YouTube Shorts fino a 3 min)
const LONGFORM_MIN_SECONDS = 181;

export function getYouTubeClientConfig(): {
  clientId: string;
  clientSecret: string;
  envRefreshToken: string;
} {
  return {
    clientId: (
      process.env.YT_CLIENT_ID ||
      process.env.GOOGLE_CLIENT_ID ||
      ''
    ).trim(),
    clientSecret: (
      process.env.YT_CLIENT_SECRET ||
      process.env.GOOGLE_CLIENT_SECRET ||
      ''
    ).trim(),
    envRefreshToken: (
      process.env.YT_REFRESH_TOKEN ||
      process.env.GOOGLE_REFRESH_TOKEN ||
      ''
    ).trim(),
  };
}

export function isYouTubeOAuthConfigured(): boolean {
  const { clientId, clientSecret } = getYouTubeClientConfig();
  return clientId.length > 0 && clientSecret.length > 0;
}

export function buildYouTubeAuthUrl(redirectUri: string, state: string): string {
  const { clientId } = getYouTubeClientConfig();
  if (!clientId) {
    throw new Error(
      'YT_CLIENT_ID non configurato nelle Environment Variables di Vercel.'
    );
  }
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: GOOGLE_SCOPES.join(' '),
    access_type: 'offline',
    prompt: 'consent',
    include_granted_scopes: 'true',
    state,
  });
  return `${GOOGLE_AUTH_URL}?${params.toString()}`;
}

export async function exchangeCodeForTokens(
  code: string,
  redirectUri: string
): Promise<{ access_token: string; refresh_token?: string }> {
  const { clientId, clientSecret } = getYouTubeClientConfig();
  if (!clientId || !clientSecret) {
    throw new Error('YT_CLIENT_ID o YT_CLIENT_SECRET non configurati.');
  }

  const res = await fetch(GOOGLE_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: 'authorization_code',
    }),
    cache: 'no-store',
  });

  const data = (await res.json()) as {
    access_token?: string;
    refresh_token?: string;
    error?: string;
    error_description?: string;
  };
  if (!res.ok || !data.access_token) {
    throw new Error(
      `Errore OAuth Google: ${data.error_description || data.error || res.status}`
    );
  }
  return {
    access_token: data.access_token,
    refresh_token: data.refresh_token,
  };
}

export async function refreshAccessToken(refreshToken: string): Promise<string> {
  const { clientId, clientSecret } = getYouTubeClientConfig();
  if (!clientId || !clientSecret) {
    throw new Error('YT_CLIENT_ID o YT_CLIENT_SECRET non configurati.');
  }
  if (!refreshToken) {
    throw new Error(
      'Nessun token YouTube salvato. Clicca "Collega YouTube" per autorizzare PR00F.'
    );
  }

  const res = await fetch(GOOGLE_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: 'refresh_token',
    }),
    cache: 'no-store',
  });

  const data = (await res.json()) as {
    access_token?: string;
    error?: string;
    error_description?: string;
  };
  if (!res.ok || !data.access_token) {
    throw new Error(
      `Token YouTube scaduto o non valido (${data.error || res.status}). Clicca "Collega YouTube" per rinnovarlo.`
    );
  }
  return data.access_token;
}

function parseIsoDuration(iso: string): number {
  if (!iso) return 0;
  const m = iso.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!m) return 0;
  return (
    (parseInt(m[1] || '0', 10) || 0) * 3600 +
    (parseInt(m[2] || '0', 10) || 0) * 60 +
    (parseInt(m[3] || '0', 10) || 0)
  );
}

export interface YouTubeSyncResult {
  channelId: string;
  channelName: string;
  subscribers: number;
  totalChannelViews: number;
  watchHours365: number;
  longFormVideos: HqProofVideo[];
  usedEngagedMetric: boolean;
}

export async function syncProofChannelFromYouTube(
  accessToken: string
): Promise<YouTubeSyncResult> {
  const authHeader = { Authorization: `Bearer ${accessToken}` };

  // 1. Dati canale + playlist uploads
  const chRes = await fetch(
    `${YT_DATA_BASE}/channels?mine=true&part=snippet,statistics,contentDetails`,
    { headers: authHeader, cache: 'no-store' }
  );
  if (!chRes.ok) {
    const txt = await chRes.text();
    throw new Error(`YouTube Channels API error (${chRes.status}): ${txt.slice(0, 200)}`);
  }
  const chJson = (await chRes.json()) as {
    items?: Array<{
      id: string;
      snippet: { title: string };
      statistics: { subscriberCount?: string; viewCount?: string };
      contentDetails: { relatedPlaylists: { uploads: string } };
    }>;
  };
  const channel = chJson.items?.[0];
  if (!channel) {
    throw new Error('Nessun canale YouTube trovato per questo account Google.');
  }

  const uploadsId = channel.contentDetails.relatedPlaylists.uploads;

  // 2. Pagina tutti gli upload video IDs
  const videoIds: string[] = [];
  let pageToken = '';
  let pages = 0;
  while (pages < 10) {
    pages++;
    const params = new URLSearchParams({
      part: 'contentDetails',
      playlistId: uploadsId,
      maxResults: '50',
    });
    if (pageToken) params.set('pageToken', pageToken);

    const plRes = await fetch(`${YT_DATA_BASE}/playlistItems?${params.toString()}`, {
      headers: authHeader,
      cache: 'no-store',
    });
    if (!plRes.ok) break;
    const plJson = (await plRes.json()) as {
      items?: Array<{ contentDetails?: { videoId?: string } }>;
      nextPageToken?: string;
    };
    for (const item of plJson.items || []) {
      const vid = item.contentDetails?.videoId;
      if (vid) videoIds.push(vid);
    }
    if (!plJson.nextPageToken) break;
    pageToken = plJson.nextPageToken;
  }

  // 3. Dettagli video a blocchi di 50 e filtro SOLO LONG-FORM (> 180s)
  const longFormVideos: HqProofVideo[] = [];
  for (let i = 0; i < videoIds.length; i += 50) {
    const chunk = videoIds.slice(i, i + 50);
    const vRes = await fetch(
      `${YT_DATA_BASE}/videos?part=snippet,contentDetails,statistics&id=${chunk.join(',')}`,
      { headers: authHeader, cache: 'no-store' }
    );
    if (!vRes.ok) continue;
    const vJson = (await vRes.json()) as {
      items?: Array<{
        id: string;
        snippet: {
          title: string;
          publishedAt: string;
          thumbnails?: {
            medium?: { url: string };
            default?: { url: string };
          };
        };
        contentDetails: { duration: string };
        statistics: { viewCount?: string };
      }>;
    };

    for (const v of vJson.items || []) {
      const durationSec = parseIsoDuration(v.contentDetails?.duration || '');
      if (durationSec < LONGFORM_MIN_SECONDS) continue; // SOLO LONG-FORM

      const views = parseInt(v.statistics?.viewCount || '0', 10) || 0;
      longFormVideos.push({
        video_id: v.id,
        title: v.snippet?.title || 'Senza titolo',
        published_at: v.snippet?.publishedAt || new Date().toISOString(),
        duration_seconds: durationSec,
        thumbnail_url:
          v.snippet?.thumbnails?.medium?.url ||
          v.snippet?.thumbnails?.default?.url ||
          '',
        views,
        engaged_views: views, // fallback finché Analytics non popola engagedViews
        watch_minutes: 0,
      });
    }
  }

  // 4. YouTube Analytics API: ore guardate negli ultimi 365 giorni (per soglia YPP 4.000h)
  const today = new Date();
  const endDate = today.toISOString().slice(0, 10);
  const start365 = new Date(today.getTime() - 365 * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);

  let watchHours365 = 0;
  try {
    const wParams = new URLSearchParams({
      ids: 'channel==MINE',
      startDate: start365,
      endDate,
      metrics: 'estimatedMinutesWatched',
    });
    const wRes = await fetch(`${YT_ANALYTICS_BASE}?${wParams.toString()}`, {
      headers: authHeader,
      cache: 'no-store',
    });
    if (wRes.ok) {
      const wJson = (await wRes.json()) as { rows?: number[][] };
      const mins = Number(wJson.rows?.[0]?.[0] || 0);
      watchHours365 = Math.round((mins / 60) * 10) / 10;
    }
  } catch {
    // non bloccante
  }

  // 5. YouTube Analytics API: engagedViews + views + estimatedMinutesWatched per video Long-Form
  let usedEngagedMetric = false;
  const videoMap = new Map(longFormVideos.map((v) => [v.video_id, v]));

  // Blocchiamo a gruppi da 150 video ID per rispettare limiti URL
  for (let i = 0; i < longFormVideos.length; i += 100) {
    const slice = longFormVideos.slice(i, i + 100);
    const filterIds = slice.map((v) => v.video_id).join(',');

    // Prova prima con engagedViews
    const tryMetrics = async (metrics: string) => {
      const p = new URLSearchParams({
        ids: 'channel==MINE',
        startDate: '2018-01-01',
        endDate,
        dimensions: 'video',
        filters: `video==${filterIds}`,
        metrics,
        maxResults: '200',
        sort: '-views',
      });
      return fetch(`${YT_ANALYTICS_BASE}?${p.toString()}`, {
        headers: authHeader,
        cache: 'no-store',
      });
    };

    let aRes = await tryMetrics('views,engagedViews,estimatedMinutesWatched');
    let hasEngaged = true;
    if (!aRes.ok) {
      hasEngaged = false;
      aRes = await tryMetrics('views,estimatedMinutesWatched');
    }

    if (aRes.ok) {
      const aJson = (await aRes.json()) as {
        rows?: Array<(string | number)[]>;
      };
      if (hasEngaged) usedEngagedMetric = true;
      for (const row of aJson.rows || []) {
        const vid = String(row[0]);
        const target = videoMap.get(vid);
        if (!target) continue;
        const analyticsViews = Number(row[1] || 0);
        if (hasEngaged) {
          const engaged = Number(row[2] || 0);
          const mins = Number(row[3] || 0);
          if (analyticsViews > target.views) target.views = analyticsViews;
          // Se engagedViews è > 0 usalo, altrimenti usa views come stima per video molto vecchi
          target.engaged_views = engaged > 0 ? engaged : target.views;
          target.watch_minutes = Math.round(mins * 10) / 10;
        } else {
          const mins = Number(row[2] || 0);
          if (analyticsViews > target.views) target.views = analyticsViews;
          target.engaged_views = target.views;
          target.watch_minutes = Math.round(mins * 10) / 10;
        }
      }
    }
  }

  longFormVideos.sort((a, b) => b.published_at.localeCompare(a.published_at));

  return {
    channelId: channel.id,
    channelName: channel.snippet?.title || 'PR00F',
    subscribers: parseInt(channel.statistics?.subscriberCount || '0', 10) || 0,
    totalChannelViews: parseInt(channel.statistics?.viewCount || '0', 10) || 0,
    watchHours365,
    longFormVideos,
    usedEngagedMetric,
  };
}
