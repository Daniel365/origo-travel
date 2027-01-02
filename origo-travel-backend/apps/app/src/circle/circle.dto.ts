import { Type } from 'class-transformer';
import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Max,
  Min,
} from 'class-validator';

export class CreatePostDto {
  /** 圈子类型；自由发布不传时由服务端落为 general。显式传值仍按 site_config.extra.circleTypes 校验 */
  @IsOptional()
  @IsString()
  @Length(1, 16)
  type?: string;

  @IsOptional()
  @IsString()
  @Length(0, 160)
  title?: string;

  @IsOptional()
  @IsString()
  @Length(0, 3000)
  content?: string;

  @IsOptional()
  @IsUUID()
  trip_id?: string;

  /** 随帖公开行程：true 时圈友可从帖子进入只读查看行程详情；不传/默认保持私密 */
  @IsOptional()
  @IsBoolean()
  trip_public?: boolean;

  @IsOptional()
  @IsString()
  @Length(1, 64)
  destination_code?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(9)
  @IsString({ each: true })
  images?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  tags?: string[];
}

export class CreateCommentDto {
  @IsString()
  @Length(1, 1000)
  content: string;
}

export class CirclePageQueryDto {
  @ApiPropertyOptional({ type: Number, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ type: Number, minimum: 1, maximum: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  page_size?: number;

  @ApiPropertyOptional({ type: String, maxLength: 16 })
  @IsOptional()
  @IsString()
  @Length(1, 16)
  type?: string;

  @ApiPropertyOptional({ type: String })
  @IsOptional()
  @IsString()
  destination_code?: string;

  @ApiPropertyOptional({ type: String })
  @IsOptional()
  @IsString()
  keyword?: string;
}

export class ImageUploadDto {
  @IsString()
  data_url: string;
}
