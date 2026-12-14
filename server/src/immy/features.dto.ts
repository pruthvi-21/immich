import { createZodDto } from 'nestjs-zod';
import z from 'zod';

const ImmyFeaturesResponseSchema = z
  .object({
    features: z
      .array(z.string())
      .describe("Immy's features this server has, such as smart-albums. Clients ignore names they don't know."),
  })
  .meta({ id: 'ImmyFeaturesResponseDto' });

export class ImmyFeaturesResponseDto extends createZodDto(ImmyFeaturesResponseSchema) {}
