import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { AccountStatus, ConsoleRole } from '@travel/core';
import { IdDeletedResponseDto, PageInfoResponseDto } from '../common/response.dto';

export { IdDeletedResponseDto, PageInfoResponseDto };

export class SystemUserViewResponseDto {
  id: string;
  username: string;
  @ApiProperty({ enum: ConsoleRole })
  role: string;
  @ApiProperty({ enum: AccountStatus })
  status: string;
  @ApiPropertyOptional({ format: 'email' })
  email: string | null;
  created_at: string;
  updated_at: string;
}

export class SystemUserPageResponseDto {
  list: SystemUserViewResponseDto[];
  page_info: PageInfoResponseDto;
}
