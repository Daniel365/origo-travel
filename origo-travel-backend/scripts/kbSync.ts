/**
 * 目的地知识库多源采集 CLI（方案见 docs/destination-kb-data-sources.md 与 docs/kb-auto-collect-audit.md）。
 * 默认行为（对齐 shen-quan 审核流）：
 *   采集结果写入审核表 destination_kb_audit（audit_status='pending_review'，同目的地旧待审自动置为 canceled），
 *   同时输出本地草稿 JSON 与 Markdown 预览到 scripts/kb/out；由运营在管理端「知识库审核」菜单勾选通过后落正式库。
 * 加 --apply：保留旧版运维直写逃生门，直接更新已存在目的地的白名单字段（rainyMonths / FX 汇率 tips / keywords / sourceMeta），
 *   永不自动覆盖人工维护的 visa 正文；POI 景点直写仍需同时加 --import-pois。
 *
 * 用法：
 *   pnpm kb:sync -- --only=MY,JP
 *   pnpm kb:sync -- --only=MY --sources=wikidata,wikivoyage,climate,fx,poi
 *   pnpm kb:sync -- --only=MY --apply   （直写白名单字段，不进审核队列）
 */
import 'reflect-metadata';
import {
  assertEnv,
  collectKbDraft,
  DatabaseConfig,
  Destination,
  envFiles,
  KbSourceKey,
  KB_SOURCE_OPTIONS,
  submitKbAuditDraft,
} from '@travel/middleground';
import { existsSync } from 'fs';
import { mkdir, writeFile } from 'fs/promises';
import { join } from 'path';
import { DataSource } from 'typeorm';
import { Attraction } from '../libs/middleground/src/entities/attraction.entity';
import { buildPoiCode, normalizePoiCategory } from '../libs/middleground/src/kb/kbCollect';

function parseArgs() {
  const args = process.argv.slice(2);
  const val = (prefix: string) => {
    const hit = args.find((a) => a.startsWith(`${prefix}=`));
    return hit ? hit.slice(prefix.length + 1) : '';
  };
  const only = (val('--only') || process.env.KB_ONLY || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const defaultSources = KB_SOURCE_OPTIONS.filter((s) => s.default_enabled).map((s) => s.key);
  const sources = (val('--sources') || defaultSources.join(','))
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean) as KbSourceKey[];
  return { only, sources, apply: args.includes('--apply'), importPois: args.includes('--import-pois') };
}

