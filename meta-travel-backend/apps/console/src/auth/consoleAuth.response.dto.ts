import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ConsoleRole } from '@travel/core';

export class ConsoleAuthUserResponseDto {
  id: string;
  username: string;
  @ApiProperty({ enum: ConsoleRole })
  role: string;
  @ApiPropertyOptional({ format: 'email' })
  email: string | null;
  @ApiProperty()
  emailBound: boolean;
  @ApiPropertyOptional()
  emailVerifiedAt: string | null;
}

export class ConsoleAuthChangedResponseDto {
  @ApiProperty()
  changed: true;
}
