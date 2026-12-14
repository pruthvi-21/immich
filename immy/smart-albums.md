# Smart albums

A smart album is an ordinary Immich album that keeps itself matching a saved search. Because its photos really are in
the album, everything Immich does with albums keeps working: sharing, shared links, the timeline, the web app and
Immich's own mobile app. Turning one back into an ordinary album leaves its photos where they are.

## Rules

A smart album's rules are an Immich `SearchFilter`, the filter Immich's own search takes: people, tags, dates, places,
camera, lens, favourite, rating, type, file name, text in photos and more, all combined with "and", plus `or` for
"any of" groups. Immich's search code finds the matching photos, so there's no rule language of ours.

What a smart album can hold, whatever its rules say:

- only its owner's photos, not partners' or shared ones;
- nothing in the trash;
- only photos in the timeline or the archive: never locked or hidden ones, such as the video half of a live photo.

Rules may not use `albumIds` or `hasAlbums` (an album that fills itself from albums could feed itself and never
settle), nor `id`, `checksum`, `trashedAt` or `encodedVideoPath`, which make no sense for an album.

## Keeping them up to date

A background job, `ImmySmartAlbumSync`, brings every smart album in line with its rules: it adds the photos that match
and aren't there, and removes the ones that are there and don't. It runs about 5 seconds after any of:

- an upload's metadata being read, or a photo's date, place, description or rating being changed, all of which make
  Immich read the photo's metadata again (`AssetMetadataExtracted`);
- a favourite, archive or other change to photos (`ImmyAssetsUpdate`, a signal of ours);
- tags added or removed;
- photos trashed, restored, deleted, hidden or shown;
- a face being matched to a person (a `FacialRecognition` job finishing);
- rules being created or changed;

and every 30 minutes, and when the server starts, to catch anything else, such as people being merged.

Repeated signals within those 5 seconds become one sync. A signal arriving while a sync runs queues one more after it,
so nothing is missed. Syncs never run two at a time. The album's members are told to refresh, but no one is emailed.

## Adding and removing by hand

Refused for smart albums, in Immich's own album endpoints, so the web app, Immich's mobile app and Immy all get the same
answer: `400 Smart albums are filled by their rules`. Everything else about the album works as usual: renaming, the
description, the cover, sharing, deleting it.

## Storage

One table of our own, `immy_smart_album`, one row per smart album, deleted with its album:

| Column      | What it holds                                                       |
| ----------- | ------------------------------------------------------------------- |
| `albumId`   | The album, and the row's key.                                       |
| `filter`    | The rules, as JSON.                                                 |
| `createdAt` | When it became smart.                                               |
| `updatedAt` | When its rules last changed.                                        |
| `syncedAt`  | When a sync last brought it in line with its rules, if one has yet. |
| `syncError` | Why the last sync failed, if it did.                                |

Our tables have their own migrations, in `server/src/immy/migrations/`, run after Immich's and recorded in their own
table, `immy_migrations`. Immich refuses to start if a migration sorts before one it has already run, which would
happen if ours sat in its list and a later Immich release brought migrations dated earlier.

## Endpoints

All under `/api/immy/smart-albums`. Changing a smart album's rules is for its owner only.

| Endpoint            | What it does                                                                                    |
| ------------------- | ----------------------------------------------------------------------------------------------- |
| `GET /`             | The caller's smart albums: album, rules, last sync and any error.                               |
| `POST /`            | Creates an album from a name and rules, fills it, and returns it.                               |
| `POST /preview`     | How many photos some rules would match, without saving anything.                                |
| `GET /{albumId}`    | One smart album.                                                                                |
| `PUT /{albumId}`    | New rules, or makes an existing ordinary album smart. Its photos are brought in line with them. |
| `DELETE /{albumId}` | Turns it back into an ordinary album; its photos stay.                                          |

`GET /api/immy/features` lists `smart-albums`.

## Not yet

- Screens in Immich's web app: smart albums are made in Immy for now.
- Folders of smart albums.
