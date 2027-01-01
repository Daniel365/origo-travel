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
  priceCny: number;
  originalPriceCny: number;
  periodDays: number;
  dailyGenerateLimit: number;
  sortOrder: number;
  isDefault: boolean;
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ConsoleMembershipBenefitView {
  id: string;
  code: string;
  title: string;
  description: string;
  icon: string;
  customizable: boolean;
  enabled: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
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
      return a.sortOrder - b.sortOrder || a.code.localeCompare(b.code);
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
    if (!baseline || baseline.priceCny !== 0 || baseline.periodDays !== 0) {
      throw this.validation();
    }
    const defaults = plans.filter(
      (item) => item.code !== MEMBERSHIP_BASE_PLAN_CODE && item.enabled && item.isDefault,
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
        row.priceCny = isBase ? 0 : spec.priceCny;
        row.originalPriceCny = isBase ? 0 : spec.originalPriceCny || 0;
        row.periodDays = isBase ? 0 : spec.periodDays;
        row.dailyGenerateLimit = spec.dailyGenerateLimit;
        row.sortOrder = spec.sortOrder || 0;
        row.isDefault = isBase ? false : Boolean(spec.isDefault);
        row.enabled = spec.enabled;
        await repo.save(row);
      }

      if (removed.length > 0) {
        await manager
          .getRepository(AppUser)
          .update(
            { planCode: In(removed) },
            { planCode: null, plan: UserPlan.free, memberUntil: null },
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
        const hasDefault = await repo.existsBy({ isDefault: true });
        const isDefault = dto.isDefault ?? !hasDefault;
        if (isDefault) {
          await repo.update({ isDefault: true }, { isDefault: false });
        }
        const row = repo.create({
          code: dto.code,
          name: dto.name,
          tagline: dto.tagline || '',
          description: dto.description || '',
          priceCny: dto.priceCny,
          originalPriceCny: dto.originalPriceCny || 0,
          periodDays: dto.periodDays,
          dailyGenerateLimit: dto.dailyGenerateLimit,
          sortOrder: dto.sortOrder || 0,
          isDefault,
          enabled: dto.enabled,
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
      plan.priceCny = dto.priceCny;
      plan.originalPriceCny = isBase ? 0 : dto.originalPriceCny || 0;
      plan.periodDays = dto.periodDays;
      plan.dailyGenerateLimit = dto.dailyGenerateLimit;
      if (dto.sortOrder !== undefined) {
        plan.sortOrder = dto.sortOrder;
      }
      if (dto.isDefault !== undefined && !isBase) {
        plan.isDefault = dto.isDefault;
      }
      plan.enabled = dto.enabled;
    } else {
      plan = this.plans.create({
        code,
        name: dto.name,
        tagline: dto.tagline || '',
        description: dto.description || '',
        priceCny: dto.priceCny,
        originalPriceCny: isBase ? 0 : dto.originalPriceCny || 0,
        periodDays: dto.periodDays,
        dailyGenerateLimit: dto.dailyGenerateLimit,
        sortOrder: dto.sortOrder || 0,
        isDefault: dto.isDefault || false,
        enabled: dto.enabled,
      });
    }
    const saved = await this.dataSource.transaction(async (manager) => {
      const repo = manager.getRepository(MembershipPlan);
      if (plan.isDefault) {
        await repo.update({ isDefault: true }, { isDefault: false });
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
        .update({ planCode: code }, { planCode: null, plan: UserPlan.free, memberUntil: null });
      await repo.delete({ code });
    });
    return { code };
  }

  async listBenefits(): Promise<ConsoleMembershipBenefitView[]> {
    const rows = await this.benefits.find({ order: { sortOrder: 'ASC', createdAt: 'ASC' } });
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
      sortOrder: dto.sortOrder ?? 0,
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
    if (dto.sortOrder !== undefined) {
      benefit.sortOrder = dto.sortOrder;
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
      await manager.getRepository(UserBenefitSelection).delete({ benefitId: id });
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
      priceCny: plan.priceCny,
      originalPriceCny: plan.originalPriceCny,
      periodDays: plan.periodDays,
      dailyGenerateLimit: plan.dailyGenerateLimit,
      sortOrder: plan.sortOrder,
      isDefault: plan.isDefault,
      enabled: plan.enabled,
      createdAt: plan.createdAt.toISOString(),
      updatedAt: plan.updatedAt.toISOString(),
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
      sortOrder: benefit.sortOrder,
      createdAt: benefit.createdAt.toISOString(),
      updatedAt: benefit.updatedAt.toISOString(),
    };
  }
}
