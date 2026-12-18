# TripPlan frontend

React and JavaScript implementation of the Vietnamese TripPlan interface.

## Run locally

Use Node.js 22.12 or newer and run these commands from `frontend/`.

```sh
npm ci
npm run dev
npm test
npm run build
```

The default build runs in **local demo mode**. Open the sample trip as a guest to try read-only sharing. Sign in with `demo@tripplan.example` to edit the sample as its owner, or `member@tripplan.example` to try the member view. Demo identity is stored per tab. Trips and attachments persist in IndexedDB on the current browser and origin, so demo links work between tabs that share that browser storage.

## Connect to the trip service

For local integration, follow the [backend setup](../backend/README.md), then copy `.env.example` to `.env.local` in `frontend/` and fill in the local Supabase publishable (or anon) key. Start the backend and run `npm run dev` from `frontend/`. Restart Vite after changing environment variables. Without `VITE_API_BASE_URL`, the app uses the existing IndexedDB demo instead.

The example uses `/api`: Vite forwards those requests to `http://127.0.0.1:8000` during development. Set `TRIPPLAN_BACKEND_URL` in `.env.local` if the backend listens elsewhere. The proxy is for the Vite development server only; a production host must forward `/api` to the backend with that prefix removed, or set `VITE_API_BASE_URL` to the backend's externally reachable URL before building.

The browser variables are:

| Variable | Value |
| --- | --- |
| `VITE_API_BASE_URL` | FastAPI base URL or path, such as `/api` behind the development proxy |
| `VITE_SUPABASE_URL` | Supabase project URL |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Supabase browser publishable key |

The checked-in local Supabase configuration allows callbacks to Vite on `localhost:5173` and `127.0.0.1:5173`; restart the local Supabase services for configuration changes to take effect. For any other app origin, add an appropriate Auth redirect URL. Local Supabase captures sign-in emails in Inbucket (normally `http://127.0.0.1:54324`). Database credentials and privileged Storage keys belong in the backend. The browser must be able to reach the Supabase URL; `127.0.0.1` on a phone refers to the phone itself.

The [frontend adapter](src/service.js) calls the FastAPI trip, membership, share and private-image endpoints. Trip responses use `{ trip, role }` with `owner`, `editor`, or `viewer`. The client sends a Supabase access token for authenticated requests, an optional `X-Trip-View-Key` for viewer links, and an `If-Match` revision on edits and trip deletion. The backend validates credentials and membership, and rejects stale edits. Image uploads use the same API base as the other requests.

## Expenses and Itinerary UI pilot

Expenses/Settlement and Itinerary share [workspace heading and action components](src/components/WorkspaceActions.jsx). The pilot uses shadcn/ui New York v4 Button, Field and Input, plus the Field's Label and Separator dependencies. They are copied into [src/components/ui](src/components/ui) under the included [MIT license](src/components/ui/LICENSE.shadcn.md), with local imports and only the individual Radix dependencies used by the pilot. The modal lifecycle still uses the application's native dialog, and the segmented view preserves its existing button semantics.

For updates, review the [official shadcn registry](https://ui.shadcn.com/docs/registry) in a scratch directory and diff the component against the checked-in copy before replacing it. Preserve local paths, the individual Radix package imports, and the existing adapters. Do not run an initializing scaffold over this project. [design-system.css](src/design-system.css) maps Tailwind theme tokens to TripPlan values and deliberately only imports theme/utilities, not the global Preflight reset; adding Preflight would affect untouched screens.

To run the rendered layout regression, install Playwright's Chromium with `npx playwright install chromium` or set `TRIPPLAN_CHROMIUM_PATH` to an existing executable, then run `node --test src/workspace-layout.test.js`. The browser test checks 360 and 390 CSS-pixel touch viewports plus 1280 × 720 desktop. Set `TRIPPLAN_SCREENSHOT_DIR` to a writable directory outside the repo to save screenshots. These tests use the demo fixture; real FastAPI integration is a separate test.
