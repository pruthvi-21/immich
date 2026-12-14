import { Kysely } from 'kysely';
import { AlbumUserRole, AssetVisibility } from 'src/enum.js';
import { ImmyDatabaseRepository } from 'src/immy/immy-database.repository.js';
import { SMART_ALBUM_BY_HAND_ERROR } from 'src/immy/smart-album.guard.js';
import { SmartAlbumRepository } from 'src/immy/smart-album.repository.js';
import { SmartAlbumService } from 'src/immy/smart-album.service.js';
import { AccessRepository } from 'src/repositories/access.repository.js';
import { AlbumRepository } from 'src/repositories/album.repository.js';
import { DatabaseRepository } from 'src/repositories/database.repository.js';
import { EventRepository } from 'src/repositories/event.repository.js';
import { JobRepository } from 'src/repositories/job.repository.js';
import { LoggingRepository } from 'src/repositories/logging.repository.js';
import { UserRepository } from 'src/repositories/user.repository.js';
import { DB } from 'src/schema/index.js';
import { AlbumService } from 'src/services/album.service.js';
import { newMediumService } from 'test/medium.factory.js';
import { factory } from 'test/small.factory.js';
import { getKyselyDB } from 'test/utils.js';

let defaultDatabase: Kysely<DB>;

const options = (database: Kysely<DB>) => ({
  database,
  real: [AccessRepository, AlbumRepository, DatabaseRepository, UserRepository],
  mock: [LoggingRepository, EventRepository, JobRepository],
});

const setup = () => {
  const { sut, ctx } = newMediumService(SmartAlbumService, options(defaultDatabase));
  const smartAlbumRepository = new SmartAlbumRepository(ctx.database);
  Object.assign(sut, { smartAlbumRepository });

  ctx.getMock(EventRepository).emit.mockResolvedValue();

  const { sut: albumService, ctx: albumCtx } = newMediumService(AlbumService, options(defaultDatabase));
  Object.assign(albumService, { smartAlbumRepository });
  albumCtx.getMock(EventRepository).emit.mockResolvedValue();

  const albumAssetIds = async (albumId: string) => {
    const ids = await smartAlbumRepository.getAlbumAssetIds(albumId);
    return ids.toSorted();
  };
  const setFavorite = (assetId: string, isFavorite: boolean) =>
    ctx.database.updateTable('asset').set({ isFavorite }).where('id', '=', assetId).execute();

  return { sut, ctx, smartAlbumRepository, albumService, albumAssetIds, setFavorite };
};

beforeAll(async () => {
  defaultDatabase = await getKyselyDB();
  await new ImmyDatabaseRepository(defaultDatabase).migrate();
});

