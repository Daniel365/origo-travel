import { Body, Controller, Get, HttpCode, Param, Post, Res } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CodedError, ErrorCode } from '@travel/core';
import { Public, RequirePermission } from '@travel/middleground';
import { FastifyReply } from 'fastify';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path';
import { ImageUploadDto } from './circle.dto';
import { CircleUploadResponseDto } from './circleUpload.response.dto';

const MIME_BY_EXT: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
};
const MAX_BYTES = 3 * 1024 * 1024;

function uploadDir() {
  return resolve(process.env.CIRCLE_UPLOAD_DIR || join(process.cwd(), 'uploads', 'circle'));
}

/** Base64 data-URL upload works identically across H5 / mini-program / App. */
@ApiTags('circleUpload')
@Controller()
export class CircleUploadController {
  @Post('circle/uploads')
  @HttpCode(200)
  @ApiOperation({ operationId: 'upload' })
  @ApiOkResponse({ type: CircleUploadResponseDto })
  @RequirePermission('circle:upload')
  async upload(@Body() dto: ImageUploadDto) {
    const match = /^data:image\/(jpeg|jpg|png|webp|gif);base64,([A-Za-z0-9+/=]+)$/.exec(
      dto.data_url.trim(),
    );
    if (!match) {
      throw new CodedError({ code: ErrorCode.COMMON_VALIDATION_FAILED });
    }
    const buffer = Buffer.from(match[2], 'base64');
    if (!buffer.length || buffer.length > MAX_BYTES) {
      throw new CodedError({ code: ErrorCode.COMMON_VALIDATION_FAILED });
    }
    const ext = `.${match[1] === 'jpg' ? 'jpg' : match[1]}`;
    const name = `${randomUUID()}${ext}`;
    const dir = uploadDir();
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, name), buffer);
    return { url: `/api/v1/uploads/circle/${name}` };
  }

  @Public()
  @Get('uploads/circle/:name')
  @ApiOperation({ operationId: 'serveLegacy', deprecated: true })
  async serve(@Param('name') name: string, @Res() reply: FastifyReply) {
    if (!/^[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp|gif)$/.test(name)) {
      throw new CodedError({ code: ErrorCode.COMMON_NOT_FOUND });
    }
    const file = resolve(uploadDir(), name);
    try {
      const buffer = await readFile(file);
      return reply
        .type(MIME_BY_EXT[extname(file).toLowerCase()] || 'application/octet-stream')
        .send(buffer);
    } catch {
      throw new CodedError({ code: ErrorCode.COMMON_NOT_FOUND });
    }
  }
}
