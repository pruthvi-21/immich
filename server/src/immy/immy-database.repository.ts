import { Injectable } from '@nestjs/common';
import { Kysely } from 'kysely';
import { Migrator } from 'kysely/migration';
import { InjectKysely } from 'nestjs-kysely';
import { immyMigrations } from 'src/immy/migrations/index.js';
import { DB } from 'src/schema/index.js';

@Injectable()
export class ImmyDatabaseRepository {
  constructor(@InjectKysely() private db: Kysely<DB>) {}

  /** Runs our migrations that haven't run yet, and returns their names. */
  async migrate(): Promise<string[]> {
    const migrator = new Migrator({
      db: this.db,
      provider: { getMigrations: () => Promise.resolve(immyMigrations) },
      migrationTableName: 'immy_migrations',
      migrationLockTableName: 'immy_migrations_lock',
    });

    const { error, results = [] } = await migrator.migrateToLatest();
    if (error) {
      throw error;
    }

    return results.filter(({ status }) => status === 'Success').map(({ migrationName }) => migrationName);
  }
}