describe(SmartAlbumService.name, () => {
  it('runs its migrations once', async () => {
    await expect(new ImmyDatabaseRepository(defaultDatabase).migrate()).resolves.toEqual([]);
  });

  it("fills a new album with the owner's matching photos, never trashed, locked or hidden ones", async () => {
    const { sut, ctx, albumAssetIds } = setup();
    const { user } = await ctx.newUser();
    const { user: other } = await ctx.newUser();
    const { asset: favorite } = await ctx.newAsset({ ownerId: user.id, isFavorite: true });
    const { asset: archived } = await ctx.newAsset({
      ownerId: user.id,
      isFavorite: true,
      visibility: AssetVisibility.Archive,
    });
    await ctx.newAsset({ ownerId: user.id, isFavorite: false });
    await ctx.newAsset({ ownerId: user.id, isFavorite: true, deletedAt: new Date() });
    await ctx.newAsset({ ownerId: user.id, isFavorite: true, visibility: AssetVisibility.Locked });
    await ctx.newAsset({ ownerId: user.id, isFavorite: true, visibility: AssetVisibility.Hidden });
    await ctx.newAsset({ ownerId: other.id, isFavorite: true });

    const album = await sut.create(factory.auth({ user }), {
      albumName: 'Favourites',
      filter: { isFavorite: { eq: true } },
    });

    expect(album).toMatchObject({ albumName: 'Favourites', syncError: null, syncedAt: expect.any(String) });
    await expect(albumAssetIds(album.albumId)).resolves.toEqual([favorite.id, archived.id].toSorted());
  });

  it('adds and removes photos as they change, and keeps the cover on a photo it holds', async () => {
    const { sut, ctx, albumAssetIds, setFavorite } = setup();
    const { user } = await ctx.newUser();
    const { asset: first } = await ctx.newAsset({ ownerId: user.id, isFavorite: true });
    const { asset: second } = await ctx.newAsset({ ownerId: user.id, isFavorite: false });
    const album = await sut.create(factory.auth({ user }), {
      albumName: 'Favourites',
      filter: { isFavorite: { eq: true } },
    });

    await setFavorite(second.id, true);
    await sut.handleSync();
    await expect(albumAssetIds(album.albumId)).resolves.toEqual([first.id, second.id].toSorted());

    await setFavorite(first.id, false);
    await sut.handleSync();
    await expect(albumAssetIds(album.albumId)).resolves.toEqual([second.id]);

    const { albumThumbnailAssetId } = await ctx.database
      .selectFrom('album')
      .select('albumThumbnailAssetId')
      .where('id', '=', album.albumId)
      .executeTakeFirstOrThrow();
    expect(albumThumbnailAssetId).toBe(second.id);
  });

  it('matches "any of" groups', async () => {
    const { sut, ctx, albumAssetIds } = setup();
    const { user } = await ctx.newUser();
    const { asset: favorite } = await ctx.newAsset({ ownerId: user.id, isFavorite: true });
    const { asset: archived } = await ctx.newAsset({ ownerId: user.id, visibility: AssetVisibility.Archive });
    await ctx.newAsset({ ownerId: user.id });

    const album = await sut.create(factory.auth({ user }), {
      albumName: 'Either',
      filter: { or: [{ isFavorite: { eq: true } }, { visibility: { eq: AssetVisibility.Archive } }] },
    });

    await expect(albumAssetIds(album.albumId)).resolves.toEqual([favorite.id, archived.id].toSorted());
  });

  it('refuses adding or removing photos by hand, but not in ordinary albums', async () => {
    const { sut, ctx, albumService, albumAssetIds } = setup();
    const { user } = await ctx.newUser();
    const auth = factory.auth({ user });
    const { asset: favorite } = await ctx.newAsset({ ownerId: user.id, isFavorite: true });
    const { asset: other } = await ctx.newAsset({ ownerId: user.id });
    const smart = await sut.create(auth, { albumName: 'Favourites', filter: { isFavorite: { eq: true } } });
    const { album: ordinary } = await ctx.newAlbum({ ownerId: user.id });

    await expect(albumService.addAssets(auth, smart.albumId, { ids: [other.id] })).rejects.toThrow(
      SMART_ALBUM_BY_HAND_ERROR,
    );
    await expect(albumService.removeAssets(auth, smart.albumId, { ids: [favorite.id] })).rejects.toThrow(
      SMART_ALBUM_BY_HAND_ERROR,
    );
    await expect(
      albumService.addAssetsToAlbums(auth, { albumIds: [smart.albumId, ordinary.id], assetIds: [other.id] }),
    ).resolves.toMatchObject({ success: true });

    await expect(albumAssetIds(smart.albumId)).resolves.toEqual([favorite.id]);
    await expect(albumAssetIds(ordinary.id)).resolves.toEqual([other.id]);
  });

  it('marks smart albums in the album list and on the album', async () => {
    const { sut, ctx, albumService } = setup();
    const { user } = await ctx.newUser();
    const auth = factory.auth({ user });
    const { album: ordinary } = await ctx.newAlbum({ ownerId: user.id });
    const smart = await sut.create(auth, { albumName: 'Favourites', filter: { isFavorite: { eq: true } } });

    const albums = await albumService.getAll(auth, {});

    expect(albums.find(({ id }) => id === ordinary.id)?.isSmart).toBe(false);
    expect(albums.find(({ id }) => id === smart.albumId)?.isSmart).toBe(true);
    await expect(albumService.get(auth, smart.albumId)).resolves.toMatchObject({ isSmart: true });
  });

  it('makes an ordinary album smart, and stopping it leaves its photos', async () => {
    const { sut, ctx, smartAlbumRepository, albumAssetIds } = setup();
    const { user } = await ctx.newUser();
    const auth = factory.auth({ user });
    const { asset: favorite } = await ctx.newAsset({ ownerId: user.id, isFavorite: true });
    const { asset: added } = await ctx.newAsset({ ownerId: user.id });
    const { album } = await ctx.newAlbum({ ownerId: user.id }, [added.id]);

    await sut.update(auth, album.id, { filter: { isFavorite: { eq: true } } });
    await expect(albumAssetIds(album.id)).resolves.toEqual([favorite.id]);

    await sut.remove(auth, album.id);
    await expect(smartAlbumRepository.getSmartAlbumIds([album.id])).resolves.toEqual(new Set());
    await expect(albumAssetIds(album.id)).resolves.toEqual([favorite.id]);
  });

  it('lets only the owner change the rules', async () => {
    const { sut, ctx } = setup();
    const { user } = await ctx.newUser();
    const { user: editor } = await ctx.newUser();
    const smart = await sut.create(factory.auth({ user }), {
      albumName: 'Shared',
      filter: { isFavorite: { eq: true } },
    });
    await ctx.newAlbumUser({ albumId: smart.albumId, userId: editor.id, role: AlbumUserRole.Editor });

    await expect(
      sut.update(factory.auth({ user: editor }), smart.albumId, { filter: { isFavorite: { eq: false } } }),
    ).rejects.toThrow('Not found, or not your album');
  });

  it('refuses rules that could feed the album itself', async () => {
    const { sut, ctx } = setup();
    const { user } = await ctx.newUser();

    await expect(
      sut.create(factory.auth({ user }), { albumName: 'Loop', filter: { or: [{ hasAlbums: { eq: false } }] } }),
    ).rejects.toThrow("Smart albums can't use these rules: hasAlbums");
  });

  it('previews how many photos rules would match', async () => {
    const { sut, ctx } = setup();
    const { user } = await ctx.newUser();
    await ctx.newAsset({ ownerId: user.id, isFavorite: true });
    await ctx.newAsset({ ownerId: user.id, isFavorite: true });
    await ctx.newAsset({ ownerId: user.id });

    await expect(sut.preview(factory.auth({ user }), { filter: { isFavorite: { eq: true } } })).resolves.toEqual({
      count: 2,
    });
  });

  it("lists only the caller's smart albums", async () => {
    const { sut, ctx } = setup();
    const { user } = await ctx.newUser();
    const { user: other } = await ctx.newUser();
    await sut.create(factory.auth({ user }), { albumName: 'Mine', filter: { isFavorite: { eq: true } } });
    await sut.create(factory.auth({ user: other }), { albumName: 'Theirs', filter: { isFavorite: { eq: true } } });

    await expect(sut.getAll(factory.auth({ user }))).resolves.toEqual([expect.objectContaining({ albumName: 'Mine' })]);
  });
});
