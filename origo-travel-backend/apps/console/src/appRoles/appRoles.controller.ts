import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Post, Put, Query } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ConsoleRole } from '@travel/core';
import { ApiPageQueries } from '@travel/middleground';
import { Roles } from '../auth/activeAdmin.guard';
import { IdDeletedResponseDto } from '../common/response.dto';
import { AppRoleListQueryDto, CreateAppRoleDto, UpdateAppRoleDto } from './appRoles.dto';
import { AppRolePageResponseDto, AppRoleItemResponseDto, AppPermissionOptionResponseDto } from './appRoles.response.dto';
import { AppRolesService } from './appRoles.service';
import { APP_PERMISSION_OPTIONS } from '@travel/middleground';

@ApiTags('appRoles')
@Controller('app-roles')
export class AppRolesController {
  constructor(private readonly roles: AppRolesService) {}

  @Get('list')
  @Roles(ConsoleRole.admin, ConsoleRole.operator)
  @ApiOperation({ operationId: 'list' })
  @ApiOkResponse({ type: AppRolePageResponseDto })
  @ApiPageQueries()
  list(@Query() query: AppRoleListQueryDto) {
    return this.roles.list({ query });
  }

  @Get('permission-options')
  @Roles(ConsoleRole.admin, ConsoleRole.operator)
  @ApiOperation({ operationId: 'permissionOptions' })
  @ApiOkResponse({ type: [AppPermissionOptionResponseDto] })
  permissionOptions() {
    return APP_PERMISSION_OPTIONS;
  }

  @Get('details/:id')
  @Roles(ConsoleRole.admin, ConsoleRole.operator)
  @ApiOperation({ operationId: 'details' })
  @ApiOkResponse({ type: AppRoleItemResponseDto })
  details(@Param('id', ParseUUIDPipe) id: string) {
    return this.roles.detail({ id });
  }

  @Post('create')
  @Roles(ConsoleRole.admin)
  @ApiOperation({ operationId: 'create' })
  @ApiOkResponse({ type: AppRoleItemResponseDto })
  create(@Body() dto: CreateAppRoleDto) {
    return this.roles.create({ dto });
  }

  @Put('update/:id')
  @Roles(ConsoleRole.admin)
  @ApiOperation({ operationId: 'update' })
  @ApiOkResponse({ type: AppRoleItemResponseDto })
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateAppRoleDto) {
    return this.roles.update({ id, dto });
  }

  @Delete('delete/:id')
  @Roles(ConsoleRole.admin)
  @ApiOperation({ operationId: 'delete' })
  @ApiOkResponse({ type: IdDeletedResponseDto })
  delete(@Param('id', ParseUUIDPipe) id: string) {
    return this.roles.remove({ id });
  }
}
