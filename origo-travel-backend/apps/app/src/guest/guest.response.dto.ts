import { ApiProperty } from '@nestjs/swagger';

export class GuestProfileResponseDto {
  id: string;
  nickname: string;
  principal_type: 'guest';
  role_code: string;
  status: string;
  trial_limit: number;
  trial_used_count: number;
  trial_remaining: number;
  @ApiProperty({ type: String })
  expires_at: string;
}

export class GuestSessionResponseDto {
  token: string;
  device_id: string;
  is_new_guest: boolean;
  @ApiProperty({ type: String })
  expires_at: string;
  guest: GuestProfileResponseDto;
}
