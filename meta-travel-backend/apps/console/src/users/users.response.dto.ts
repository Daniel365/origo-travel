import { ApiProperty } from '@nestjs/swagger';
import { AccountStatus, UserPlan } from '@travel/core';
import { PageInfoResponseDto } from '../common/response.dto';

export class ConsoleUserViewResponseDto {
  id: string;
  email: string;
  nickname: string;
  @ApiProperty({ enum: UserPlan })
  plan: string;
  planCode: string | null;
  memberUntil: string | null;
  @ApiProperty({ enum: UserPlan })
  effectivePlan: string;
  @ApiProperty({ enum: AccountStatus })
  status: string;
  createdAt: string;
}

export class ConsoleUserPageResponseDto {
  list: ConsoleUserViewResponseDto[];
  pageInfo: PageInfoResponseDto;
}
