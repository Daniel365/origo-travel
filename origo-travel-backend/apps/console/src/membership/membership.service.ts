import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { CodedError, ErrorCode, UserPlan } from '@travel/core';
import {
  AppUser,
  MEMBERSHIP_BASE_PLAN_CODE,
  MEMBERSHIP_PLAN_CODE_PATTERN,
  MembershipBenefit,
  MembershipPlan,
  UserBenefitSelection,
} from '@travel/middleground';
import { DataSource, In, QueryFailedError, Repository } from 'typeorm';
import {
  CreateBenefitDto,
  CreatePlanDto,
  PlanSpecDto,
  SavePlanDto,
  SavePlansDto,
  UpdateBenefitDto,
} from './membership.dto';

const PG_UNIQUE_VIOLATION = '23505';

export interface ConsoleMembershipPlanView {
  code: string;
  name: string;
  tagline: string;
  description: string;
  price_cny: number;
  original_price_cny: number;
  period_days: number;
  daily_generate_limit: number;
  sort_order: number;
  is_default: boolean;
  enabled: boolean;
  grant_role_code: string | null;
  created_at: string;
  updated_at: string;
}

export interface ConsoleMembershipBenefitView {
  id: string;
  code: string;
  title: string;
  description: string;
  icon: string;
  customizable: boolean;
  enabled: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

/** Operator configuration for plans and the customizable benefit catalog. */
@Injectable()
export class MembershipService {
  constructor(
    @InjectRepository(MembershipPlan) private readonly plans: Repository<MembershipPlan>,
    @InjectRepository(MembershipBenefit) private readonly benefits: Repository<MembershipBenefit>,
    private readonly dataSource: DataSource,
  ) {}

  async listPlans(): Promise<ConsoleMembershipPlanView[]> {
    const rows = await this.plans.find();
    rows.sort((a, b) => {
      if (a.code === MEMBERSHIP_BASE_PLAN_CODE) {
        return -1;
      }
      if (b.code === MEMBERSHIP_BASE_PLAN_CODE) {
        return 1;
      }
      return a.sort_order - b.sort_order || a.code.localeCompare(b.code);
    });
    return rows.map((plan) => this.planView({ plan }));
  }

  /** Full-catalog save (shen-quan SpecForm style): create/update/remove specs in one transaction. */
  async savePlans({ plans }: SavePlansDto): Promise<ConsoleMembershipPlanView[]> {
    if (!Array.isArray(plans) || plans.length === 0) {
      throw this.validation();
    }
    const codes = plans.map((item) => item.code);
    if (new Set(codes).size !== codes.length) {
      throw this.validation();
    }
    const baseline = plans.find((item) => item.code === MEMBERSHIP_BASE_PLAN_CODE);
    if (!baseline || baseline.price_cny !== 0 || baseline.period_days !== 0) {
      throw this.validation();
    }
    const defaults = plans.filter(
      (item) => item.code !== MEMBERSHIP_BASE_PLAN_CODE && item.enabled && item.is_default,
    );
    if (defaults.length !== 1) {
      throw this.validation();
    }

    await this.dataSource.transaction(async (manager) => {
      const repo = manager.getRepository(MembershipPlan);
      const existing = await repo.find();
      const byCode = new Map(existing.map((row) => [row.code, row]));
      const incoming = new Set(codes);
      const removed = existing
        .filter((row) => row.code !== MEMBERSHIP_BASE_PLAN_CODE && !incoming.has(row.code))
        .map((row) => row.code);

      for (const spec of plans) {
        const isBase = spec.code === MEMBERSHIP_BASE_PLAN_CODE;
        const row = byCode.get(spec.code) || repo.create({ code: spec.code });
        row.name = spec.name;
        row.tagline = spec.tagline || '';
        row.description = spec.description || '';
        row.price_cny = isBase ? 0 : spec.price_cny;
        row.original_price_cny = isBase ? 0 : spec.original_price_cny || 0;
        row.period_days = isBase ? 0 : spec.period_days;
        row.daily_generate_limit = spec.daily_generate_limit;
        row.sort_order = spec.sort_order || 0;
        row.is_default = isBase ? false : Boolean(spec.is_default);
        row.enabled = spec.enabled;
        row.grant_role_code = spec.grant_role_code || null;
        await repo.save(row);
      }

      if (removed.length > 0) {
        await manager
          .getRepository(AppUser)
          .update(
            { plan_code: In(removed) },
            { plan_code: null, plan: UserPlan.free, member_until: null },
          );
        await repo.delete(removed);
      }
    });
    return this.listPlans();
  }

