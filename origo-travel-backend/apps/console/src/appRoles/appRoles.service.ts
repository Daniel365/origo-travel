import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { AccountStatus, CodedError, ErrorCode } from '@travel/core';
import {
  APP_GUEST_ROLE_CODE,
  AppRole,
  AppRoleType,
  AppUser,
} from '@travel/middleground';
import { In, Repository } from 'typeorm';
import {
  AppRoleListQueryDto,
  CreateAppRoleDto,
  UpdateAppRoleDto,
} from './appRoles.dto';

@Injectable()
export class AppRolesService {
  constructor(
    @InjectRepository(AppRole) private readonly roles: Repository<AppRole>,
    @InjectRepository(AppUser) private readonly users: Repository<AppUser>,
  ) {}

  async list({ query }: { query: AppRoleListQueryDto }) {
    const page = Math.max(1, query.page || 1);
    const pageSize = Math.min(200, Math.max(1, query.page_size || 20));
    const qb = this.roles.createQueryBuilder('r').orderBy('r.type', 'DESC').addOrderBy('r.created_at', 'DESC');
    if (query.keyword?.trim()) {
      qb.andWhere('(r.name ILIKE :kw OR r.code ILIKE :kw)', { kw: `%${query.keyword.trim()}%` });
    }
    if (query.status) qb.andWhere('r.status = :status', { status: query.status });
    if (query.type === AppRoleType.guest || query.type === AppRoleType.normal) {
      qb.andWhere('r.type = :type', { type: query.type });
    }
    const [rows, total] = await qb.skip((page - 1) * pageSize).take(pageSize).getManyAndCount();
    const list = await this.attachUserCounts(rows);
    return { list, page_info: { total, page, page_size: pageSize } };
  }

  async detail({ id }: { id: string }) {
    const role = await this.roles.findOneBy({ id });
    if (!role) throw new CodedError({ code: ErrorCode.APP_ROLE_NOT_FOUND });
    const [item] = await this.attachUserCounts([role]);
    return item;
  }

  async create({ dto }: { dto: CreateAppRoleDto }) {
    if (dto.code === APP_GUEST_ROLE_CODE) {
      throw new CodedError({ code: ErrorCode.APP_ROLE_GUEST_PROTECTED });
    }
    const exists = await this.roles.existsBy({ code: dto.code });
    if (exists) {
      throw new CodedError({ code: ErrorCode.APP_ROLE_CODE_EXISTS });
    }
    const saved = await this.roles.save(
      this.roles.create({
        code: dto.code,
        name: dto.name.trim(),
        description: dto.description?.trim() ?? '',
        type: AppRoleType.normal,
        permissions: dto.permissions ?? [],
        status: dto.status ?? AccountStatus.active,
        built_in: false,
      }),
    );
    const [item] = await this.attachUserCounts([saved]);
    return item;
  }

  async update({ id, dto }: { id: string; dto: UpdateAppRoleDto }) {
    const role = await this.roles.findOneBy({ id });
    if (!role) throw new CodedError({ code: ErrorCode.APP_ROLE_NOT_FOUND });
    const isGuestRole = role.code === APP_GUEST_ROLE_CODE || role.type === AppRoleType.guest || role.built_in;
    if (isGuestRole) {
      if (
        (dto.code !== undefined && dto.code !== role.code) ||
        (dto.type !== undefined && dto.type !== role.type) ||
        (dto.status !== undefined && dto.status !== role.status)
      ) {
        throw new CodedError({ code: ErrorCode.APP_ROLE_GUEST_PROTECTED });
      }
      role.name = dto.name?.trim() || role.name;
      role.description = dto.description !== undefined ? dto.description : role.description;
      if (dto.permissions !== undefined) role.permissions = dto.permissions;
    } else {
      if (dto.code !== undefined) {
        if (dto.code === APP_GUEST_ROLE_CODE) {
          throw new CodedError({ code: ErrorCode.APP_ROLE_GUEST_PROTECTED });
        }
        if (dto.code !== role.code && (await this.roles.existsBy({ code: dto.code }))) {
          throw new CodedError({ code: ErrorCode.APP_ROLE_CODE_EXISTS });
        }
        role.code = dto.code;
      }
      if (dto.type !== undefined && dto.type !== AppRoleType.normal) {
        throw new CodedError({ code: ErrorCode.APP_ROLE_GUEST_PROTECTED });
      }
      if (dto.name !== undefined) role.name = dto.name.trim();
      if (dto.description !== undefined) role.description = dto.description;
      if (dto.permissions !== undefined) role.permissions = dto.permissions;
      if (dto.status !== undefined) role.status = dto.status;
    }
    const saved = await this.roles.save(role);
    const [item] = await this.attachUserCounts([saved]);
    return item;
  }

  async remove({ id }: { id: string }) {
    const role = await this.roles.findOneBy({ id });
    if (!role) throw new CodedError({ code: ErrorCode.APP_ROLE_NOT_FOUND });
    if (role.built_in || role.type === AppRoleType.guest || role.code === APP_GUEST_ROLE_CODE) {
      throw new CodedError({ code: ErrorCode.APP_ROLE_GUEST_PROTECTED });
    }
    await this.roles.manager.transaction(async (manager) => {
      const matched = await manager
        .getRepository(AppUser)
        .createQueryBuilder('u')
        .where('u.role_ids @> jsonb_build_array(:rid::text)', { rid: id })
        .getMany();
      for (const u of matched) {
        u.role_ids = (u.role_ids || []).filter((rid) => rid !== id);
        await manager.save(AppUser, u);
      }
      await manager.delete(AppRole, { id });
    });
    return { id, deleted: true };
  }

  private async attachUserCounts(roles: AppRole[]) {
    const out = await Promise.all(
      roles.map(async (r) => {
        const count = await this.users
          .createQueryBuilder('u')
          .where('u.role_ids @> jsonb_build_array(:rid::text)', { rid: r.id })
          .getCount();
        return {
          id: r.id,
          code: r.code,
          name: r.name,
          description: r.description,
          type: r.type,
          permissions: r.permissions || [],
          status: r.status,
          built_in: r.built_in,
          user_count: count,
          created_at: r.created_at.toISOString(),
          updated_at: r.updated_at.toISOString(),
        };
      }),
    );
    return out;
  }

  /** 供 UsersService 校验并组装角色摘要。 */
  async resolveAssignableRoles(roleIds: string[]): Promise<AppRole[]> {
    const unique = Array.from(new Set((roleIds || []).filter(Boolean)));
    if (!unique.length) return [];
    const roles = await this.roles.findBy({ id: In(unique) });
    if (roles.length !== unique.length) {
      throw new CodedError({ code: ErrorCode.APP_ROLE_NOT_FOUND });
    }
    for (const r of roles) {
      if (r.code === APP_GUEST_ROLE_CODE || r.type === AppRoleType.guest) {
        throw new CodedError({ code: ErrorCode.APP_ROLE_GUEST_NOT_ASSIGNABLE });
      }
      if (r.status !== AccountStatus.active) {
        throw new CodedError({ code: ErrorCode.COMMON_VALIDATION_FAILED });
      }
    }
    return roles;
  }
}
