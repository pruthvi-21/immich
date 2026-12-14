import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { OnEvent, OnJob } from 'src/decorators.js';
import type { AuthDto } from 'src/dtos/auth.dto.js';
import { SearchFilter, SearchFilterBranch, SearchFilterSchema } from 'src/dtos/search.dto.js';
import { DatabaseLock, ImmichWorker, JobName, JobStatus, QueueName } from 'src/enum.js';
import {
  SmartAlbumCreateDto,
  SmartAlbumPreviewDto,
  SmartAlbumPreviewResponseDto,
  SmartAlbumResponseDto,
  SmartAlbumUpdateDto,
} from 'src/immy/smart-album.dto.js';
import { SmartAlbum, SmartAlbumRepository } from 'src/immy/smart-album.repository.js';
import type { ArgOf } from 'src/repositories/event.repository.js';
import { AlbumService } from 'src/services/album.service.js';
import { BaseService } from 'src/services/base.service.js';

/** How often every smart album is checked against its rules, to catch what no signal reports. */
const SYNC_INTERVAL_MS = 30 * 60 * 1000;

/**
Rules a smart album may not use: an album filled from albums could feed itself and never settle, and the others
make no sense for an album.
*/
const FORBIDDEN_RULES = ['albumIds', 'hasAlbums', 'id', 'checksum', 'trashedAt', 'encodedVideoPath'] as const;

export const forbiddenRules = (filter: SearchFilter): string[] => {
  const branches: SearchFilterBranch[] = [filter, ...(filter.or ?? [])];
  return FORBIDDEN_RULES.filter((rule) => branches.some((branch) => branch[rule] !== undefined));
};

/** Smart albums: ordinary albums kept matching a saved search. See immy/smart-albums.md. */
@Injectable()
export class SmartAlbumService extends BaseService {
  @Inject(SmartAlbumRepository)
  protected smartAlbumRepository!: SmartAlbumRepository;

  private syncTimer?: NodeJS.Timeout;

  async getAll(auth: AuthDto): Promise<SmartAlbumResponseDto[]> {
    const albums = await this.smartAlbumRepository.getByOwner(auth.user.id);
    return albums.map((album) => this.map(album));
  }

  async get(auth: AuthDto, albumId: string): Promise<SmartAlbumResponseDto> {
    await this.requireOwner(auth, albumId);
    return this.map(await this.findOrFail(albumId));
  }

  async create(auth: AuthDto, { albumName, filter }: SmartAlbumCreateDto): Promise<SmartAlbumResponseDto> {
    this.requireAllowedRules(filter);
    const album = await BaseService.create(AlbumService, this).create(auth, { albumName });
    return this.setRules(album.id, filter);
  }

  async update(auth: AuthDto, albumId: string, { filter }: SmartAlbumUpdateDto): Promise<SmartAlbumResponseDto> {
    await this.requireOwner(auth, albumId);
    this.requireAllowedRules(filter);
    return this.setRules(albumId, filter);
  }

  /** Turns a smart album back into an ordinary one. Its photos stay. */
  async remove(auth: AuthDto, albumId: string): Promise<void> {
    await this.requireOwner(auth, albumId);
    await this.smartAlbumRepository.delete(albumId);
  }

  async preview(auth: AuthDto, { filter }: SmartAlbumPreviewDto): Promise<SmartAlbumPreviewResponseDto> {
    this.requireAllowedRules(filter);
    return { count: await this.smartAlbumRepository.countMatching(auth.user.id, filter) };
  }

  private async setRules(albumId: string, filter: SearchFilter): Promise<SmartAlbumResponseDto> {
    await this.smartAlbumRepository.upsert(albumId, filter);
    const album = await this.findOrFail(albumId);
    // Filled straight away, so the album has its photos by the time it's shown.
    await this.databaseRepository.withLock(DatabaseLock.ImmySmartAlbumSync, () => this.sync(album));
    return this.map(await this.findOrFail(albumId));
  }

  private requireAllowedRules(filter: SearchFilter) {
    const forbidden = forbiddenRules(filter);
    if (forbidden.length > 0) {
      throw new BadRequestException(`Smart albums can't use these rules: ${forbidden.join(', ')}`);
    }
  }

  private async requireOwner(auth: AuthDto, albumId: string) {
    const owned = await this.accessRepository.album.checkOwnerAccess(auth.user.id, new Set([albumId]));
    if (!owned.has(albumId)) {
      throw new BadRequestException('Not found, or not your album');
    }
  }

  private async findOrFail(albumId: string): Promise<SmartAlbum> {
    const album = await this.smartAlbumRepository.get(albumId);
    if (!album) {
      throw new BadRequestException('Not a smart album');
    }
    return album;
  }

  private map(album: SmartAlbum): SmartAlbumResponseDto {
    return {
      albumId: album.albumId,
      albumName: album.albumName,
      filter: album.filter,
      createdAt: new Date(album.createdAt).toISOString(),
      updatedAt: new Date(album.updatedAt).toISOString(),
      syncedAt: album.syncedAt ? new Date(album.syncedAt).toISOString() : null,
      syncError: album.syncError,
    };
  }

