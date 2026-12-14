import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Post, Put } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Endpoint, HistoryBuilder } from 'src/decorators.js';
import type { AuthDto } from 'src/dtos/auth.dto.js';
import { ApiTag, Permission } from 'src/enum.js';
import {
  SmartAlbumCreateDto,
  SmartAlbumPreviewDto,
  SmartAlbumPreviewResponseDto,
  SmartAlbumResponseDto,
  SmartAlbumUpdateDto,
} from 'src/immy/smart-album.dto.js';
import { SmartAlbumService } from 'src/immy/smart-album.service.js';
import { Auth, Authenticated } from 'src/middleware/auth.guard.js';
import { UUIDParamDto } from 'src/validation.js';

const history = () => new HistoryBuilder().added('v3.4.1');

@ApiTags(ApiTag.Immy)
@Controller('immy/smart-albums')
export class SmartAlbumController {
  constructor(private service: SmartAlbumService) {}

  @Get()
  @Authenticated({ permission: Permission.AlbumRead })
  @Endpoint({
    summary: 'List smart albums',
    description: "The caller's smart albums, with their rules and how their last sync went.",
    history: history(),
  })
  getSmartAlbums(@Auth() auth: AuthDto): Promise<SmartAlbumResponseDto[]> {
    return this.service.getAll(auth);
  }

  @Post()
  @Authenticated({ permission: Permission.AlbumCreate })
  @Endpoint({
    summary: 'Create a smart album',
    description: 'Creates an album that holds whatever matches its rules, and fills it.',
    history: history(),
  })
  createSmartAlbum(@Auth() auth: AuthDto, @Body() dto: SmartAlbumCreateDto): Promise<SmartAlbumResponseDto> {
    return this.service.create(auth, dto);
  }

  @Post('preview')
  @HttpCode(HttpStatus.OK)
  @Authenticated({ permission: Permission.AlbumRead })
  @Endpoint({
    summary: 'Preview smart album rules',
    description: 'How many photos and videos a smart album with these rules would hold. Nothing is saved.',
    history: history(),
  })
  previewSmartAlbum(@Auth() auth: AuthDto, @Body() dto: SmartAlbumPreviewDto): Promise<SmartAlbumPreviewResponseDto> {
    return this.service.preview(auth, dto);
  }

  @Get(':id')
  @Authenticated({ permission: Permission.AlbumRead })
  @Endpoint({ summary: 'Get a smart album', description: "A smart album's rules and last sync.", history: history() })
  getSmartAlbum(@Auth() auth: AuthDto, @Param() { id }: UUIDParamDto): Promise<SmartAlbumResponseDto> {
    return this.service.get(auth, id);
  }

  @Put(':id')
  @Authenticated({ permission: Permission.AlbumUpdate })
  @Endpoint({
    summary: 'Set smart album rules',
    description:
      'Gives a smart album new rules, or makes an ordinary album smart, and brings its photos in line with them: photos that no longer match leave the album.',
    history: history(),
  })
  updateSmartAlbum(
    @Auth() auth: AuthDto,
    @Param() { id }: UUIDParamDto,
    @Body() dto: SmartAlbumUpdateDto,
  ): Promise<SmartAlbumResponseDto> {
    return this.service.update(auth, id, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Authenticated({ permission: Permission.AlbumUpdate })
  @Endpoint({
    summary: 'Stop a smart album',
    description: 'Turns a smart album back into an ordinary album. Its photos stay.',
    history: history(),
  })
  deleteSmartAlbum(@Auth() auth: AuthDto, @Param() { id }: UUIDParamDto): Promise<void> {
    return this.service.remove(auth, id);
  }
}
