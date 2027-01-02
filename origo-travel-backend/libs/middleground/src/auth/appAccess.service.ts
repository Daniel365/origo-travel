import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { AccountStatus, UserPlan } from '@travel/core';
import { In, Repository } from 'typeorm';
import {
  AppRole,
  AppRoleType,
} from '../entities/appRole.entity';
import { AppGuest } from '../entities/appGuest.entity';
import { AppUser } from '../entities/appUser.entity';
import { MembershipPlan } from '../entities/membershipPlan.entity';
import { resolveEffectivePlan } from '../membership/plan';
import {
  APP_USER_ROLE_CODE,
  BUILT_IN_GUEST_PERMISSIONS,
  BUILT_IN_USER_PERMISSIONS,
} from './appPermissions';

const CACHE_TTL_MS = 2_000;

@Injectable()
export class AppAccessService {
  private readonly permCache = new Map<string, { exp: number; perms: string[] }>();

  constructor(
    @InjectRepository(AppRole) private readonly roles: Repository<AppRole>,
    @InjectRepository(AppUser) private readonly users: Repository<AppUser>,
    @InjectRepository(MembershipPlan) private readonly plans: Repository<MembershipPlan>,
  ) {}

  /** 读取用户或访客的有效权限集（含角色表权限 + 生效套餐附赠角色权限），30s 缓存。 */
  async permissionsForPrincipal(principal: { id: string; principalType?: 'user' | 'guest'; guestId?: string; role?: string }): Promise<string[]> {
    if (principal.principalType === 'guest') {
      const guestId = principal.guestId || principal.id;
      return this.permissionsForGuest({ guestId });
    }
    return this.permissionsForUserId({ userId: principal.id });
  }

  async permissionsForUserId({ userId }: { userId: string }): Promise<string[]> {
    const user = await this.users.findOneBy({ id: userId });
    if (!user || user.status !== 'active') return [];
    const key = `u:${user.id}:${user.plan}:${user.plan_code || ''}:${user.member_until?.toISOString?.() || ''}:${(user.role_ids || []).join(',')}`;
    const hit = this.permCache.get(key);
    if (hit && hit.exp > Date.now()) return hit.perms;

    const perms = new Set<string>();
    let roleIds = (user.role_ids || []).filter(Boolean);
    if (!roleIds.length) {
      const userRole = await this.getOrCreateUserRole();
      roleIds = [userRole.id];
    }
    const roles = roleIds.length ? await this.roles.findBy({ id: In(roleIds) }) : [];
    for (const r of roles) {
      if (r.status === AccountStatus.active && r.type !== AppRoleType.guest) {
        for (const p of r.permissions || []) perms.add(p);
      }
    }

    // 会员规格生效期间可选附赠角色权限（到期自动失效，无需回收角色）
    const effectivePlan = resolveEffectivePlan({ plan: user.plan, memberUntil: user.member_until });
    if (effectivePlan === UserPlan.member) {
      const planRow = user.plan_code
        ? await this.plans.findOneBy({ code: user.plan_code })
        : await this.plans.findOneBy({ code: 'member' });
      if (planRow?.enabled && planRow.grant_role_code) {
        const grantRole = await this.roles.findOneBy({
          code: planRow.grant_role_code,
          status: AccountStatus.active,
        });
        if (grantRole && grantRole.type !== AppRoleType.guest) {
          for (const p of grantRole.permissions || []) perms.add(p);
        }
      }
    }

    const list = Array.from(perms);
    this.permCache.set(key, { exp: Date.now() + CACHE_TTL_MS, perms: list });
    return list;
  }

  async permissionsForGuest({ guestId }: { guestId: string }): Promise<string[]> {
    // 不缓存 guest 明细：直接按内置/绑定角色取权限（30s 按角色 code 缓存）
    const guest = await this.users.manager.getRepository(AppGuest).findOneBy({ id: guestId });
    if (!guest || guest.status !== 'active' || guest.bound_user_id) return [];
    const code = guest.role_code || 'GUEST';
    const key = `g:${code}`;
    const hit = this.permCache.get(key);
    if (hit && hit.exp > Date.now()) return hit.perms;
    const role = await this.roles.findOneBy({ code, status: AccountStatus.active });
    const perms = role
      ? (role.permissions || [])
      : BUILT_IN_GUEST_PERMISSIONS;
    this.permCache.set(key, { exp: Date.now() + CACHE_TTL_MS, perms });
    return perms;
  }

  async getOrCreateUserRole(): Promise<AppRole> {
    const existing = await this.roles.findOneBy({ code: APP_USER_ROLE_CODE });
    if (existing) return existing;
    return this.roles.save(
      this.roles.create({
        code: APP_USER_ROLE_CODE,
        name: '注册用户',
        description: '正式注册用户基础角色（含免费版与会员）；配额差异由会员规格决定',
        type: AppRoleType.normal,
        permissions: [...BUILT_IN_USER_PERMISSIONS],
        status: AccountStatus.active,
        built_in: true,
      }),
    );
  }

  clearCache(): void {
    this.permCache.clear();
  }
}
