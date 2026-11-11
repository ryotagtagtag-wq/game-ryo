// Last.fm Now Playing Proxy API
// GET /api/now-playing
// Returns: { playing: boolean, name: string, artist: string, album: string, url: string }

interface Env {
  LASTFM_API_KEY: string;
  ALLOWED_ORIGIN: string;
}

interface LastFmTrack {
  name: string;
  artist: { "#text": string };
  album: { "#text": string };
  url: string;
  "@attr"?: {
    nowplaying: string;
  };
}

interface LastFmResponse {
  recenttracks: {
    track: LastFmTrack[];
    "@attr": {
      user: string;
      totalPages: string;
      page: string;
      perPage: string;
      total: string;
    };
  };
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

  const apiKey = env.LASTFM_API_KEY;
  const username = "game_ryo";

  if (!apiKey) {
    console.error("LASTFM_API_KEY is not set");
    return new Response(
      JSON.stringify({ error: "Server configuration error" }),
      {
        status: 500,
        headers: { "Content-Type": "application/json", ...corsHeaders },
      },
    );
  }

  const lastFmUrl = new URL("https://ws.audioscrobbler.com/2.0/");
  lastFmUrl.searchParams.set("method", "user.getrecenttracks");
  lastFmUrl.searchParams.set("user", username);
  lastFmUrl.searchParams.set("api_key", apiKey);
  lastFmUrl.searchParams.set("format", "json");
  lastFmUrl.searchParams.set("limit", "1");

  try {
    const response = await fetch(lastFmUrl.toString(), {
      // Don't cache at the edge for the upstream call
      cf: { cacheTtl: 0, cacheEverything: false },
    });

    if (!response.ok) {
      console.error(
        `Last.fm API error: ${response.status} ${response.statusText}`,
      );
      return new Response(JSON.stringify({ error: "Upstream error" }), {
        status: 502,
        headers: { "Content-Type": "application/json", ...corsHeaders },
      });
    }

    const data = (await response.json()) as LastFmResponse;
    const track = data.recenttracks.track[0];

    if (!track) {
      return new Response(
        JSON.stringify({
          playing: false,
          name: "",
          artist: "",
          album: "",
          url: "",
        }),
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

    const isPlaying = track["@attr"]?.nowplaying === "true";

    const result = {
      playing: isPlaying,
      name: track.name,
      artist: track.artist["#text"],
      album: track.album["#text"],
      url: track.url,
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
    return new Response(JSON.stringify({ error: "Upstream error" }), {
      status: 502,
      headers: { "Content-Type": "application/json", ...corsHeaders },
    });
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
