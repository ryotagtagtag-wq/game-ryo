// ListenBrainz Now Playing Proxy API
// GET /api/now-playing
// Returns: { state: "playing" | "not_playing" | "user_not_found" | "error", name, artist, album, url, message }

interface Env {
  ALLOWED_ORIGIN: string;
}

interface ListenBrainzTrackMetadata {
  artist_name: string;
  track_name: string;
  release_name?: string;
}

interface ListenBrainzListen {
  playing_now: boolean;
  track_metadata: ListenBrainzTrackMetadata;
}

interface ListenBrainzPayload {
  count: number;
  user_id: string;
  listens: ListenBrainzListen[];
  playing_now: boolean;
}

interface ListenBrainzResponse {
  payload: ListenBrainzPayload;
  status: string;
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

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  // Only allow GET method
  if (request.method !== "GET") {
    return new Response(JSON.stringify({ error: "Method Not Allowed" }), {
      status: 405,
      headers: {
        "Content-Type": "application/json",
        Allow: "GET",
      },
    });
  }

  // CORS headers
  const corsHeaders = {
    "Access-Control-Allow-Origin": env.ALLOWED_ORIGIN,
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
  };

  // Handle OPTIONS preflight
  if (request.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: corsHeaders,
    });
  }

  const username = "game_ryo";

  const listenBrainzUrl = new URL(
    `https://api.listenbrainz.org/1/user/${encodeURIComponent(username)}/playing-now`,
  );

  try {
    const response = await fetch(listenBrainzUrl.toString(), {
      cf: { cacheTtl: 0, cacheEverything: false },
    });

    if (response.status === 404) {
      return new Response(
        JSON.stringify({
          state: "user_not_found",
          name: "",
          artist: "",
          album: "",
          url: "",
          message: "ListenBrainz ユーザーが見つかりません",
        } as NowPlayingResponse),
        {
          status: 200,
          headers: {
            "Content-Type": "application/json",
            "Cache-Control": "public, max-age=20",
            ...corsHeaders,
          },
        },
      );
    }

    if (!response.ok) {
      console.error(
        `ListenBrainz API error: ${response.status} ${response.statusText}`,
      );
      return new Response(
        JSON.stringify({
          state: "error",
          name: "",
          artist: "",
          album: "",
          url: "",
          message: "ListenBrainz API エラー",
        } as NowPlayingResponse),
        {
          status: 502,
          headers: { "Content-Type": "application/json", ...corsHeaders },
        },
      );
    }

    const data = (await response.json()) as ListenBrainzResponse;

    if (data.status !== "ok" || !data.payload) {
      console.error(`ListenBrainz API error: ${data.status}`);
      return new Response(
        JSON.stringify({
          state: "error",
          name: "",
          artist: "",
          album: "",
          url: "",
          message: "ListenBrainz API エラー",
        } as NowPlayingResponse),
        {
          status: 502,
          headers: { "Content-Type": "application/json", ...corsHeaders },
        },
      );
    }

    const { count, listens } = data.payload;

    if (count === 0 || !listens || listens.length === 0) {
      return new Response(
        JSON.stringify({
          state: "not_playing",
          name: "",
          artist: "",
          album: "",
          url: `https://listenbrainz.org/user/${username}/`,
          message: "再生していません",
        } as NowPlayingResponse),
        {
          status: 200,
          headers: {
            "Content-Type": "application/json",
            "Cache-Control": "public, max-age=20",
            ...corsHeaders,
          },
        },
      );
    }

    const listen = listens[0];
    const meta = listen.track_metadata;

    const result: NowPlayingResponse = {
      state: "playing",
      name: meta.track_name,
      artist: meta.artist_name,
      album: meta.release_name || "",
      url: `https://listenbrainz.org/user/${username}/`,
      message: "再生中",
    };

    return new Response(JSON.stringify(result), {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "public, max-age=20",
        ...corsHeaders,
      },
    });
  } catch (error) {
    console.error("Now playing fetch error:", error);
    return new Response(
      JSON.stringify({
        state: "error",
        name: "",
        artist: "",
        album: "",
        url: "",
        message: "取得に失敗しました",
      } as NowPlayingResponse),
      {
        status: 502,
        headers: { "Content-Type": "application/json" },
      },
    );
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
