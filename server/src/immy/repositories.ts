import { ImmyDatabaseRepository } from 'src/immy/immy-database.repository.js';
import { SmartAlbumRepository } from 'src/immy/smart-album.repository.js';

/** Immy's repositories, added to Immich's own in src/repositories/index.ts. Kept apart from index.ts, whose services
import Immich's, so the two lists don't import each other. */
export const immyRepositories = [ImmyDatabaseRepository, SmartAlbumRepository];
