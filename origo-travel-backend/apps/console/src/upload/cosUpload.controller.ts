import { Controller, Get, Query } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { CosUploadConfig, CosUploadService } from './cosUpload.service';
import { CosUploadConfigResponseDto } from './cosUpload.response.dto';

/** 管理端图片上传：下发单文件 STS 临时配置，由浏览器直传 COS。 */
@ApiTags('upload')
@Controller('upload')
export class CosUploadController {
  constructor(private readonly cosUpload: CosUploadService) {}

  /** 与 shen-quan UploadController 对齐的具名领域动作别名。 */
  @Get('get-cos-upload-config')
  @ApiOperation({ operationId: 'cosConfigLegacy', deprecated: true })
  @ApiQuery({ name: 'file_name', required: false, type: String })
  @ApiQuery({ name: 'file_folder', required: false, type: String })
  getCosUploadConfig(
    @Query('file_name') fileName?: string,
    @Query('file_folder') folder?: string,
  ): Promise<CosUploadConfig> {
    return this.cosUpload.generateConfig({ fileName, folder });
  }

  @Get('cos-config')
  @ApiOperation({ operationId: 'cosConfig' })
  @ApiOkResponse({ type: CosUploadConfigResponseDto })
  @ApiQuery({ name: 'file_name', required: false, type: String })
  @ApiQuery({ name: 'folder', required: false, type: String })
  config(
    @Query('file_name') fileName?: string,
    @Query('folder') folder?: string,
  ): Promise<CosUploadConfig> {
    return this.cosUpload.generateConfig({ fileName, folder });
  }
}
