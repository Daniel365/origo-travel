import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { AppGuestStatus, PageQueryDto } from '@travel/middleground';
import { IsEnum, IsOptional } from 'class-validator';
import { PageInfoResponseDto } from '../common/response.dto';

export class GuestListQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ enum: AppGuestStatus })
  @IsOptional()
  @IsEnum(AppGuestStatus)
  status?: AppGuestStatus;
}

export class GuestStatusUpdateDto {
  @ApiProperty({ enum: AppGuestStatus, description: '仅支持 active / disabled（converted 由系统写入）' })
  @IsEnum(AppGuestStatus)
  status: AppGuestStatus;
}

export class GuestAdminItemResponseDto {
  id: string;
  nickname: string;
  status: string;
  role_code: string;
  language: string | null;
  source: string | null;
  last_ip: string | null;
  user_agent: string | null;
  trial_used_count: number;
  device_id_hash: string;
  fingerprint_hash: string | null;
  same_fingerprint_count: number;
  first_ip: string | null;
  bound_user_id: string | null;
  bound_at: string | null;
  last_active_at: string;
  expires_at: string;
  created_at: string;
}

export class GuestAdminPageResponseDto {
  list: GuestAdminItemResponseDto[];
  page_info: PageInfoResponseDto;
}
