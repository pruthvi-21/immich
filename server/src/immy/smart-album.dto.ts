import { createZodDto } from 'nestjs-zod';
import z from 'zod';
import { SearchFilterSchema } from 'src/dtos/search.dto.js';

const SmartAlbumCreateSchema = z
  .object({
    albumName: z.string().min(1).describe('Album name'),
    filter: SearchFilterSchema.describe('The rules: the search filter whose matches the album holds'),
  })
  .meta({ id: 'SmartAlbumCreateDto' });

const SmartAlbumUpdateSchema = z
  .object({
    filter: SearchFilterSchema.describe('The rules: the search filter whose matches the album holds'),
  })
  .meta({ id: 'SmartAlbumUpdateDto' });

const SmartAlbumPreviewSchema = z
  .object({
    filter: SearchFilterSchema.describe('The rules to try'),
  })
  .meta({ id: 'SmartAlbumPreviewDto' });

const SmartAlbumPreviewResponseSchema = z
  .object({
    count: z.int().min(0).describe('How many photos and videos a smart album with these rules would hold'),
  })
  .meta({ id: 'SmartAlbumPreviewResponseDto' });

const dateTime = z.string().meta({ format: 'date-time' });

const SmartAlbumResponseSchema = z
  .object({
    albumId: z.uuidv4().describe('Album ID'),
    albumName: z.string().describe('Album name'),
    filter: SearchFilterSchema.describe('The rules: the search filter whose matches the album holds'),
    createdAt: dateTime.describe('When the album became smart'),
    updatedAt: dateTime.describe('When its rules last changed'),
    syncedAt: dateTime.nullable().describe('When it was last brought in line with its rules, if it has been'),
    syncError: z.string().nullable().describe('Why it could not be brought in line with its rules last time, if so'),
  })
  .meta({ id: 'SmartAlbumResponseDto' });

export class SmartAlbumCreateDto extends createZodDto(SmartAlbumCreateSchema) {}
export class SmartAlbumUpdateDto extends createZodDto(SmartAlbumUpdateSchema) {}
export class SmartAlbumPreviewDto extends createZodDto(SmartAlbumPreviewSchema) {}
export class SmartAlbumPreviewResponseDto extends createZodDto(SmartAlbumPreviewResponseSchema) {}
export class SmartAlbumResponseDto extends createZodDto(SmartAlbumResponseSchema) {}
