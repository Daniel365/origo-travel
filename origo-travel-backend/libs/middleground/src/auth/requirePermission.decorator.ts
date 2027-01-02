import { SetMetadata } from '@nestjs/common';

export const REQUIRE_PERMISSION_KEY = 'tc:requirePermission';

/** 要求当前主体具备指定业务能力权限码（如 circle:write、trip:generate）。 */
export const RequirePermission = (code: string) =>
  SetMetadata(REQUIRE_PERMISSION_KEY, code);