  async createPlan({ dto }: { dto: CreatePlanDto }): Promise<ConsoleMembershipPlanView> {
    this.assertPlanCode(dto.code);
    if (dto.code === MEMBERSHIP_BASE_PLAN_CODE || (await this.plans.existsBy({ code: dto.code }))) {
      throw new CodedError({ code: ErrorCode.MEMBERSHIP_PLAN_CODE_EXISTS });
    }
    try {
      return await this.dataSource.transaction(async (manager) => {
        const repo = manager.getRepository(MembershipPlan);
        const hasDefault = await repo.existsBy({ is_default: true });
        const isDefault = dto.is_default ?? !hasDefault;
        if (isDefault) {
          await repo.update({ is_default: true }, { is_default: false });
        }
        const row = repo.create({
          code: dto.code,
          name: dto.name,
          tagline: dto.tagline || '',
          description: dto.description || '',
          price_cny: dto.price_cny,
          original_price_cny: dto.original_price_cny || 0,
          period_days: dto.period_days,
          daily_generate_limit: dto.daily_generate_limit,
          sort_order: dto.sort_order || 0,
          is_default: isDefault,
          enabled: dto.enabled,
          grant_role_code: dto.grant_role_code || null,
        });
        return this.planView({ plan: await repo.save(row) });
      });
    } catch (err) {
      if (this.isUniqueViolation({ err })) {
        throw new CodedError({ code: ErrorCode.MEMBERSHIP_PLAN_CODE_EXISTS });
      }
      throw err;
    }
  }

  async savePlan({
    code,
    dto,
  }: {
    code: string;
    dto: SavePlanDto;
  }): Promise<ConsoleMembershipPlanView> {
    this.assertPlanCode(code);
    const isBase = code === MEMBERSHIP_BASE_PLAN_CODE;
    if (!isBase && (await this.plans.existsBy({ code })) === false) {
      return this.createPlan({ dto: { ...dto, code } });
    }
    let plan = await this.plans.findOneBy({ code });
    if (plan) {
      plan.name = dto.name;
      if (dto.tagline !== undefined && dto.tagline !== null) {
        plan.tagline = dto.tagline;
      }
      if (dto.description !== undefined && dto.description !== null) {
        plan.description = dto.description;
      }
      plan.price_cny = dto.price_cny;
      plan.original_price_cny = isBase ? 0 : dto.original_price_cny || 0;
      plan.period_days = dto.period_days;
      plan.daily_generate_limit = dto.daily_generate_limit;
      if (dto.sort_order !== undefined) {
        plan.sort_order = dto.sort_order;
      }
      if (dto.is_default !== undefined && !isBase) {
        plan.is_default = dto.is_default;
      }
      plan.enabled = dto.enabled;
      plan.grant_role_code = dto.grant_role_code || null;
    } else {
      plan = this.plans.create({
        code,
        name: dto.name,
        tagline: dto.tagline || '',
        description: dto.description || '',
        price_cny: dto.price_cny,
        original_price_cny: isBase ? 0 : dto.original_price_cny || 0,
        period_days: dto.period_days,
        daily_generate_limit: dto.daily_generate_limit,
        sort_order: dto.sort_order || 0,
        is_default: dto.is_default || false,
        enabled: dto.enabled,
        grant_role_code: dto.grant_role_code || null,
      });
    }
    const saved = await this.dataSource.transaction(async (manager) => {
      const repo = manager.getRepository(MembershipPlan);
      if (plan.is_default) {
        await repo.update({ is_default: true }, { is_default: false });
      }
      return repo.save(plan);
    });
    return this.planView({ plan: saved });
  }

  async removePlan({ code }: { code: string }): Promise<{ code: string }> {
    this.assertPlanCode(code);
    if (code === MEMBERSHIP_BASE_PLAN_CODE) {
      throw this.validation();
    }
    await this.dataSource.transaction(async (manager) => {
      const repo = manager.getRepository(MembershipPlan);
      if (!(await repo.existsBy({ code }))) {
        throw new CodedError({ code: ErrorCode.COMMON_NOT_FOUND });
      }
      await manager
        .getRepository(AppUser)
        .update({ plan_code: code }, { plan_code: null, plan: UserPlan.free, member_until: null });
      await repo.delete({ code });
    });
    return { code };
  }

