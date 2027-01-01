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
import { ApiOkResponse, ApiOperation, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { ApiPageQueries, PageQueryDto } from '@travel/middleground';
import { AccountStatus, ConsoleRole } from '@travel/core';
import { CurrentUser, AuthPrincipal } from '@travel/middleground';
import { Transform } from 'class-transformer';
import { IsEmail, IsEnum, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { Roles } from '../auth/activeAdmin.guard';
import { SystemUsersService } from './systemUsers.service';
import { SystemUserPageResponseDto, SystemUserViewResponseDto } from './systemUsers.response.dto';
import { IdDeletedResponseDto } from '../common/response.dto';

const USERNAME_PATTERN = /^[a-zA-Z0-9_]{3,32}$/;

export class CreateSystemUserDto {
  @ApiProperty({ pattern: USERNAME_PATTERN })
  @IsString()
  @Matches(USERNAME_PATTERN)
  username: string;

  @ApiProperty({ minLength: 8, maxLength: 72 })
  @IsString()
  @MinLength(8)
  @MaxLength(72)
  password: string;

  @ApiProperty({ enum: ConsoleRole })
  @IsEnum(ConsoleRole)
  role: ConsoleRole;

  @ApiPropertyOptional({ format: 'email' })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' && value.trim() ? value.trim().toLowerCase() : value || null))
  @IsEmail()
  @MaxLength(255)
  email?: string | null;
}

export class UpdateSystemUserDto {
  @ApiProperty({ pattern: USERNAME_PATTERN, required: false })
  @IsOptional()
  @IsString()
  @Matches(USERNAME_PATTERN)
  username?: string;

  @ApiProperty({ enum: ConsoleRole, required: false })
  @IsOptional()
  @IsEnum(ConsoleRole)
  role?: ConsoleRole;

  @ApiProperty({ enum: AccountStatus, required: false })
  @IsOptional()
  @IsEnum(AccountStatus)
  status?: AccountStatus;

  @ApiProperty({ minLength: 8, maxLength: 72, required: false })
  @IsOptional()
  @IsString()
  @MinLength(8)
  @MaxLength(72)
  password?: string;

  @ApiPropertyOptional({ format: 'email', nullable: true })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' && value.trim() ? value.trim().toLowerCase() : value || null))
  @IsEmail()
  @MaxLength(255)
  email?: string | null;
}

@ApiTags('systemUsers')
@Roles(ConsoleRole.admin)
@Controller('system-users')
export class SystemUsersController {
  constructor(private readonly systemUsers: SystemUsersService) {}

  /** 规范五动作：list / create / update / delete；旧 RESTful 路由保留兼容。 */
  @Get('list')
  @ApiOperation({ operationId: 'list' })
  @ApiOkResponse({ type: SystemUserPageResponseDto })
  @ApiPageQueries()
  listCanonical(@Query() query: PageQueryDto) {
    return this.systemUsers.listUsers({ query });
  }

  @Post('create')
  @ApiOperation({ operationId: 'create' })
  @ApiOkResponse({ type: SystemUserViewResponseDto })
  createCanonical(@Body() dto: CreateSystemUserDto) {
    return this.systemUsers.createUser({
      username: dto.username,
      password: dto.password,
      role: dto.role,
      email: dto.email,
    });
  }

  @Put('update/:id')
  @ApiOperation({ operationId: 'update' })
  @ApiOkResponse({ type: SystemUserViewResponseDto })
  updateCanonical(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateSystemUserDto,
    @CurrentUser() principal: AuthPrincipal,
  ) {
    return this.systemUsers.updateUser({
      id,
      operatorId: principal.id,
      data: { username: dto.username, role: dto.role, status: dto.status, password: dto.password, email: dto.email },
    });
  }

  @Delete('delete/:id')
  @ApiOperation({ operationId: 'delete' })
  @ApiOkResponse({ type: IdDeletedResponseDto })
  removeCanonical(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() principal: AuthPrincipal) {
    return this.systemUsers.remove({ id, operatorId: principal.id });
  }

  @Get()
  @ApiOperation({ operationId: 'listLegacy', deprecated: true })
  @ApiPageQueries()
  list(@Query() query: PageQueryDto) {
    return this.systemUsers.listUsers({ query });
  }

  @Post()
  @ApiOperation({ operationId: 'createLegacy', deprecated: true })
  create(@Body() dto: CreateSystemUserDto) {
    return this.systemUsers.createUser({
      username: dto.username,
      password: dto.password,
      role: dto.role,
      email: dto.email,
    });
  }

  @Put(':id')
  @ApiOperation({ operationId: 'updateLegacy', deprecated: true })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateSystemUserDto,
    @CurrentUser() principal: AuthPrincipal,
  ) {
    return this.systemUsers.updateUser({
      id,
      operatorId: principal.id,
      data: { username: dto.username, role: dto.role, status: dto.status, password: dto.password, email: dto.email },
    });
  }

  @Delete(':id')
  @ApiOperation({ operationId: 'deleteLegacy', deprecated: true })
  remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() principal: AuthPrincipal) {
    return this.systemUsers.remove({ id, operatorId: principal.id });
  }
}