  /**
  Brings one smart album in line with its rules: adds the photos that match and aren't in it, removes the ones in it
  that don't. Run inside the sync lock, so two syncs never change the same album at once.
  */
  private async sync(album: SmartAlbum): Promise<void> {
    try {
      // Read through Immich's own filter, so rules saved by an older version are checked against this one.
      const filter = SearchFilterSchema.parse(album.filter);
      const matching = new Set(await this.smartAlbumRepository.getMatchingAssetIds(album.ownerId, filter));
      const current = new Set(await this.smartAlbumRepository.getAlbumAssetIds(album.albumId));
      const toAdd = [...matching.difference(current)];
      const toRemove = [...current.difference(matching)];

      if (toAdd.length > 0 || toRemove.length > 0) {
        await this.albumRepository.addAssetIds(album.albumId, toAdd);
        await this.albumRepository.removeAssetIds(album.albumId, toRemove);

        const albumInfo = await this.albumRepository.getById(album.albumId);
        const thumbnail = albumInfo?.albumThumbnailAssetId;
        const keepsThumbnail = !!thumbnail && matching.has(thumbnail);
        await this.albumRepository.update(
          album.albumId,
          {
            id: album.albumId,
            updatedAt: new Date(),
            albumThumbnailAssetId: keepsThumbnail ? thumbnail : (toAdd[0] ?? matching.values().next().value ?? null),
          },
          album.ownerId,
        );

        // Members' apps refresh the album; no one is emailed about photos a rule moved.
        const userIds = albumInfo?.albumUsers.map(({ user }) => user.id) ?? [album.ownerId];
        await this.eventRepository.emit('AlbumUpdate', { id: album.albumId, userIds, recipientIds: [] });
        this.logger.log(`${album.albumName}: added ${toAdd.length}, removed ${toRemove.length}`);
      }

      await this.smartAlbumRepository.setSynced(album.albumId, new Date());
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(`Couldn't bring smart album ${album.albumId} in line with its rules: ${message}`);
      await this.smartAlbumRepository.setSyncError(album.albumId, message);
    }
  }

  @OnJob({ name: JobName.ImmySmartAlbumSync, queue: QueueName.BackgroundTask })
  async handleSync(): Promise<JobStatus> {
    await this.databaseRepository.withLock(DatabaseLock.ImmySmartAlbumSync, async () => {
      for (const album of await this.smartAlbumRepository.getAll()) {
        await this.sync(album);
      }
    });
    return JobStatus.Success;
  }

  /** Asks for every smart album to be synced shortly; signals that come close together share one sync. */
  private queueSync() {
    return this.jobRepository.queue({ name: JobName.ImmySmartAlbumSync });
  }

  @OnEvent({ name: 'AppBootstrap', workers: [ImmichWorker.Microservices] })
  async onBootstrap() {
    await this.queueSync();
    this.syncTimer = setInterval(() => void this.queueSync(), SYNC_INTERVAL_MS);
    this.syncTimer.unref();
  }

  @OnEvent({ name: 'AppShutdown' })
  onShutdown() {
    clearInterval(this.syncTimer);
  }

  @OnEvent({ name: 'AssetMetadataExtracted' })
  onMetadataExtracted(_: ArgOf<'AssetMetadataExtracted'>) {
    return this.queueSync();
  }

  @OnEvent({ name: 'ImmyAssetsUpdate' })
  onAssetsUpdate(_: ArgOf<'ImmyAssetsUpdate'>) {
    return this.queueSync();
  }

  @OnEvent({ name: 'AssetTag' })
  onTag(_: ArgOf<'AssetTag'>) {
    return this.queueSync();
  }

  @OnEvent({ name: 'AssetUntag' })
  onUntag(_: ArgOf<'AssetUntag'>) {
    return this.queueSync();
  }

  @OnEvent({ name: 'AssetTrash' })
  onTrash(_: ArgOf<'AssetTrash'>) {
    return this.queueSync();
  }

  @OnEvent({ name: 'AssetTrashAll' })
  onTrashAll(_: ArgOf<'AssetTrashAll'>) {
    return this.queueSync();
  }

  @OnEvent({ name: 'AssetRestoreAll' })
  onRestoreAll(_: ArgOf<'AssetRestoreAll'>) {
    return this.queueSync();
  }

  @OnEvent({ name: 'AssetDelete' })
  onDelete(_: ArgOf<'AssetDelete'>) {
    return this.queueSync();
  }

  @OnEvent({ name: 'AssetDeleteAll' })
  onDeleteAll(_: ArgOf<'AssetDeleteAll'>) {
    return this.queueSync();
  }

  @OnEvent({ name: 'AssetHide' })
  onHide(_: ArgOf<'AssetHide'>) {
    return this.queueSync();
  }

  @OnEvent({ name: 'AssetShow' })
  onShow(_: ArgOf<'AssetShow'>) {
    return this.queueSync();
  }

  /** A face matched to a person can bring a photo into an album with people rules. */
  @OnEvent({ name: 'JobSuccess' })
  onJobSuccess({ job }: ArgOf<'JobSuccess'>) {
    if (job.name === JobName.FacialRecognition) {
      return this.queueSync();
    }
  }
}
