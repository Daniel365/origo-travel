import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { CodedError, ErrorCode } from '@travel/core';
import { Attraction, PromptTemplate, RecommendedRoute } from '@travel/middleground';
import { Repository } from 'typeorm';
import { AttractionDto, PromptDto, RouteDto } from './content.dto';

@Injectable()
export class ConsoleContentService {
  constructor(
    @InjectRepository(RecommendedRoute) private readonly routes: Repository<RecommendedRoute>,
    @InjectRepository(PromptTemplate) private readonly prompts: Repository<PromptTemplate>,
    @InjectRepository(Attraction) private readonly attractions: Repository<Attraction>,
  ) {}

  listRoutes(destinationCode?: string) {
    return this.routes.find({
      where: destinationCode ? { destinationCode } : {},
      order: { sortOrder: 'ASC', createdAt: 'DESC' },
    });
  }

  createRoute(dto: RouteDto) {
    return this.routes.save(this.routes.create(dto));
  }

  async updateRoute(id: string, dto: Partial<RouteDto>) {
    const entity = await this.routes.findOne({ where: { id } });
    if (!entity) throw new CodedError({ code: ErrorCode.COMMON_NOT_FOUND });
    return this.routes.save(this.routes.merge(entity, dto));
  }

  removeRoute(id: string) {
    return this.routes.delete({ id });
  }

  listPrompts(destinationCode?: string) {
    return this.prompts.find({
      where: destinationCode ? { destinationCode } : {},
      order: { sortOrder: 'ASC', createdAt: 'DESC' },
    });
  }

  createPrompt(dto: PromptDto) {
    return this.prompts.save(this.prompts.create(dto));
  }

  async updatePrompt(id: string, dto: Partial<PromptDto>) {
    const entity = await this.prompts.findOne({ where: { id } });
    if (!entity) throw new CodedError({ code: ErrorCode.COMMON_NOT_FOUND });
    return this.prompts.save(this.prompts.merge(entity, dto));
  }

  removePrompt(id: string) {
    return this.prompts.delete({ id });
  }

  listAttractions(destinationCode?: string) {
    return this.attractions.find({
      where: destinationCode ? { destinationCode } : {},
      order: { sortOrder: 'ASC', createdAt: 'DESC' },
    });
  }

  createAttraction(dto: AttractionDto) {
    return this.attractions.save(this.attractions.create(dto));
  }

  async updateAttraction(id: string, dto: Partial<AttractionDto>) {
    const entity = await this.attractions.findOne({ where: { id } });
    if (!entity) throw new CodedError({ code: ErrorCode.COMMON_NOT_FOUND });
    return this.attractions.save(this.attractions.merge(entity, dto));
  }

  removeAttraction(id: string) {
    return this.attractions.delete({ id });
  }
}
