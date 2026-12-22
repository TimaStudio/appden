# Firebase + R2 Context

Snapshot date: 2026-11-25. Replaces the old Supabase context (Supabase was removed on this date).

## Services

- Firebase project `appdenski`: Authentication (email/password + Google) and Cloud Firestore
  `(default)` in `eur3`. App Hosting requires the Blaze (pay-as-you-go) plan; usage is meant to stay
  inside the free quotas, so avoid Cloud Functions and other paid services.
- Cloudflare R2 bucket `appden-media` behind the Worker `appden-storage`
  (`https://appden-storage.albertomanana150307.workers.dev`, code in `r2-worker/`).
- Frontend on Firebase App Hosting (backend `appden`, repo TimaStudio/appden): every push to `main`
  runs `npm run build` and starts `node server.mjs` (static server for `dist/`, see `apphosting.yaml`).
  URLs: https://appdenski.tmst.es and https://appden--appdenski.europe-west4.hosted.app.
  App Hosting needs the container to listen on `$PORT`: never remove `server.mjs`.

## Data model

- Flat collections with the field names of `src/types` (see `docs/MIGRACION_FIREBASE.md`).
- Membership: `group_members/{groupId}_{userId}` plus `groups/{id}.member_ids`. Both must be kept in
  sync (services write them in one batch).
- Every group-scoped document has `group_id`, and every query on those collections must filter by
  `group_id`: Firestore rules are not filters, an unscoped query is rejected.
- Deterministic ids where uniqueness matters: `favorites/{uid}_{songId}`,
  `friend_requests/{from}_{to}`, `friendships/{a}_{b}` (a < b), `group_invitations/{groupId}_{uid}`,
  `playlist_songs/{playlistId}_{songId}`, `song_likes/{songId}_{uid}`.
- Song credits and co-owners live inside the song document; `editor_ids` drives edit permissions.
- What SQL triggers used to do (notifications, activity, album rows) is done by the client that acts;
  rules require `actor_id == auth.uid` on notifications.

## Security rules

- `firestore.rules`, deployed with `npm run firebase:rules` (also deploys `firestore.indexes.json`).
- Reads by id of a missing document are allowed (`resource == null`) so "does it exist?" checks work.
- App admins: `admins/{uid}` documents, managed from the Firebase console. Admins approve
  `account_requests` (new accounts start with `profiles.is_approved == false`).

## Storage (R2 Worker)

- Keys are `<bucket>/<path>` (buckets: avatars, covers, songs, files, reports).
- `songs`, `covers` and `files` paths start with the group id: the Worker checks membership by reading
  `group_members/{groupId}_{uid}` through the Firestore REST API with the user's own ID token.
- Uploads must contain the uploader's uid in the path; signed GET URLs change once a day.
- Deploy with `npm run storage:deploy`; secret `SIGNING_SECRET` via `wrangler secret put`.
- New site domains go in `ALLOWED_ORIGINS` (`r2-worker/wrangler.toml`) and in Firebase Auth
  authorized domains.

## Reads, images, push and usage (2026-12-22)

- Reading documents by id: use `getEachById` (`src/lib/firebase/db.ts`). A `documentId() in [...]`
  query is rejected by the rules with more than about 11 ids or with one deleted id (this showed
  favourites and playlists as empty).
- `queryDocs` reads from the server: offline it throws instead of returning an empty list.
- Account ids are Firebase uids or (migrated accounts) UUIDs: never validate them as UUID.
- Covers: originals plus `<key>.w160|480|1024` WebP variants; the Worker serves them with `&w=` and
  falls back to the original. Existing covers: `scripts/backfill-covers.mjs`.
- Push: subscriptions live in R2 under `_push/`, dedupe markers under `_sent/` (never signed). The
  client calls `POST /push/notify` with a document id; the Worker builds recipients and text from that
  document. Keys: `npm run push:setup` once (changing them drops every subscription).
- `GET /usage` returns the real bucket size; the database size in the app is an estimate.
- Songs are only visible inside a group: new approved accounts must be added to one (admin screen).
- Local test: `VITE_EMULATOR_HOST` (auth 9099, Firestore 8399), dev server only.

## Free-tier limits

Firestore Spark: 50,000 reads and 20,000 writes per day; when exceeded, requests fail until the next
day. Keep React Query `staleTime` high, use `limit()` on growing lists and avoid realtime listeners.

## Data history

The 2026-11-17 Supabase backup was imported (users with their bcrypt passwords, groups, friends,
debts, posts, reports, debt/friend notifications). Songs, lyrics, playlists, favorites and every
stored file were lost with Supabase Storage and were not imported.
