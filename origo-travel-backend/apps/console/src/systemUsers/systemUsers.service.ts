import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { AccountStatus, CodedError, ConsoleRole, ErrorCode, ErrorCodeValue } from '@travel/core';
import {
  BaseCrudService,
  ConsoleUser,
  PageQuery,
  PageResult,
  PasswordService,
} from '@travel/middleground';
import { Repository, SelectQueryBuilder } from 'typeorm';

export interface SystemUserView {
  id: string;
  username: string;
  role: ConsoleRole;
  status: AccountStatus;
  email: string | null;
  created_at: Date;
  updated_at: Date;
}

interface SystemUserQuery extends PageQuery {
  status?: string;
  role?: string;
}

/** Backend operator accounts (console_user), distinct from C-end app users. */
@Injectable()
export class SystemUsersService extends BaseCrudService<ConsoleUser> {
  protected readonly notFoundCode: ErrorCodeValue = ErrorCode.CONSOLE_USER_NOT_FOUND;

  constructor(
    @InjectRepository(ConsoleUser) repo: Repository<ConsoleUser>,
    private readonly passwords: PasswordService,
  ) {
    super(repo);
  }

  protected keywordColumns(): string[] {
    return ['username', 'email'];
  }

  protected applyFilters({
    qb,
    query,
  }: {
    qb: SelectQueryBuilder<ConsoleUser>;
    query: SystemUserQuery;
  }) {
    if (query.status) {
      qb.andWhere('e.status = :status', { status: query.status });
    }
    if (query.role) {
      qb.andWhere('e.role = :role', { role: query.role });
    }
  }

  async listUsers({ query }: { query: SystemUserQuery }): Promise<PageResult<SystemUserView>> {
    const { list, page_info } = await this.list({ query });
    return { list: list.map((user) => this.view({ user })), page_info };
  }

  async createUser({
    username,
    password,
    role,
    email,
  }: {
    username: string;
    password: string;
    role: ConsoleRole;
    email?: string | null;
  }): Promise<SystemUserView> {
    await this.assertUsernameAvailable({ username });
    const normalizedEmail = email ? email.trim().toLowerCase() : null;
    if (normalizedEmail) {
      await this.assertEmailAvailable({ email: normalizedEmail });
    }
    const passwordHash = await this.passwords.hash({ plain: password });
    const saved = await super.create({
      data: this.repo.create({
        username,
        password_hash: passwordHash,
        role,
        status: AccountStatus.active,
        email: normalizedEmail,
        email_verified_at: normalizedEmail ? new Date() : null,
      }),
    });
    return this.view({ user: saved });
  }

  async updateUser({
    id,
    operatorId,
    data,
  }: {
    id: string;
    operatorId: string;
    data: {
      username?: string;
      role?: ConsoleRole;
      status?: AccountStatus;
      password?: string;
      email?: string | null;
    };
  }): Promise<SystemUserView> {
    const user = await this.getOrFail({ id });
    if (data.username !== undefined && data.username !== user.username) {
      await this.assertUsernameAvailable({ username: data.username });
      user.username = data.username;
    }
    if (data.email !== undefined) {
      const normalized = data.email ? data.email.trim().toLowerCase() : null;
      if (normalized !== user.email) {
        if (normalized) {
          await this.assertEmailAvailable({ email: normalized });
        }
        user.email = normalized;
        user.email_verified_at = normalized ? new Date() : null;
      }
    }
    const demotingSelf =
      id === operatorId &&
      ((data.role !== undefined && data.role !== ConsoleRole.admin) ||
        (data.status !== undefined && data.status !== AccountStatus.active));
    if (demotingSelf) {
      throw new CodedError({ code: ErrorCode.COMMON_VALIDATION_FAILED });
    }
    const losesAdmin =
      (data.role !== undefined && data.role !== ConsoleRole.admin) ||
      (data.status !== undefined && data.status !== AccountStatus.active);
    if (losesAdmin && user.role === ConsoleRole.admin && user.status === AccountStatus.active) {
      await this.assertAnotherActiveAdmin({ excludeId: id });
    }
    if (data.role !== undefined) {
      user.role = data.role;
    }
    if (data.status !== undefined) {
      user.status = data.status;
    }
    if (data.password !== undefined) {
      user.password_hash = await this.passwords.hash({ plain: data.password });
    }
    const saved = await this.repo.save(user);
    return this.view({ user: saved });
  }

  async remove({ id, operatorId }: { id: string; operatorId: string }): Promise<{ id: string }> {
    if (id === operatorId) {
      throw new CodedError({ code: ErrorCode.COMMON_VALIDATION_FAILED });
    }
    const user = await this.getOrFail({ id });
    if (user.role === ConsoleRole.admin && user.status === AccountStatus.active) {
      await this.assertAnotherActiveAdmin({ excludeId: id });
    }
    await this.repo.remove(user);
    return { id };
  }

  private async assertUsernameAvailable({ username }: { username: string }): Promise<void> {
    if (await this.repo.existsBy({ username })) {
      throw new CodedError({ code: ErrorCode.CONSOLE_USERNAME_EXISTS });
    }
  }

  private async assertEmailAvailable({ email }: { email: string }): Promise<void> {
    if (await this.repo.existsBy({ email })) {
      throw new CodedError({ code: ErrorCode.CONSOLE_EMAIL_EXISTS });
    }
  }

  private async assertAnotherActiveAdmin({ excludeId }: { excludeId: string }): Promise<void> {
    const count = await this.repo
      .createQueryBuilder('e')
      .where('e.role = :role AND e.status = :status AND e.id <> :excludeId', {
        role: ConsoleRole.admin,
        status: AccountStatus.active,
        excludeId,
      })
      .getCount();
    if (count === 0) {
      throw new CodedError({ code: ErrorCode.COMMON_VALIDATION_FAILED });
    }
  }

  private view({ user }: { user: ConsoleUser }): SystemUserView {
    return {
      id: user.id,
      username: user.username,
      role: user.role,
      status: user.status,
      email: user.email,
      created_at: user.created_at,
      updated_at: user.updated_at,
    };
  }
}
