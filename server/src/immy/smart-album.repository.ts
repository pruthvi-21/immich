import { Injectable } from '@nestjs/common';
import { Kysely, sql, type Generated, type Selectable } from 'kysely';
import { InjectKysely } from 'nestjs-kysely';
import type { SearchFilter } from 'src/dtos/search.dto.js';
import { AlbumUserRole, AssetVisibility } from 'src/enum.js';
import { DB } from 'src/schema/index.js';
import { searchAssetBuilder } from 'src/utils/database.js';

export interface ImmySmartAlbumTable {
  albumId: string;
  filter: SearchFilter;
  createdAt: Generated<Date>;
  updatedAt: Generated<Date>;
  syncedAt: Date | null;
  syncError: string | null;
}

interface ImmyDB extends DB {
  immy_smart_album: ImmySmartAlbumTable;
}

export type SmartAlbum = Selectable<ImmySmartAlbumTable> & { albumName: string; ownerId: string };

/** Never a user: keeps locked photos out of a smart album's search, whoever owns it. */
const NO_LOCKED_OWNER = '00000000-0000-0000-0000-000000000000';

@Injectable()
export class SmartAlbumRepository {
  private db: Kysely<ImmyDB>;

  constructor(@InjectKysely() db: Kysely<DB>) {
    this.db = db as unknown as Kysely<ImmyDB>;
  }

  private select() {
    return this.db
      .selectFrom('immy_smart_album')
      .innerJoin('album', (join) =>
        join.onRef('album.id', '=', 'immy_smart_album.albumId').on('album.deletedAt', 'is', null),
      )
      .innerJoin('album_user', (join) =>
        join.onRef('album_user.albumId', '=', 'album.id').on('album_user.role', '=', AlbumUserRole.Owner),
      )
      .selectAll('immy_smart_album')
      .select(['album.albumName', 'album_user.userId as ownerId']);
  }

  /** Every smart album of every user. */
  getAll(): Promise<SmartAlbum[]> {
    return this.select().orderBy('immy_smart_album.createdAt').execute();
  }

  getByOwner(ownerId: string): Promise<SmartAlbum[]> {
    return this.select().where('album_user.userId', '=', ownerId).orderBy('album.albumName').execute();
  }

  get(albumId: string): Promise<SmartAlbum | undefined> {
    return this.select().where('immy_smart_album.albumId', '=', albumId).executeTakeFirst();
  }

  /** Which of these albums are smart. */
  async getSmartAlbumIds(albumIds: string[]): Promise<Set<string>> {
    if (albumIds.length === 0) {
      return new Set();
    }
    const rows = await this.db
      .selectFrom('immy_smart_album')
      .select('albumId')
      .where('albumId', 'in', albumIds)
      .execute();
    return new Set(rows.map(({ albumId }) => albumId));
  }

  /** Makes an album smart with these rules, or gives a smart album new ones. */
  async upsert(albumId: string, filter: SearchFilter): Promise<void> {
    // The database driver turns the object into JSON itself.
    await this.db
      .insertInto('immy_smart_album')
      .values({ albumId, filter })
      .onConflict((oc) => oc.column('albumId').doUpdateSet({ filter, updatedAt: sql`now()`, syncError: null }))
      .execute();
  }

  async delete(albumId: string): Promise<void> {
    await this.db.deleteFrom('immy_smart_album').where('albumId', '=', albumId).execute();
  }

  async setSynced(albumId: string, syncedAt: Date): Promise<void> {
    await this.db
      .updateTable('immy_smart_album')
      .set({ syncedAt, syncError: null })
      .where('albumId', '=', albumId)
      .execute();
  }

  async setSyncError(albumId: string, syncError: string): Promise<void> {
    await this.db.updateTable('immy_smart_album').set({ syncError }).where('albumId', '=', albumId).execute();
  }

  /**
  What a smart album with these rules may hold: its owner's own photos, out of the trash, in the timeline or the
  archive, that match the rules.
  */
  private matching(ownerId: string, filter: SearchFilter) {
    return searchAssetBuilder(this.db, { filter }, { userIds: [ownerId], lockedOwnerId: NO_LOCKED_OWNER })
      .where('asset.deletedAt', 'is', null)
      .where('asset.visibility', 'in', [AssetVisibility.Timeline, AssetVisibility.Archive]);
  }

  async getMatchingAssetIds(ownerId: string, filter: SearchFilter): Promise<string[]> {
    const rows = await this.matching(ownerId, filter).select('asset.id').execute();
    return rows.map(({ id }) => id);
  }

  async countMatching(ownerId: string, filter: SearchFilter): Promise<number> {
    const { count } = await this.matching(ownerId, filter)
      .select((eb) => eb.fn.countAll<number>().as('count'))
      .executeTakeFirstOrThrow();
    return Number(count);
  }

  async getAlbumAssetIds(albumId: string): Promise<string[]> {
    const rows = await this.db.selectFrom('album_asset').select('assetId').where('albumId', '=', albumId).execute();
    return rows.map(({ assetId }) => assetId);
  }
}
