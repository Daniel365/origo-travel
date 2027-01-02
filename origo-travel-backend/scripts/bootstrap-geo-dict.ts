import 'reflect-metadata';
import * as dotenv from 'dotenv';
dotenv.config({ path: '.env.development' });
import { DataSource } from 'typeorm';
import { Test } from '@nestjs/testing';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DatabaseConfig } from '../libs/middleground/src/config/databaseConfig';
import { ENTITIES } from '../libs/middleground/src/entities';
import {
  Country,
  City,
  DictGroup,
  DictItem,
  RegionMapping,
  UnresolvedCode,
} from '../libs/middleground/src/entities';
import { DictGeoModule } from '../libs/middleground/src/dict/dictGeo.module';
import { CodeDictionaryService } from '../libs/middleground/src/dict/codeDictionary.service';

async function main() {
  process.env.DB_HOST = process.env.DB_HOST || '127.0.0.1';
  process.env.DB_PORT = process.env.DB_PORT || '54330';
  process.env.DB_NAME = process.env.DB_NAME || 'travel';
  process.env.DB_USER = process.env.DB_USER || 'postgres';
  process.env.DB_PASSWORD = process.env.DB_PASSWORD || 'travel_dev';

  // 1. 存量表精准加/删列（只动本次改造字段）
  const ds = new DataSource(DatabaseConfig.options({ synchronize: false }));
  await ds.initialize();
  await ds.query(`
    ALTER TABLE destination_country
      ADD COLUMN IF NOT EXISTS iso2 varchar(2) NOT NULL DEFAULT '',
      ADD COLUMN IF NOT EXISTS continent_code varchar(8) NOT NULL DEFAULT '',
      ADD COLUMN IF NOT EXISTS subregion_code varchar(32) NOT NULL DEFAULT '',
      DROP COLUMN IF EXISTS region_groups;
    ALTER TABLE ai_generation_log ADD COLUMN IF NOT EXISTS destination_code varchar(64) NOT NULL DEFAULT '';
    ALTER TABLE destination_route ADD COLUMN IF NOT EXISTS city_codes jsonb NOT NULL DEFAULT '[]'::jsonb;
    ALTER TABLE destination_attraction ADD COLUMN IF NOT EXISTS city_code varchar(80) NOT NULL DEFAULT '';
  `);
  console.log('[1/4] Existing table DDL applied.');

  // 2. 6 张新表已由 db:init 全实体同步创建，此处不执行 drop 同步
  await ds.destroy();

  // 3. 通过真实 Nest DI 跑字典种子 + GeoNames 全球同步
  const options = DatabaseConfig.options({ synchronize: false });
  const moduleRef = await Test.createTestingModule({
    imports: [TypeOrmModule.forRoot({ ...(options as any), autoLoadEntities: true }), DictGeoModule],
  }).compile();
  await moduleRef.init();
  const codeDict = moduleRef.get(CodeDictionaryService, { strict: false });

  const seeds = await codeDict.ensureDictSeeds();
  console.log('[3/4] Dict seeds:', seeds);

  const skipGeo = process.env.SKIP_GEO_SYNC === 'true';
  if (!skipGeo) {
    const geo = await codeDict.syncGeoNames({});
    console.log('[4/4] GeoNames sync:', geo);
  }
  const rescan = await codeDict.rescanAndNormalize({ limit: 100000 });
  console.log('Rescan:', rescan);
  console.log('Overview:', await codeDict.getOverview());
  await moduleRef.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
