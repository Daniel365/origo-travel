import { Global, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Country } from '../entities/country.entity';
import { City } from '../entities/city.entity';
import { DictGroup } from '../entities/dictGroup.entity';
import { DictItem } from '../entities/dictItem.entity';
import { RegionMapping } from '../entities/regionMapping.entity';
import { UnresolvedCode } from '../entities/unresolvedCode.entity';
import { Destination } from '../entities/destination.entity';
import { Attraction } from '../entities/attraction.entity';
import { RecommendedRoute } from '../entities/recommendedRoute.entity';
import { CirclePost } from '../entities/circlePost.entity';
import { Trip } from '../entities/trip.entity';
import { AiGenerationLog } from '../entities/aiGenerationLog.entity';
import { CodeDictionaryService } from './codeDictionary.service';

/** 全局字典/国家/城市/映射模块：Console 与 App 只需在根模块 import 一次，全模块可直接注入这些 Repository。 */
@Global()
@Module({
  imports: [
    TypeOrmModule.forFeature([
      Country,
      City,
      DictGroup,
      DictItem,
      RegionMapping,
      UnresolvedCode,
      Destination,
      Attraction,
      RecommendedRoute,
      CirclePost,
      Trip,
      AiGenerationLog,
    ]),
  ],
  providers: [CodeDictionaryService],
  exports: [
    TypeOrmModule,
    CodeDictionaryService,
  ],
})
export class DictGeoModule {}
