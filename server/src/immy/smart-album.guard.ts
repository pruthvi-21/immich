import { BadRequestException } from '@nestjs/common';
import type { SmartAlbumRepository } from 'src/immy/smart-album.repository.js';

export const SMART_ALBUM_BY_HAND_ERROR = 'Smart albums are filled by their rules';

/**
Refuses adding or removing photos by hand in smart albums. Called from Immich's AlbumService, which only has the
repository inside the running server: in Immich's own unit tests it's missing, and nothing is refused.
*/
export const refuseSmartAlbums = async (repository: SmartAlbumRepository | undefined, albumIds: string[]) => {
  const smart = await repository?.getSmartAlbumIds(albumIds);
  if (smart && smart.size > 0) {
    throw new BadRequestException(SMART_ALBUM_BY_HAND_ERROR);
  }
};

/** These albums, less the smart ones, for adding photos to several albums at once. */
export const withoutSmartAlbums = async (repository: SmartAlbumRepository | undefined, albumIds: Set<string>) => {
  const smart = await repository?.getSmartAlbumIds([...albumIds]);
  return smart ? albumIds.difference(smart) : albumIds;
};
