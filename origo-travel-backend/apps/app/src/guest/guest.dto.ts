import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class CreateGuestDto {
  @ApiPropertyOptional({ description: '客户端持久化设备标识（16-128 位），也可用 X-Device-Id 请求头' })
  @IsOptional()
  @IsString()
  @MinLength(16)
  @MaxLength(128)
  device_id?: string;

  @ApiPropertyOptional({ description: '界面语言偏好', maxLength: 16 })
  @IsOptional()
  @IsString()
  @MaxLength(16)
  language?: string;

  @ApiPropertyOptional({ description: '入口来源', maxLength: 64 })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  source?: string;

  @ApiPropertyOptional({ description: '客户端设备指纹哈希（用于防换设备号重复领试用）', maxLength: 128 })
  @IsOptional()
  @IsString()
  @MaxLength(128)
  device_fingerprint?: string;

  @ApiPropertyOptional({ description: '人机验证 token（仅在服务端配置 CAPTCHA_SECRET_KEY 后必填）', maxLength: 4096 })
  @IsOptional()
  @IsString()
  @MaxLength(4096)
  captcha_token?: string;
}
