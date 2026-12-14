import type { Migration } from 'kysely/migration';
import * as smartAlbums from 'src/immy/migrations/0001-smart-albums.js';

/**
Our tables' migrations, run in this order after Immich's own and recorded in `immy_migrations`, apart from Immich's
list: Immich won't start if a migration sorts before one it has already run, which merging a later release could
otherwise cause. Only ever append.
*/
export const immyMigrations: Record<string, Migration> = {
  '0001-smart-albums': smartAlbums,
};
