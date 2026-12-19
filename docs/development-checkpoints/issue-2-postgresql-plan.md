# Issue #2: PostgreSQL persistence

The GitHub test repo deliberately cleared main. Restore the delivered Trip Actions rewrite archive unmodified as the branch baseline; exclude generated screenshot evidence. Keep the original repo and all live data untouched.

1. Add an explicit versioned migration command with status and surgical rollback against an empty, dedicated database. The app must not migrate on startup or silently fall back to SQLite. Keep the old SQLite file unchanged; no demo data import.
2. Replace SQLite repositories for trips, activities, demo sessions, and links. Preserve HTTP routes and layout. Use a per-trip revision, consistent detail snapshots, and one transaction per mutation. Require the revision seen by the editor or Excel Replace preview; report HTTP 409 rather than overwrite. Append never deletes.
3. Test a four-day trip across real service restarts and simultaneous writes against a disposable PostgreSQL instance. Check clean/up/down/up migrations, existing backend and frontend checks, and desktop/mobile smoke if available. Publish to a dedicated branch/PR, not main.
