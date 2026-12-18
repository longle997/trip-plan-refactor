# TripPlan project instructions

- The application is in `frontend/` and uses React, Vite, JavaScript and Node's test runner. For frontend changes, run the appropriate checks from `frontend/`, typically `npm test` and `npm run build`.
- Demo trips and uploads use browser IndexedDB. The configured HTTP/Supabase backend is a planned integration; verify its actual contracts before depending on it.
- Preserve existing uncommitted and untracked work. Treat `.ai-sdlc/context/` as a navigation aid that may be stale; check live source.
- Keep credentials and privileged keys out of frontend code. Preserve access controls, share-link behavior and trip data when changing the service.
- Use `$sdlc-work` explicitly when the user requests the SDLC coordinator; do not force the full workflow on ordinary tasks. The project-local workflow and role references live under `.agents/skills/sdlc-work/`.
