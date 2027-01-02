import 'reflect-metadata';
import * as dotenv from 'dotenv';
dotenv.config({ path: '.env.development' });
import { Test } from '@nestjs/testing';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DatabaseConfig } from '../libs/middleground/src/config/databaseConfig';
import { ENTITIES } from '../libs/middleground/src/entities';
import { Attraction, Destination, RecommendedRoute } from '../libs/middleground/src/entities';
import { DictGeoModule } from '../libs/middleground/src/dict/dictGeo.module';
import { CodeDictionaryService } from '../libs/middleground/src/dict/codeDictionary.service';

async function main() {
  const moduleRef = await Test.createTestingModule({
    imports: [TypeOrmModule.forRoot({ ...(DatabaseConfig.options({ synchronize: false }) as any), autoLoadEntities: true }), DictGeoModule],
  }).compile();
  await moduleRef.init();
  const svc = moduleRef.get(CodeDictionaryService, { strict: false });
  for (const raw of ['MY', 'MYS', 'malaysia', '马来西亚', '大马', 'th', '泰国', 'sg', '新加坡', 'jp']) {
    const c = await svc.resolveCountry(raw);
    console.log('country', raw, '=>', c ? `${c.code} / ${c.iso2} / ${c.name_zh} / ${c.continent_code} / ${c.subregion_code}` : null);
  }
  for (const [name, cc] of [['吉隆坡', 'MY'], ['槟城', 'MY'], ['乔治市', 'MY'], ['亚庇', 'MY'], ['沙巴', 'MY'], ['兰卡威', 'MY'], ['曼谷', 'TH'], ['Tokyo', 'JP']] as Array<[string, string]>) {
    const c = await svc.resolveCity(name, cc);
    console.log('city', name, cc, '=>', c ? `${c.code} / ${c.name} / ${c.name_zh} / ${c.country_code}` : null);
  }
  const attrRepo = moduleRef.get('AttractionRepository') as any;
  const aRepo = (svc as any).attractionRepo;
  const attrs = await aRepo.find();
  console.log('attractions after rescan:', attrs.map((a: Attraction) => ({ code: a.code, name: a.name, cat: a.category, city: a.city_code, dest: a.destination_code })));
  const rRepo = (svc as any).routeRepo || (svc as any).recommendedRouteRepo;
  if (rRepo) {
    const routes = await rRepo.find();
    console.log('routes after rescan:', routes.map((r: RecommendedRoute) => ({ theme: r.theme, cities: r.cities, city_codes: r.city_codes, dest: r.destination_code })));
  }
  await moduleRef.close();
}
main().catch((e) => { console.error(e); process.exit(1); });
