# game-ryo

Personal website built with Eleventy (11ty) and deployed on Cloudflare Pages.

## Features

- Static site generation with Eleventy v3
- Cloudflare Pages deployment with Functions for API endpoints
- microCMS integration for blog content
- GitHub Projects showcase
- Comments system with KV storage and Turnstile verification
- **ListenBrainz Now Playing** - displays currently playing track in footer

## Tech Stack

- **Framework**: Eleventy (11ty) v3
- **Deployment**: Cloudflare Pages
- **API Functions**: Cloudflare Pages Functions (TypeScript)
- **Storage**: Cloudflare KV (comments, rate limiting)
- **CMS**: microCMS (blog content)
- **Analytics**: Matomo (opt-in)
- **Styling**: CSS Custom Properties, no framework

## Project Structure

```
.
├── _includes/           # Nunjucks partials and components
│   ├── now-playing.njk  # ListenBrainz now playing component
│   ├── partials/        # Layout partials (header, footer, etc.)
│   ├── components/      # Reusable components
│   ├── layouts/         # Page layouts
│   └── macros/          # Nunjucks macros
├── _layouts/            # Base layouts
├── _data/               # Global data files (JSON)
│   ├── i18n/            # Internationalization (ja/en)
│   └── ...
├── css/                 # CSS files (tokens, base, components, layouts, pages)
├── js/                  # Client-side JavaScript
│   └── main.js          # Shared JS (i18n, now-playing polling, etc.)
├── functions/           # Cloudflare Pages Functions
│   └── api/
│       ├── now-playing.ts   # ListenBrainz proxy API
│       ├── comments.ts      # Comments API
│       └── turnstile.ts     # Turnstile verification
├── _headers             # Cloudflare Pages headers (security, caching)
├── _redirects           # Cloudflare Pages redirects
├── wrangler.toml        # Cloudflare Pages configuration
├── eleventy.config.js   # Eleventy configuration
└── package.json
```

## Development

```bash
# Install dependencies
npm install

# Development server (Eleventy serve)
npm run dev

# Build for production
npm run build

# Run tests
npm run test

# Format code
npm run format

# Lint and fix
npm run lint:fix
```

## Environment Variables

### Required for Production (Cloudflare Pages Dashboard)

| Variable               | Description                                        | Example                     |
| ---------------------- | -------------------------------------------------- | --------------------------- |
| `MICROCMS_API_KEY`     | microCMS API key for blog content                  | `your-microcms-key`         |
| `MICROCMS_DOMAIN`      | microCMS domain (set in wrangler.toml)             | `game-ryo`                  |
| `TURNSTILE_SECRET_KEY` | Cloudflare Turnstile secret key (set as Secret)    | `0x4AAAAAA...`              |
| `COMMENT_HASH_SALT`    | Salt for comment path hashing (set as Secret)      | `random-string`             |
| `GITHUB_TOKEN`         | GitHub Personal Access Token for projects          | `ghp_...`                   |
| `LISTENBRAINZ_TOKEN`   | ListenBrainz API token for higher rate limit (set as Secret) | `your-token` |
| `ALLOWED_ORIGIN`       | CORS allowed origin for API (set in wrangler.toml) | `https://game-ryo.is-a.dev` |

### Setting Secrets

Use `wrangler secret put` to set sensitive values:

```bash
# Set Turnstile secret key
wrangler secret put TURNSTILE_SECRET_KEY --env production

# Set comment hash salt
wrangler secret put COMMENT_HASH_SALT --env production

# Set ListenBrainz API token
wrangler secret put LISTENBRAINZ_TOKEN --env production
```

### Local Development

Create a `.env` file in the project root (not committed):

```bash
# .env (local only)
MICROCMS_API_KEY=your-key
MICROCMS_DOMAIN=game-ryo
TURNSTILE_SECRET_KEY=your-secret
COMMENT_HASH_SALT=your-salt
GITHUB_TOKEN=ghp_your-token
LISTENBRAINZ_TOKEN=your-token
ALLOWED_ORIGIN=http://localhost:8080
```

## ListenBrainz Now Playing Setup

The site displays the currently playing track from ListenBrainz user `game_ryo` in the footer.

### Configuration

The site uses ListenBrainz public endpoint (`/1/user/{user_name}/playing-now`). An API token is optional but recommended to increase the rate limit.

1. **Get a ListenBrainz API Token**: https://listenbrainz.org/profile/ (API Tokens section)
2. **Set as Secret**: `wrangler secret put LISTENBRAINZ_TOKEN --env production`
3. **Verify API Endpoint**: After deployment, `GET /api/now-playing` returns:

   Playing:

   ```json
   {
     "state": "playing",
     "name": "Track Name",
     "artist": "Artist Name",
     "album": "Album Name",
     "url": "https://listenbrainz.org/user/game_ryo/",
     "message": "再生中"
   }
   ```

   Not playing:

   ```json
   {
     "state": "not_playing",
     "name": "",
     "artist": "",
     "album": "",
     "url": "https://listenbrainz.org/user/game_ryo/",
     "message": "再生していません"
   }
   ```

   User not found:

   ```json
   {
     "state": "user_not_found",
     "name": "",
     "artist": "",
     "album": "",
     "url": "",
     "message": "ListenBrainz ユーザーが見つかりません"
   }
   ```

   Error:

   ```json
   {
     "state": "error",
     "name": "",
     "artist": "",
     "album": "",
     "url": "",
     "message": "ListenBrainz API エラー"
   }
   ```

### Caching Behavior

- Response cached at edge for 20 seconds (`Cache-Control: public, max-age=20`)
- Consecutive requests within 20 seconds hit Cloudflare cache, not ListenBrainz
- Upstream errors (502) are not cached

### Placeholders for Production

The following values in `wrangler.toml` are placeholders and must be replaced for production:

- `ALLOWED_ORIGIN`: Set to your production domain (e.g., `https://ai-game.ryopc.org`)
- Update CORS origin in `functions/api/now-playing.ts` if needed

## API Endpoints

### GET /api/now-playing

Returns currently playing track from ListenBrainz.

**Response fields:**

- `state`: `"playing"` | `"not_playing"` | `"user_not_found"` | `"error"`
- `name`: track name (empty when not playing)
- `artist`: artist name (empty when not playing)
- `album`: album/release name (empty when unknown)
- `url`: ListenBrainz user page URL
- `message`: human-readable status message

**Error Response (502):**

```json
{ "error": "Upstream error" }
```

**Headers:**

- `Cache-Control: public, max-age=20`
- `Access-Control-Allow-Origin: <ALLOWED_ORIGIN>`

### GET /api/comments?path=<path>

Fetches comments for a given page path.

### POST /api/comments

Submits a new comment (requires Turnstile verification).

## Internationalization

Supports Japanese (ja) and English (en). Translations in `_data/i18n/`.

Language preference stored in `localStorage` (`game_ryo_lang`).

## License

MIT
