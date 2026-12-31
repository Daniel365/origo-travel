import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { CodedError, ErrorCode, ErrorCodeValue } from '@travel/core';
import { BaseCrudService, Destination, DestinationCacheService } from '@travel/middleground';
import { Repository } from 'typeorm';
import { DestinationDto } from './destinations.dto';

/** Destination knowledge base. Every write invalidates the user API's enabled-list cache. */
@Injectable()
export class DestinationsService extends BaseCrudService<Destination> {
  protected readonly notFoundCode: ErrorCodeValue = ErrorCode.DESTINATION_NOT_FOUND;

  constructor(
    @InjectRepository(Destination) repo: Repository<Destination>,
    private readonly cache: DestinationCacheService,
  ) {
    super(repo);
  }

  protected keywordColumns(): string[] {
    return ['name', 'code'];
  }

  async createDestination({ dto }: { dto: DestinationDto }): Promise<Destination> {
    await this.assertCodeFree({ code: dto.code });
    const created = await this.create({ data: dto });
    await this.cache.invalidate();
    return created;
  }

  async updateDestination({ id, dto }: { id: string; dto: DestinationDto }): Promise<Destination> {
    await this.assertCodeFree({ code: dto.code, ownId: id });
    const entity = await this.getOrFail({ id });
    // Assign rather than merge: merge would keep removed array entries of the jsonb columns.
    Object.assign(entity, dto);
    const saved = await this.repo.save(entity);
    await this.cache.invalidate();
    return saved;
  }

  async removeDestination({ id }: { id: string }): Promise<{ id: string }> {
    await this.getOrFail({ id });
    await this.repo.delete({ id });
    await this.cache.invalidate();
    return { id };
  }

  private async assertCodeFree({ code, ownId }: { code: string; ownId?: string }): Promise<void> {
    const found = await this.repo.findOneBy({ code });
    if (found && found.id !== ownId) {
      throw new CodedError({ code: ErrorCode.DESTINATION_CODE_EXISTS });
    }
  }
}
