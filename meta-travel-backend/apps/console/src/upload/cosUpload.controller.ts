import { Controller, Get, Query } from '@nestjs/common';
import { CosUploadConfig, CosUploadService } from './cosUpload.service';

/** 管理端图片上传：下发单文件 STS 临时配置，由浏览器直传 COS。 */
@Controller('upload')
export class CosUploadController {
  constructor(private readonly cosUpload: CosUploadService) {}

  /** 与 shen-quan UploadController 对齐的具名领域动作别名。 */
  @Get('get-cos-upload-config')
  getCosUploadConfig(@Query('file_name') fileName?: string, @Query('file_folder') folder?: string): Promise<CosUploadConfig> {
    return this.cosUpload.generateConfig({ fileName, folder });
  }

  @Get('cos-config')
  config(@Query('fileName') fileName?: string, @Query('folder') folder?: string): Promise<CosUploadConfig> {
    return this.cosUpload.generateConfig({ fileName, folder });
  }
}
