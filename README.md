# State 565 Migration Portal — Frontend

**A smoother move to State 565 starts here.** This React app brings together migration applications, community tools, leadership workflows, and a little zombie-survival fun.

<p align="center">
  📝 Migration portal &nbsp;·&nbsp; 🗺️ Leadership tools &nbsp;·&nbsp; 🧟 565 Survival
</p>

<p align="center">
  <a href="#whats-inside">Explore</a> &nbsp;·&nbsp;
  <a href="#run-locally">Run locally</a> &nbsp;·&nbsp;
  <a href="#developer-commands">Commands</a>
</p>

## What’s inside

- **Migration applications:** a guided application flow for individual and group requests, alliance preferences, and application tracking.
- **Leadership workspace:** application review, alliance and tier-threshold management, and interactive map tools.
- **565 Survival:** a browser-based 3D game with Survival and Siege modes, player accounts, progression, and leaderboards.
- **Screenshot assistance:** OCR runs in the browser to help prefill player details; reviewed form fields are sent to the API, not the screenshot or OCR output.
- **Localization and accessibility-minded UI:** translated interface support, responsive controls, and reusable UI components.

## Stack

- React 19, TypeScript, and Vite 7
- Tailwind CSS 4 and Radix UI components
- Wouter routing and TanStack Query
- Three.js game rendering
- Vitest and Testing Library

## 🧭 From browser to backend

```mermaid
flowchart LR
  Visitor["Players & leaders"] --> Frontend["React + Vite"]
  Frontend --> Pages["Applications · Map · Game"]
  Pages -->|/api requests| API["State 565 API"]
  Frontend -->|local parsing| OCR["Browser OCR"]
  Frontend --> Music["Local game soundtrack"]
```

## Run locally

Use a recent Node.js LTS release and pnpm. From this directory:

```powershell
pnpm install
Copy-Item .env.example .env
```

> **Full-stack tip:** Start the API in a separate terminal by following [`../api-server/README.md`](../api-server/README.md), then point this app at it with `API_SERVER_URL`.

Set the frontend’s API proxy target in `.env`:

```dotenv
API_SERVER_URL=http://127.0.0.1:5000
```

Start Vite:

```powershell
pnpm dev
```

Open the local URL printed by Vite (by default, `http://localhost:5173`). Requests to `/api/*` are proxied to `API_SERVER_URL`; if it is not set, Vite targets `http://127.0.0.1:5000`.

The frontend `.env.example` also includes optional hosted audio settings:

| Variable | Purpose |
| --- | --- |
| `API_SERVER_URL` | Backend target for the Vite `/api` proxy. |
| `VITE_GAME_AUDIO_BASE_URL` | Hosted base URL for game music outside local development. |
| `VITE_GAME_MUSIC_TRACKS` | Optional comma-separated music URL override. |

During local Vite development, game music is served from the neighboring `artifacts/lofi/` folder.

## Routes

| Route | Page |
| --- | --- |
| `/` | Welcome page |
| `/about` | About State 565 |
| `/apply` | Multi-step migration application |
| `/track` and `/track/:id` | Application tracking |
| `/map` | Public map |
| `/leadership` | Leadership sign-in |
| `/leadership/dashboard` | Leadership dashboard |
| `/leadership/map` | Interactive map tools |
| `/game` | 565 Survival |

The app also supports `/status/*`, `/admin/*`, and application submission routes. Leadership route visibility is for navigation only; authorization is enforced by the API.

## Developer commands

Run from this directory:

| Command | Purpose |
| --- | --- |
| `pnpm dev` | Start the Vite development server. |
| `pnpm build` | Create the production build in `dist/public/`. |
| `pnpm serve` | Preview the production build locally. |
| `pnpm typecheck` | Type-check without emitting files. |
| `pnpm test` | Run the frontend Vitest suite. |
| `pnpm siege:optimize-assets` | Optimize Siege assets and generate the impostor atlas. |
| `pnpm siege:check-asset-budgets` | Check configured Siege asset budgets. |

## Code map

```text
src/
├── pages/       Route-level pages and application wizard
├── components/  Shared UI, leadership, and game components
├── game/        Game engine, rendering, audio, and Siege systems
├── lib/         API client, OCR, map, validation, and app utilities
├── hooks/       Shared React hooks
└── i18n/        Localization setup
tests/
└── frontend/    UI, application, game, and utility tests
```

For backend endpoints, server configuration, and local API setup, see [`../api-server/README.md`](../api-server/README.md). For database migrations and Supabase project setup, see [`../../supabase/README.md`](../../supabase/README.md).
