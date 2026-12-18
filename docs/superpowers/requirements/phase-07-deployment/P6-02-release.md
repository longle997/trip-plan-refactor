# P6-02 — Release the verified trip planner

**Phase:** Deployment  
**Business outcome:** Travelers can use the reviewed first version at its production URL.

## Requirements

- Release the application state that passed Phase 5 integration journeys and access checks.
- Make the production URL available from the public entry experience.
- Deploy the React frontend and FastAPI backend on Vercel. Use Supabase for Postgres, Auth, and private storage for bill images and hotel photos.
- Allow guests and signed-in nonmembers to view a trip through its read-only share link. Require sign-in to create a trip and signed-in trip membership to edit or vote. Check membership in FastAPI on every edit and vote.
- Allow the trip owner to manage membership and the read-only link. If link rotation is offered, use it to revoke the previous read-only URL. Revoke edit and voting access by removing the member.
- Keep AI planning, reservations, offline editing, and expense settlement outside the first release.

## Hosting budget for 100 users

Planning estimate as of December 4, 2026. Assumes 100 monthly active users, one Vercel deploying seat, one production Supabase project, and modest image traffic within the included quotas. Amounts are in USD before taxes and usage overages.

| Launch configuration | Vercel | Supabase | Monthly base cost |
| --- | --- | --- | ---: |
| Personal, non-commercial pilot | Hobby | Free | $0 |
| Low-cost launch | Pro | Free | $20 |
| Recommended production baseline | Pro | Pro | **$45** |

- Vercel Pro costs $20 per month with one deploying seat and $20 in included usage credit. The same team can host the frontend and backend projects. Hobby is limited to personal, non-commercial use. [Vercel Pro](https://vercel.com/docs/plans/pro-plan) · [Vercel Hobby](https://vercel.com/docs/plans/hobby)
- Supabase Pro starts at $25 per month for the first project and includes daily database backups. Supabase Free includes 50,000 monthly active Auth users, 1 GB of file storage, and 5 GB of uncached monthly egress. Free projects can pause after a week of inactivity. Track image storage and download traffic from both guests and members. [Supabase pricing](https://supabase.com/pricing) · [Supabase egress](https://supabase.com/kb/faqs/platform/egress-cost)
- For email sign-in or invitations, configure custom SMTP. Resend Free includes 3,000 emails per month and 100 per day. Budget separately for a domain if needed. Cloudflare lists a standard `.com` at $11.17 per year. [Supabase SMTP](https://supabase.com/docs/guides/auth/auth-smtp) · [Resend pricing](https://resend.com/pricing) · [Cloudflare domain pricing](https://pricing.registrar.cloudflare.com/?q=com)

## Acceptance criteria

- Anonymous visitors can reach the production home and view a trip from a valid read-only link in another browser.
- Signed-in trip members can edit and vote. Guests, signed-in nonmembers, and removed members cannot edit or vote, including through direct API requests.
- Edits and votes persist across sessions. If link rotation is offered, the old read-only link stops working while trip data and member access are preserved.
- The release record includes the deployed version, date, public URL, chosen hosting plans, and monthly base cost.