async function main() {
  envFiles()
    .filter((file) => existsSync(file))
    .forEach((file) => process.loadEnvFile(file));
  assertEnv({ keys: ['DB_PASSWORD'] });
  const { only, sources, apply, importPois } = parseArgs();

  const dataSource = new DataSource(DatabaseConfig.options({ synchronize: false }));
  await dataSource.initialize();
  const repo = dataSource.getRepository(Destination);
  const attractionRepo = dataSource.getRepository(Attraction);
  const outDir = join(__dirname, 'kb', 'out');
  await mkdir(outDir, { recursive: true });
  const now = new Date().toISOString();

  try {
    const all = await repo.find();
    const aliasCode: Record<string, string> = { MY: 'malaysia' };
    const targets = only.length
      ? Array.from(
          new Set(only.map((arg) => (aliasCode[arg.toUpperCase()] || arg).toLowerCase())),
        )
          .map((key) => all.find((d) => d.code.toLowerCase() === key || d.name === key))
          .filter((r): r is Destination => Boolean(r))
      : all.filter((d) => d.enabled);
    if (!targets.length) {
      console.log(`未在 destination_country 找到目标（only=${only.join(',') || 'all'}），跳过。`);
      return;
    }

    const reportLines: string[] = [
      `# 目的地知识库同步预览报告`,
      ``,
      `- 生成时间：${now}`,
      `- 模式：${apply ? 'APPLY（直写白名单字段）' : 'SUBMIT-TO-AUDIT（提交审核表待人工审核）'}`,
      `- 数据源：${sources.join(', ')}`,
      ``,
    ];

    for (const dest of targets) {
      console.log(`\n=== [${dest.code}] ${dest.name} ===`);
      const draft = await collectKbDraft({
        dest,
        sources,
        onLog: (m) => console.log(m),
      });

      await writeFile(join(outDir, `${dest.code}.draft.json`), JSON.stringify(draft, null, 2), 'utf8');
      if (draft.raw.poiCandidates?.length) {
        await writeFile(
          join(outDir, `${dest.code}.pois.json`),
          JSON.stringify(draft.raw.poiCandidates, null, 2),
          'utf8',
        );
      }

      if (apply) {
        // 运维显式直写：仍绝不触碰 visa / geoRule / hotels 等人工字段
        if (draft.applyWhitelist.rainyMonths?.length) dest.rainy_months = draft.applyWhitelist.rainyMonths;
        if (draft.applyWhitelist.fxTip) {
          const tips = (dest.tips || []).filter((t) => !/汇率|货币与汇率|exchange rate/i.test(t.label));
          dest.tips = [...tips, draft.applyWhitelist.fxTip];
        }
        if (draft.applyWhitelist.keywordsToAppend?.length) {
          dest.keywords = Array.from(new Set([...(dest.keywords || []), ...draft.applyWhitelist.keywordsToAppend]));
        }
        dest.source_meta = { ...(dest.source_meta || {}), ...draft.provenance };
        await repo.save(dest);
        console.log(`已直写 ${dest.code}（白名单字段 + sourceMeta）`);
        if (importPois) {
          let added = 0;
          for (const p of draft.raw.poiCandidates || []) {
            const code = buildPoiCode(dest.code, p);
            const name = p.name.slice(0, 160);
            if ((await attractionRepo.findOneBy({ code })) || (await attractionRepo.findOneBy({ destination_code: dest.code, name }))) {
              continue;
            }
            await attractionRepo.save(
              attractionRepo.create({
                code,
                destination_code: dest.code,
                region_code: '',
                name,
                category: normalizePoiCategory(p.category),
                summary: p.summaryDraft.slice(0, 600),
                recommended_min: 120,
                tags: p.nameEn ? [p.nameEn] : [],
                lat: p.lat,
                lng: p.lng,
                opening_hours: '',
                source_url: p.sourceUrl.slice(0, 512),
                source_meta: {
                  [p.osmType === 'wikidata' ? 'wikidata' : 'osm']: {
                    source: p.osmType === 'wikidata' ? 'Wikidata SPARQL（CC0）' : 'OpenStreetMap / Overpass（ODbL）',
                    sourceUrl: p.sourceUrl,
                    fetchedAt: now,
                    note: p.osmType === 'wikidata' ? `Wikidata ${p.wikidataQid || ''}` : `OSM ${p.osmKey}`,
                  },
                },
                enabled: true,
                sort_order: 100,
              }),
            );
            added += 1;
          }
          console.log(`POI 直写 destination_attraction 新增 ${added} 个`);
        }
      } else {
        const audit = await submitKbAuditDraft({
          dataSource,
          dest,
          draft,
          triggerType: 'cli',
        });
        console.log(
          `已提交审核单 #v${audit.version}（id=${audit.id}）：字段变更 ${audit.payload.fieldChanges.length} 项、候选 POI ${audit.payload.poiCandidates.length} 个。请在管理端「知识库审核」菜单审核。`,
        );
      }

      const wd = draft.raw.wikidata;
      const wv = draft.raw.wikivoyage;
      const wiki = draft.raw.wikipedia;
      const forecast = draft.raw.forecast;
      const pois = draft.raw.poiCandidates || [];
      reportLines.push(
        `## ${dest.code} ${dest.name}`,
        `- Wikidata：${wd ? `${wd.qid}（${wd.enName}），货币 ${wd.currencyCode}` : '未命中'}`,
        `- 汇率：${draft.applyWhitelist.fxTip ? draft.applyWhitelist.fxTip.value : '未获取'}`,
        `- 雨季月份：${draft.applyWhitelist.rainyMonths?.join(', ') || '未计算'}`,
        `- 维基导游：${wv ? `${wv.sourceUrl}（参考段落：${Object.keys(wv.sections).join(', ')}）` : '未获取'}`,
        `- Wikipedia 摘要：${wiki ? `[${wiki.lang}《${wiki.title}》](${wiki.sourceUrl})（${wiki.extract.length} 字）` : '未获取'}`,
        `- 14日天气趋势：${forecast?.days.length ? `${forecast.days[0].date} 起 ${forecast.days.length} 天` : '未获取'}`,
        `- 候选 POI 景点：${pois.length} 个`,
        draft.errors.length ? `- 异常记录：${draft.errors.join('；')}` : '- 异常记录：无',
        ``,
      );
    }

    await writeFile(join(outDir, 'report.md'), reportLines.join('\n'), 'utf8');
    console.log(`\n草稿与报告已输出至 ${outDir}`);
  } finally {
    await dataSource.destroy();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
