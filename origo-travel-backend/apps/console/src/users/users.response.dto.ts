import { ApiProperty } from '@nestjs/swagger';
import { AccountStatus, UserPlan } from '@travel/core';
import { PageInfoResponseDto } from '../common/response.dto';

export class UserRoleSummaryResponseDto {
  id: string;
  code: string;
  name: string;
}

export class ConsoleUserViewResponseDto {
  id: string;
  email: string;
  nickname: string;
  role_ids: string[];
  roles: UserRoleSummaryResponseDto[];
  @ApiProperty({ enum: UserPlan })
  plan: string;
  plan_code: string | null;
  member_until: string | null;
  @ApiProperty({ enum: UserPlan })
  effective_plan: string;
  @ApiProperty({ enum: AccountStatus })
  status: string;
  register_ip: string | null;
  @ApiProperty({ enum: ['normal', 'restricted'] })
  risk_flag: 'normal' | 'restricted';
  created_at: string;
}

export class ConsoleUserPageResponseDto {
  list: ConsoleUserViewResponseDto[];
  page_info: PageInfoResponseDto;
}
