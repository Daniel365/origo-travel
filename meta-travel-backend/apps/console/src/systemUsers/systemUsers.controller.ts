import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { AccountStatus, ConsoleRole } from '@travel/core';
import { CurrentUser, PageQueryDto, AuthPrincipal } from '@travel/middleground';
import { IsEnum, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { Roles } from '../auth/activeAdmin.guard';
import { SystemUsersService } from './systemUsers.service';

const USERNAME_PATTERN = /^[a-zA-Z0-9_]{3,32}$/;

export class CreateSystemUserDto {
  @IsString()
  @Matches(USERNAME_PATTERN)
  username: string;

  @IsString()
  @MinLength(8)
  @MaxLength(72)
  password: string;

  @IsEnum(ConsoleRole)
  role: ConsoleRole;
}

export class UpdateSystemUserDto {
  @IsOptional()
  @IsString()
  @Matches(USERNAME_PATTERN)
  username?: string;

  @IsOptional()
  @IsEnum(ConsoleRole)
  role?: ConsoleRole;

  @IsOptional()
  @IsEnum(AccountStatus)
  status?: AccountStatus;

  @IsOptional()
  @IsString()
  @MinLength(8)
  @MaxLength(72)
  password?: string;
}

@Roles(ConsoleRole.admin)
@Controller('system-users')
export class SystemUsersController {
  constructor(private readonly systemUsers: SystemUsersService) {}

  /** 规范五动作：list / create / update / delete；旧 RESTful 路由保留兼容。 */
  @Get('list')
  listCanonical(@Query() query: PageQueryDto) {
    return this.systemUsers.listUsers({ query });
  }

  @Post('create')
  createCanonical(@Body() dto: CreateSystemUserDto) {
    return this.systemUsers.createUser({ username: dto.username, password: dto.password, role: dto.role });
  }

  @Put('update/:id')
  updateCanonical(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateSystemUserDto,
    @CurrentUser() principal: AuthPrincipal,
  ) {
    return this.systemUsers.updateUser({
      id,
      operatorId: principal.id,
      data: { username: dto.username, role: dto.role, status: dto.status, password: dto.password },
    });
  }

  @Delete('delete/:id')
  removeCanonical(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() principal: AuthPrincipal) {
    return this.systemUsers.remove({ id, operatorId: principal.id });
  }

  @Get()
  list(@Query() query: PageQueryDto) {
    return this.systemUsers.listUsers({ query });
  }

  @Post()
  create(@Body() dto: CreateSystemUserDto) {
    return this.systemUsers.createUser({ username: dto.username, password: dto.password, role: dto.role });
  }

  @Put(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateSystemUserDto,
    @CurrentUser() principal: AuthPrincipal,
  ) {
    return this.systemUsers.updateUser({
      id,
      operatorId: principal.id,
      data: { username: dto.username, role: dto.role, status: dto.status, password: dto.password },
    });
  }

  @Delete(':id')
  remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() principal: AuthPrincipal) {
    return this.systemUsers.remove({ id, operatorId: principal.id });
  }
}
