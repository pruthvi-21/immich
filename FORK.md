# Immy's Immich

This fork is Immich plus the server features that [Immy](https://github.com/pruthvi-21/immy), the Android app, needs. It's
a released version of Immich with our features on top, kept apart from Immich's own code so that each new release
merges in cheaply.

## Branches

| Branch            | What it is                                                                                         |
| ----------------- | -------------------------------------------------------------------------------------------------- |
| `main`            | The Immich release `immy` is built on, untouched (now `v3.4.1`). Never press GitHub's "Sync fork". |
| `immy`            | The default branch and what runs: an Immich release plus our features.                             |
| `feat/…`, `fix/…` | One per piece of work, from `immy`, merged back into it when done and tested.                      |

## Updating to a new Immich release

Merge Immich's **release tags**, never the tip of Immich's `main`: between releases it carries unreleased code and database
migrations that aren't finished.

```bash
git fetch upstream tag v3.6.0 --no-tags   # upstream = https://github.com/immich-app/immich.git
git switch immy
git merge v3.6.0
```

Then move `main` to the same release, so `main` compared with `immy` shows only our commits:

```bash
git branch -f main v3.6.0
git push --force-with-lease origin main
```

Then go through [Immich files we touch](#immich-files-we-touch) for clashes, run the tests, try the build on the trial
copy, and deploy. Aim for every couple of months, and sooner for a security fix.

## Where our code lives

- **Our own folder:** `server/src/immy/`, with our services, endpoints, tables, migrations' tables and tests.
- **Immich's files get hooks only:** the least change that calls into our folder. Every one is listed below, with why.
- **Tables start with `immy_`, with migrations of our own** in `server/src/immy/migrations/`, run after Immich's and
  recorded in `immy_migrations`. Not in Immich's folder: Immich won't start if a migration sorts before one it has
  already run, and merging a later release would bring migrations dated before ours.
- **Endpoints live under `/api/immy/`**, so a future Immich endpoint can't clash with ours. Immich's own responses get
  only small additions, such as whether an album is smart.
- **Immich's own mobile app (`mobile/`) is never changed.** The app side of our features lives only in Immy, its own
  repo (pruthvi-21/immy). `mobile/` and its generated client take Immich's changes at each merge, nothing more.
- **The web's look goes in Custom CSS, not code:** `immy/custom.css` makes the web boxy like Immy. It is pasted into
  Administration > Settings > Theme Settings > Custom CSS, which the server sends to every page, so Immich's web
  code stays as it is. Change the file first, then paste it again.
- **Going back to plain Immich** must stay possible: drop the `immy_` tables and swap the image back. Our features
  leave Immich's own data in a state plain Immich understands.

## Tools

Immich's repository pins its tools with [mise](https://mise.jdx.dev): `mise install` fetches the right Node and pnpm
into mise's own folder. Then, once:

```bash
pnpm install --frozen-lockfile --filter immich...
pnpm --filter @immich/sdk --filter @immich/plugin-sdk build
```

Set `MISE_LOCKFILE=false` (or `lockfile = false` in mise's settings) so mise doesn't rewrite `mise.lock`.

After changing an endpoint or response, regenerate the API description and the TypeScript client:

```bash
cd server && pnpm build && node ./dist/bin/sync-open-api.js && cd ..
oazapfts --optimistic --argumentStyle=object --useEnumType --allSchemas \
  open-api/immich-openapi-specs.json packages/sdk/src/fetch-client.ts
```

The Dart client for Immich's own mobile app isn't regenerated: that app doesn't use our endpoints.

## Plain Immich keeps working with Immy

`GET /api/immy/features` lists the features this server has, for example `["smart-albums"]`. Immy shows a feature only
when its server lists it, and on plain Immich, where the endpoint doesn't exist, behaves as it always has.

## Testing

1. **Unit tests:** `pnpm --filter immich test`. Ours sit beside our code in `server/src/immy/`.
2. **Medium tests**, against a real Postgres in Docker: `pnpm --filter immich test:medium`. Ours are in
   `server/test/medium/specs/immy/`.
3. **The trial copy:** a second Immich stack on port 2285, kept outside this repository beside the real one
   (`~/Docker/immich-trial`). It has its own copy of the real database, which `refresh.sh` replaces with a fresh one,
   and sees the real photos read-only. It has no machine learning. Every build runs there before it reaches the real
   library: set `TRIAL_IMAGE` in its `.env`, then `docker compose up -d`.

## Building and deploying

Images are built on the Mac, never by GitHub Actions: this fork is public, and so would its images be.

- `immy/build-image.sh <n>` builds `immy-server:v<Immich's version>-immy.<n>`, e.g. `v3.4.1-immy.1`. A build
  with uncommitted changes gets `-dirty` on its tag and is for the trial copy only.
- Only the server image is ours; the machine-learning image stays Immich's.
- Each deploy: back up the database, set the new tag in the compose file, restart. To go back, set the previous tag,
  and restore the backup if a migration ran.

## Each feature

1. A short design note, with a mockup if it has screens.
2. Server: tables, logic, endpoints, tests.
3. The API description regenerated.
4. Immy's screens.
5. The trial copy, then the real server.
6. Web screens only when wanted: Immy comes first.

## Features

| Feature                                                                                                  | Status                      |
| -------------------------------------------------------------------------------------------------------- | --------------------------- |
| `GET /api/immy/features`: which of these the server has                                                  | Done                        |
| [Smart albums](immy/smart-albums.md): albums kept matching a saved search, no adding or removing by hand | Server, Immy app, web marks |

## Immich files we touch

| File                                                                                                           | Why                                                                                                                            |
| -------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `server/src/controllers/index.ts`                                                                              | Adds `immyControllers` from `src/immy/index.ts` to Immich's controllers.                                                       |
| `server/src/services/index.ts`                                                                                 | Adds `immyServices`, which is also where events and jobs find their handlers.                                                  |
| `server/src/repositories/index.ts`                                                                             | Adds `immyRepositories` from `src/immy/repositories.ts`.                                                                       |
| `server/src/enum.ts`                                                                                           | `ApiTag.Immy`; `JobName.ImmySmartAlbumSync`; `DatabaseLock.ImmyMigrations` and `ImmySmartAlbumSync`.                           |
| `server/src/constants.ts`                                                                                      | The description of `ApiTag.Immy`.                                                                                              |
| `server/src/types.ts`                                                                                          | The `ImmySmartAlbumSync` job's item.                                                                                           |
| `server/src/repositories/job.repository.ts`                                                                    | The sync job's 5 s delay and deduplication.                                                                                    |
| `server/src/repositories/event.repository.ts`                                                                  | The `ImmyAssetsUpdate` signal.                                                                                                 |
| `server/src/repositories/database.repository.ts`                                                               | `immy_` tables left out of Immich's schema check.                                                                              |
| `server/src/services/asset.service.ts`                                                                         | Emits `ImmyAssetsUpdate` when photos are edited (favourite, archive and so on).                                                |
| `server/src/services/album.service.ts`                                                                         | Refuses adding and removing photos by hand in smart albums, through `src/immy/smart-album.guard.ts`; sets `isSmart` on albums. |
| `server/test/medium/specs/services/asset.service.spec.ts`                                                      | Its mocked events answer `ImmyAssetsUpdate`.                                                                                   |
| `server/src/dtos/album.dto.ts`                                                                                 | `isSmart` on `AlbumResponseDto`.                                                                                               |
| `i18n/en.json`                                                                                                 | `smart_album_filled_by_rules`, English only; other languages fall back to it.                                                  |
| `web/src/lib/components/album-page/AlbumCard.svelte`, `AlbumsTableRow.svelte`                                  | The gear on smart albums.                                                                                                      |
| `web/src/routes/(user)/albums/[albumId=id]/[[photos=photos]]/[[assetId=id]]/AlbumTitle.svelte`, `+page.svelte` | The gear beside a smart album's title.                                                                                         |
| `web/src/lib/modals/AlbumPickerModal.svelte`                                                                   | Leaves smart albums out of "Add to album" and the workflow album picker.                                                       |
| `web/src/app.html`                                                                                             | Immy's pinwheel on the loading screen, in place of Immich's inline logo.                                                       |
| `web/src/routes/+layout.svelte`                                                                                | Sets Immy's logo (`web/src/lib/immy/logo/`) through `@immich/ui`'s `logoManager`.                                              |
| `web/static/favicon.ico`, `icon.svg`, `apple-icon-180.png`, `manifest-icon-*.maskable.png`                     | Immy's pinwheel as the tab and home-screen icons; replaced files, keep ours on a merge.                                        |
| `web/src/routes/(user)/albums/page.spec.ts`, `…/[albumId=id]/…/page.spec.ts`                                   | Tests for the gear, at the end of each file.                                                                                   |
| `open-api/immich-openapi-specs.json`, `packages/sdk/src/fetch-client.ts`                                       | Generated: regenerate after a merge, don't merge by hand.                                                                      |
