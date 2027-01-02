import { ApiProperty } from '@nestjs/swagger';
import { AccountStatus } from '@travel/core';
import { AppRoleType } from '@travel/middleground';
import { PageInfoResponseDto } from '../common/response.dto';

export class AppRoleItemResponseDto {
  id: string;
  code: string;
  name: string;
  description: string;
  @ApiProperty({ enum: AppRoleType })
  type: string;
  permissions: string[];
  @ApiProperty({ enum: AccountStatus })
  status: string;
  built_in: boolean;
  user_count: number;
  created_at: string;
  updated_at: string;
}

export class AppRolePageResponseDto {
  list: AppRoleItemResponseDto[];
  page_info: PageInfoResponseDto;
}


export class AppPermissionOptionResponseDto {
  code: string;
  label: string;
  group: string;
}