  async listBenefits(): Promise<ConsoleMembershipBenefitView[]> {
    const rows = await this.benefits.find({ order: { sort_order: 'ASC', created_at: 'ASC' } });
    return rows.map((benefit) => this.benefitView({ benefit }));
  }

  async createBenefit({ dto }: { dto: CreateBenefitDto }): Promise<ConsoleMembershipBenefitView> {
    if (await this.benefits.existsBy({ code: dto.code })) {
      throw new CodedError({ code: ErrorCode.MEMBERSHIP_BENEFIT_CODE_EXISTS });
    }
    const entity = this.benefits.create({
      code: dto.code,
      title: dto.title,
      description: dto.description || '',
      icon: dto.icon || 'star',
      customizable: dto.customizable ?? false,
      enabled: dto.enabled ?? true,
      sort_order: dto.sort_order ?? 0,
    });
    try {
      const saved = await this.benefits.save(entity);
      return this.benefitView({ benefit: saved });
    } catch (err) {
      if (this.isUniqueViolation({ err })) {
        throw new CodedError({ code: ErrorCode.MEMBERSHIP_BENEFIT_CODE_EXISTS });
      }
      throw err;
    }
  }

  async updateBenefit({
    id,
    dto,
  }: {
    id: string;
    dto: UpdateBenefitDto;
  }): Promise<ConsoleMembershipBenefitView> {
    const benefit = await this.benefits.findOneBy({ id });
    if (!benefit) {
      throw new CodedError({ code: ErrorCode.COMMON_NOT_FOUND });
    }
    if (dto.title !== undefined) {
      benefit.title = dto.title;
    }
    if (dto.description !== undefined && dto.description !== null) {
      benefit.description = dto.description;
    }
    if (dto.icon !== undefined && dto.icon !== null) {
      benefit.icon = dto.icon;
    }
    if (dto.customizable !== undefined) {
      benefit.customizable = dto.customizable;
    }
    if (dto.enabled !== undefined) {
      benefit.enabled = dto.enabled;
    }
    if (dto.sort_order !== undefined) {
      benefit.sort_order = dto.sort_order;
    }
    const saved = await this.benefits.save(benefit);
    return this.benefitView({ benefit: saved });
  }

  async removeBenefit({ id }: { id: string }): Promise<{ id: string }> {
    await this.dataSource.transaction(async (manager) => {
      const benefitRepo = manager.getRepository(MembershipBenefit);
      const benefit = await benefitRepo.findOneBy({ id });
      if (!benefit) {
        throw new CodedError({ code: ErrorCode.COMMON_NOT_FOUND });
      }
      await manager.getRepository(UserBenefitSelection).delete({ benefit_id: id });
      await benefitRepo.delete({ id });
    });
    return { id };
  }

  private isUniqueViolation({ err }: { err: unknown }): boolean {
    const driver = err instanceof QueryFailedError && (err.driverError as { code?: string });
    return Boolean(driver && driver.code === PG_UNIQUE_VIOLATION);
  }

  private assertPlanCode(code: string): void {
    if (!MEMBERSHIP_PLAN_CODE_PATTERN.test(code)) {
      throw this.validation();
    }
  }

  private validation(): CodedError {
    return new CodedError({ code: ErrorCode.COMMON_VALIDATION_FAILED });
  }

  private planView({ plan }: { plan: MembershipPlan }): ConsoleMembershipPlanView {
    return {
      code: plan.code,
      name: plan.name,
      tagline: plan.tagline,
      description: plan.description,
      price_cny: plan.price_cny,
      original_price_cny: plan.original_price_cny,
      period_days: plan.period_days,
      daily_generate_limit: plan.daily_generate_limit,
      sort_order: plan.sort_order,
      is_default: plan.is_default,
      enabled: plan.enabled,
      grant_role_code: plan.grant_role_code || null,
      created_at: plan.created_at.toISOString(),
      updated_at: plan.updated_at.toISOString(),
    };
  }

  private benefitView({ benefit }: { benefit: MembershipBenefit }): ConsoleMembershipBenefitView {
    return {
      id: benefit.id,
      code: benefit.code,
      title: benefit.title,
      description: benefit.description,
      icon: benefit.icon,
      customizable: benefit.customizable,
      enabled: benefit.enabled,
      sort_order: benefit.sort_order,
      created_at: benefit.created_at.toISOString(),
      updated_at: benefit.updated_at.toISOString(),
    };
  }
}
