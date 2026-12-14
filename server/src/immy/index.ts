import { ImmyFeaturesController } from 'src/immy/features.controller.js';
import { ImmyDatabaseService } from 'src/immy/immy-database.service.js';
import { SmartAlbumController } from 'src/immy/smart-album.controller.js';
import { SmartAlbumService } from 'src/immy/smart-album.service.js';

/** Immy's controllers, added to Immich's own in src/controllers/index.ts. */
export const immyControllers = [ImmyFeaturesController, SmartAlbumController];

/** Immy's services, added to Immich's own in src/services/index.ts, which is where events and jobs find them. */
export const immyServices = [ImmyDatabaseService, SmartAlbumService];
