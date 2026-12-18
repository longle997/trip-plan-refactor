# P6-01 — Prepare the production environment and public access

**Phase:** Deployment  
**Business outcome:** The production service is ready to host a public interface and private-by-link trip data.

## Requirements

- Configure the Site for anonymous visitors, as required for share-link use.
- Connect the production service to its D1 database and apply the approved schema.
- Ensure production uses secure token generation and hash validation for each trip request.
- Keep secrets out of public client assets, logs, and analytics.
- Confirm the intended production URL and the boundary between public Site access and trip-scoped data access.

## Acceptance criteria

- A production readiness review confirms anonymous visitors can reach the app without enabling public trip listing.
- A valid trip link works against production storage; a request without a valid token receives no trip content.
- Production schema is current and trip data survives a service restart or new session.
- The public URL and essential environment configuration are recorded for the release ticket.
