# game-ryo

Personal website built with Eleventy (11ty) and deployed on Cloudflare Pages.

## Features

- Static site generation with Eleventy v3
- Cloudflare Pages deployment with Functions for API endpoints
- microCMS integration for blog content
- GitHub Projects showcase
- Comments system with KV storage and Turnstile verification
- **Last.fm Now Playing** - displays currently playing track in footer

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
│   ├── now-playing.njk  # Last.fm now playing component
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
│       ├── now-playing.ts   # Last.fm proxy API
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
| `LASTFM_API_KEY`       | Last.fm API key for now playing (set as Secret)    | `your-lastfm-key`           |
| `ALLOWED_ORIGIN`       | CORS allowed origin for API (set in wrangler.toml) | `https://game-ryo.is-a.dev` |

### Setting Secrets

Use `wrangler secret put` to set sensitive values:

```bash
# Set Turnstile secret key
wrangler secret put TURNSTILE_SECRET_KEY --env production

# Set comment hash salt
wrangler secret put COMMENT_HASH_SALT --env production

# Set Last.fm API key
wrangler secret put LASTFM_API_KEY --env production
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
LASTFM_API_KEY=your-lastfm-key
ALLOWED_ORIGIN=http://localhost:8080
```

## Last.fm Now Playing Setup

The site displays the currently playing track from Last.fm user `game_ryo` in the footer.

### Configuration

1. **Get a Last.fm API Key**: https://www.last.fm/api/account/create
2. **Set as Secret**: `wrangler secret put LASTFM_API_KEY --env production`
3. **Verify API Endpoint**: After deployment, `GET /api/now-playing` returns:
   ```json
   {
     "playing": true,
     "name": "Track Name",
     "artist": "Artist Name",
     "album": "Album Name",
     "url": "https://www.last.fm/music/..."
   }
   ```

### Caching Behavior

- Response cached at edge for 20 seconds (`Cache-Control: public, max-age=20`)
- Consecutive requests within 20 seconds hit Cloudflare cache, not Last.fm
- Upstream errors (502) are not cached

### Placeholders for Production

The following values in `wrangler.toml` are placeholders and must be replaced for production:

- `ALLOWED_ORIGIN`: Set to your production domain (e.g., `https://ai-game.ryopc.org`)
- Update CORS origin in `functions/api/now-playing.ts` if needed

## Deployment

### Cloudflare Pages

1. Connect repository to Cloudflare Pages
2. Build command: `npm run build`
3. Build output directory: `_site`
4. Set environment variables in Pages dashboard
5. Set secrets using `wrangler secret put`

### wrangler.toml Configuration

The `wrangler.toml` defines:

- KV namespace bindings for comments
- Environment variables per environment (production, preview)
- Pages build output directory

## API Endpoints

### GET /api/now-playing

Returns currently playing track from Last.fm.

**Response (playing):**

```json
{
  "playing": true,
  "name": "Track Name",
  "artist": "Artist Name",
  "album": "Album Name",
  "url": "https://www.last.fm/music/Artist/_/Track"
}
```

**Response (not playing):**

```json
{
  "playing": false,
  "name": "",
  "artist": "",
  "album": "",
  "url": ""
}
```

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
