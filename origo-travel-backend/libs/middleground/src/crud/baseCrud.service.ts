import { CodedError, ErrorCodeValue } from '@travel/core';
import { FindOptionsWhere, ObjectLiteral, Repository } from 'typeorm';

export interface PageQuery {
  page?: number;
  pageSize?: number;
  page_size?: number;
  keyword?: string;
}

export interface PageResult<T> {
  list: T[];
  page_info: { total: number; page: number; page_size: number };
}

export abstract class BaseCrudService<T extends ObjectLiteral & { id: string }> {
  protected abstract readonly notFoundCode: ErrorCodeValue;

  constructor(protected readonly repo: Repository<T>) {}

  /** Columns matched with ILIKE when `keyword` is given. */
  protected keywordColumns(): string[] {
    return [];
  }

  protected applyFilters(_args: {
    qb: ReturnType<Repository<T>['createQueryBuilder']>;
    query: PageQuery;
  }): void {}

  normalizePage({ query }: { query: PageQuery }) {
    let page = Number(query.page || 1);
    if (!Number.isInteger(page) || page < 1) {
      page = 1;
    }
    let pageSize = Number(query.page_size || query.pageSize || 20);
    if (!Number.isInteger(pageSize) || pageSize < 1) {
      pageSize = 20;
    }
    if (pageSize > 100) {
      pageSize = 100;
    }
    return { page, pageSize };
  }

  async list({ query }: { query: PageQuery }): Promise<PageResult<T>> {
    const { page, pageSize } = this.normalizePage({ query });
    const qb = this.repo.createQueryBuilder('e');
    const columns = this.keywordColumns();
    if (query.keyword && columns.length > 0) {
      const clause = columns.map((c) => `e.${c}::text ILIKE :kw`).join(' OR ');
      qb.andWhere(`(${clause})`, { kw: `%${query.keyword}%` });
    }
    this.applyFilters({ qb, query });
    qb.orderBy('e.created_at', 'DESC')
      .skip((page - 1) * pageSize)
      .take(pageSize);
    const [list, total] = await qb.getManyAndCount();
    return { list, page_info: { total, page, page_size: pageSize } };
  }

  async getOrFail({ id }: { id: string }): Promise<T> {
    const found = await this.repo.findOne({ where: { id } as FindOptionsWhere<T> });
    if (!found) {
      throw new CodedError({ code: this.notFoundCode });
    }
    return found;
  }

  async create({ data }: { data: Partial<T> }): Promise<T> {
    const entity = this.repo.create(data as T);
    return this.repo.save(entity);
  }

  async update({ id, data }: { id: string; data: Partial<T> }): Promise<T> {
    const entity = await this.getOrFail({ id });
    this.repo.merge(entity, data as T);
    return this.repo.save(entity);
  }

  async remove({ id }: { id: string }): Promise<{ id: string }> {
    const entity = await this.getOrFail({ id });
    await this.repo.remove(entity);
    return { id };
  }
}
