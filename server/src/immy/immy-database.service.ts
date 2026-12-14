import { Injectable } from '@nestjs/common';
import { OnEvent } from 'src/decorators.js';
import { BootstrapEventPriority, DatabaseLock } from 'src/enum.js';
import { ImmyDatabaseRepository } from 'src/immy/immy-database.repository.js';
import { ConfigRepository } from 'src/repositories/config.repository.js';
import { DatabaseRepository } from 'src/repositories/database.repository.js';
import { LoggingRepository } from 'src/repositories/logging.repository.js';

@Injectable()
export class ImmyDatabaseService {
  constructor(
    private immyDatabaseRepository: ImmyDatabaseRepository,
    private databaseRepository: DatabaseRepository,
    private configRepository: ConfigRepository,
    private logger: LoggingRepository,
  ) {
    this.logger.setContext(ImmyDatabaseService.name);
  }

  /** Runs our migrations once Immich has run its own, whose tables ours refer to. */
  @OnEvent({ name: 'AppBootstrap', priority: BootstrapEventPriority.DatabaseService + 1 })
  async onBootstrap() {
    if (this.configRepository.getEnv().database.skipMigrations) {
      return;
    }

    await this.databaseRepository.withLock(DatabaseLock.ImmyMigrations, async () => {
      for (const name of await this.immyDatabaseRepository.migrate()) {
        this.logger.log(`Ran Immy migration ${name}`);
      }
    });
  }
}
