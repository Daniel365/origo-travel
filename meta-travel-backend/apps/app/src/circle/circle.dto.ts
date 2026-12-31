import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Max,
  Min,
} from 'class-validator';

export class CreatePostDto {
  /** 圈子类型由 site_config.extra.circleTypes 配置，不再写死在枚举中 */
  @IsString()
  @Length(1, 16)
  type: string;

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
  tripId?: string;

  @IsOptional()
  @IsString()
  @Length(1, 64)
  destinationCode?: string;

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
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  pageSize?: number;

  @IsOptional()
  @IsString()
  @Length(1, 16)
  type?: string;

  @IsOptional()
  @IsString()
  destinationCode?: string;

  @IsOptional()
  @IsString()
  keyword?: string;
}

export class ImageUploadDto {
  @IsString()
  dataUrl: string;
}
