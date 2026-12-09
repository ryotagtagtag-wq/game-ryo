// ListenBrainz Now Playing Proxy API
// GET /api/now-playing
// Returns: { state: "playing" | "not_playing" | "user_not_found" | "error", name, artist, album, url, message }

interface Env {
  ALLOWED_ORIGIN: string;
}

interface ListenBrainzTrackMetadata {
  track_name: string;
  artist_name: string;
  release_name: string;
  [key: string]: unknown;
}

interface ListenBrainzNowPlayingItem {
  track_metadata: ListenBrainzTrackMetadata;
  [key: string]: unknown;
}

interface ListenBrainzNowPlayingResponse {
  payload: {
    listens: ListenBrainzNowPlayingItem[];
    count: number;
  };
}

interface ListenBrainzListenItem {
  track_metadata: ListenBrainzTrackMetadata;
  listened_at?: number | null;
  played_at?: string;
  playing_now?: boolean;
  [key: string]: unknown;
}

interface ListenBrainzListensResponse {
  payload: {
    listens: ListenBrainzListenItem[];
    count: number;
  };
}

type NowPlayingState = "playing" | "not_playing" | "user_not_found" | "error";

interface NowPlayingResponse {
  state: NowPlayingState;
  name: string;
  artist: string;
  album: string;
  url: string;
  message?: string;
}

const LISTENBRAZ_BASE = "https://api.listenbrainz.org/1/user";
const USERNAME = "game_ryo";
const RETRYABLE_STATUSES = new Set([502, 503, 504]);
const MAX_RETRIES = 2;
const RETRY_DELAY_MS = 750;
const RECENT_LISTEN_MS = 10 * 60 * 1000;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchWithRetry(url: string, opts: RequestInit): Promise<{ response: Response; body: string | null }> {
  let response: Response | null = null;
  let body: string | null = null;
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    response = await fetch(url, opts);
    if (response.ok || !RETRYABLE_STATUSES.has(response.status)) {
      try {
        body = await response.clone().text();
      } catch {
        body = null;
      }
      return { response, body };
    }
    try {
      body = await response.clone().text();
    } catch {
      body = null;
    }
    console.error(
      `ListenBrainz API retryable error: ${response.status} ${response.statusText} ${(body ?? "").slice(0, 200)}`,
    );
    if (attempt < MAX_RETRIES) {
      await sleep(RETRY_DELAY_MS);
    }
  }
  return { response: response as Response, body };
}

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  if (request.method !== "GET") {
    return new Response(JSON.stringify({ error: "Method Not Allowed" }), {
      status: 405,
      headers: {
        "Content-Type": "application/json",
        Allow: "GET",
      },
    });
  }

  const corsHeaders = {
    "Access-Control-Allow-Origin": env.ALLOWED_ORIGIN,
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
  };

  if (request.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: corsHeaders,
    });
  }

  const respond = (data: NowPlayingResponse, status: number, cacheable = false) => {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      ...corsHeaders,
    };
    if (cacheable) {
      headers["Cache-Control"] = "public, max-age=20";
    }
    return new Response(JSON.stringify(data), { status, headers });
  };

  const emptyError = (message: string, status: number) =>
    respond(
      { state: "error", name: "", artist: "", album: "", url: "", message },
      status,
    );

  try {
    // 1. playing-now エンドポイントを試す（502/503/504 はリトライ）
    const { response: playingNowResponse, body: playingNowBody } = await fetchWithRetry(
      `${LISTENBRAZ_BASE}/${USERNAME}/playing-now`,
      { cf: { cacheTtl: 0, cacheEverything: false } },
    );

    if (playingNowResponse.status === 404) {
      console.error(`ListenBrainz user not found: ${(playingNowBody ?? "").slice(0, 200)}`);
      return respond(
        {
          state: "user_not_found",
          name: "",
          artist: "",
          album: "",
          url: "",
          message: "ListenBrainz ユーザー「game_ryo」が存在しません",
        },
        200,
        true,
      );
    }

    if (!playingNowResponse.ok) {
      console.error(
        `ListenBrainz playing-now error: ${playingNowResponse.status} ${playingNowResponse.statusText} ${(playingNowBody ?? "").slice(0, 200)}`,
      );
      // 2. フォールバック: listens エンドポイント
      const { response: listensResponse, body: listensBody } = await fetchWithRetry(
        `${LISTENBRAZ_BASE}/${USERNAME}/listens?limit=1`,
        { cf: { cacheTtl: 0, cacheEverything: false } },
      );

      if (!listensResponse.ok) {
        console.error(
          `ListenBrainz listens error: ${listensResponse.status} ${listensResponse.statusText} ${(listensBody ?? "").slice(0, 200)}`,
        );
        return emptyError("取得に失敗しました", 502);
      }

      let listensData: ListenBrainzListensResponse;
      try {
        listensData = JSON.parse(listensBody ?? "{}") as ListenBrainzListensResponse;
      } catch {
        return emptyError("取得に失敗しました", 502);
      }

      const listens = listensData.payload?.listens ?? [];
      if (!listens.length) {
        return respond(
          {
            state: "not_playing",
            name: "",
            artist: "",
            album: "",
            url: `https://listenbrainz.org/user/${USERNAME}/`,
            message: "再生履歴がありません",
          },
          200,
          true,
        );
      }

      const listen = listens[0];
      const track = listen.track_metadata ?? {};
      const listenedAt = listen.listened_at;
      const isPlayingNow = listen.playing_now === true;
      const isRecent =
        typeof listenedAt === "number" &&
        Date.now() - listenedAt * 1000 < RECENT_LISTEN_MS;
      const state = isPlayingNow || isRecent ? "playing" : "not_playing";

      return respond(
        {
          state,
          name: track.track_name ?? "",
          artist: track.artist_name ?? "",
          album: track.release_name ?? "",
          url: `https://listenbrainz.org/user/${USERNAME}/`,
          message: state === "playing" ? "再生中" : "再生していません",
        },
        200,
        true,
      );
    }

    let data: ListenBrainzNowPlayingResponse;
    try {
      data = JSON.parse(playingNowBody ?? "{}") as ListenBrainzNowPlayingResponse;
    } catch {
      return emptyError("取得に失敗しました", 502);
    }

    const nowPlaying = data.payload?.listens ?? [];
    if (!nowPlaying.length) {
      return respond(
        {
          state: "not_playing",
          name: "",
          artist: "",
          album: "",
          url: `https://listenbrainz.org/user/${USERNAME}/`,
          message: "再生していません",
        },
        200,
        true,
      );
    }

    const track = nowPlaying[0].track_metadata ?? {};
    const result: NowPlayingResponse = {
      state: "playing",
      name: track.track_name ?? "",
      artist: track.artist_name ?? "",
      album: track.release_name ?? "",
      url: `https://listenbrainz.org/user/${USERNAME}/`,
      message: "再生中",
    };

    return respond(result, 200, true);
  } catch (error) {
    console.error("Now playing fetch error:", error);
    return emptyError("取得に失敗しました", 502);
  }
};

// Export OPTIONS handler for CORS preflight
export const onRequestOptions: PagesFunction<Env> = async ({
  request,
  env,
}) => {
  return new Response(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": env.ALLOWED_ORIGIN,
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    },
  });
};
