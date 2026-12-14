import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Endpoint, HistoryBuilder } from 'src/decorators.js';
import { ApiTag } from 'src/enum.js';
import { ImmyFeaturesResponseDto } from 'src/immy/features.dto.js';
import { immyFeatures } from 'src/immy/features.js';
import { Authenticated } from 'src/middleware/auth.guard.js';

@ApiTags(ApiTag.Immy)
@Controller('immy')
export class ImmyFeaturesController {
  @Get('features')
  @Authenticated({ public: true })
  @Endpoint({
    summary: "Get Immy's features",
    description:
      "List the features Immy's server adds to Immich. Plain Immich has no such endpoint, so a client that gets a 404 here is talking to plain Immich.",
    history: new HistoryBuilder().added('v3.4.1'),
  })
  getImmyFeatures(): ImmyFeaturesResponseDto {
    return { features: immyFeatures };
  }
}
