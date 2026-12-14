import { Kysely, sql } from 'kysely';

export async function up(db: Kysely<any>): Promise<void> {
  await sql`CREATE TABLE "immy_smart_album" (
  "albumId" uuid NOT NULL,
  "filter" jsonb NOT NULL,
  "createdAt" timestamp with time zone NOT NULL DEFAULT now(),
  "updatedAt" timestamp with time zone NOT NULL DEFAULT now(),
  "syncedAt" timestamp with time zone,
  "syncError" text,
  CONSTRAINT "immy_smart_album_pkey" PRIMARY KEY ("albumId"),
  CONSTRAINT "immy_smart_album_albumId_fkey" FOREIGN KEY ("albumId") REFERENCES "album" ("id") ON UPDATE CASCADE ON DELETE CASCADE
);`.execute(db);
}

export async function down(db: Kysely<any>): Promise<void> {
  await sql`DROP TABLE "immy_smart_album";`.execute(db);
}
