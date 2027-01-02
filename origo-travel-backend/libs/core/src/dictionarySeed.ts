/** 标准字典分组与内置字典项种子（code 入库、label 展示、aliases 兼容脏数据源）。 */
export const DICT_GROUPS = {
  poiCategory: 'poi_category',
  destinationCategory: 'destination_category',
  continent: 'continent',
  currency: 'currency',
  language: 'language',
  preferenceOption: 'preference_option',
  circleType: 'circle_type',
} as const;

export type DictGroupCode = (typeof DICT_GROUPS)[keyof typeof DICT_GROUPS] | (string & {});

export interface DictGroupSeed {
  code: string;
  name: string;
  description: string;
  value_type?: string;
  builtin?: boolean;
  sort_order: number;
}

export const DEFAULT_DICT_GROUP_SEEDS: DictGroupSeed[] = [
  { code: DICT_GROUPS.poiCategory, name: '景点类别', description: '景点/POI 标准分类编码；destination_attraction.category 只存这里的 code', sort_order: 10 },
  { code: DICT_GROUPS.destinationCategory, name: '目的地/路线主题', description: '路线 theme 与目的地主题标签；destination_route.theme 存这里的 code', sort_order: 20 },
  { code: DICT_GROUPS.continent, name: '大洲编码', description: 'continent_code（AS/EU/NA/SA/AF/OC/AN）', sort_order: 30 },
  { code: DICT_GROUPS.currency, name: '币种编码', description: 'ISO 4217 币种编码（CNY/MYR/THB 等）', sort_order: 40 },
  { code: DICT_GROUPS.language, name: '语言编码', description: 'ISO 639 / BCP-47 语言编码', sort_order: 50 },
  { code: DICT_GROUPS.preferenceOption, name: '出行偏好选项', description: '用户出行偏好标签选项（对齐 siteConfig preferenceOptions）', sort_order: 60 },
  { code: DICT_GROUPS.circleType, name: '圈子动态类型', description: '圈子动态类型（对齐 siteConfig circleTypes）', sort_order: 70 },
];

export interface DictItemSeed {
  group_code: string;
  code: string;
  name_zh: string;
  name_zh_hant?: string;
  name_en?: string;
  value?: string;
  aliases?: string[];
  extra?: Record<string, unknown>;
  sort_order: number;
}

const poi = (
  code: string,
  name_zh: string,
  name_en: string,
  aliases: string[],
  sort_order: number,
  name_zh_hant = '',
  extra: Record<string, unknown> = {},
): DictItemSeed => ({
  group_code: DICT_GROUPS.poiCategory,
  code,
  name_zh,
  name_zh_hant,
  name_en,
  aliases,
  extra: { color: '', ...extra },
  sort_order,
});

export const DEFAULT_POI_CATEGORY_SEEDS: DictItemSeed[] = [
  poi('attraction', '景点地标', 'Landmark', ['景点', '地标', '打卡地', '景观', 'landmark', 'sightseeing', 'attraction', 'attractions', 'tourist attraction', 'tourist_attraction', 'poi'], 10, '景點地標', { osm_tags: ['tourism=attraction'] }),
  poi('museum', '博物馆', 'Museum', ['博物馆', '博物館', '纪念馆', '紀念館', '國立博物館', '国立博物馆', '軍事博物館', '军事博物馆', '警察博物館', '警察博物馆', '科学博物馆', '科學博物館', '海事博物馆', 'textile museum', 'telecommunications museum', 'museum', 'national museum', 'history museum'], 20, '博物館', { osm_tags: ['tourism=museum'] }),
  poi('gallery', '美术馆/艺廊', 'Gallery', ['美术馆', '美術館', '艺术馆', '藝術館', '藝廊', '艺廊', '画廊', 'national gallery', 'gallery', 'art gallery', 'art museum'], 30, '美術館/藝廊', { osm_tags: ['tourism=artwork', 'amenity=arts_centre'] }),
  poi('heritage', '人文古迹', 'Heritage', ['人文古迹', '人文古蹟', '古迹', '古蹟', '历史古迹', '世界遗产', '世界遺產', '遗产', 'heritage', 'historic site', 'unesco', 'ruins', '遗址'], 40, '人文古蹟', { osm_tags: ['historic=*'] }),
  poi('palace', '宫殿城堡', 'Palace', ['宫殿', '宮殿', '城堡', 'palace', 'castle'], 45, '宮殿城堡'),
  poi('religion', '宗教场所', 'Religion', ['宗教', '宗教场所', '寺庙', '寺廟', '佛寺', '清真寺', '教堂', '神社', 'place of worship', 'temple', 'mosque', 'church', 'shrine'], 50, '宗教場所', { osm_tags: ['amenity=place_of_worship'] }),
  poi('nature', '自然景观', 'Nature', ['自然景观', '自然景觀', '自然风光', '自然風光', '自然风景', '自然', '山水', '自然公园', '国家公园', 'nature', 'nature reserve', 'natural', 'waterfall'], 60, '自然景觀'),
  poi('scenic', '观景登高', 'Scenic', ['观景', '觀景', '观景台', '觀景台', '俯瞰', 'viewpoint', 'view point', 'observation deck', 'scenic', 'skydeck'], 65),
  poi('beach', '海滩海岛', 'Beach & Island', ['海滩', '海灘', '沙滩', '沙灘', '海岛', '海島', '岛屿', '島嶼', 'beach', 'island', 'bay'], 70, '海灘海島'),
  poi('park', '公园乐园', 'Park', ['公园', '公園', '雕塑公园', '雕塑公園', '主题乐园', '主題樂園', '游乐场', '游乐场', '动物园', '動物園', '植物园', '植物園', 'park', 'theme park', 'amusement park', 'zoo', 'botanical garden'], 80, '公園樂園'),
  poi('street', '街区市集', 'Street & Market', ['街区', '街區', '老街', '步行街', '市集', '集市', '夜市', '街', 'street', 'old town', 'old street', 'market', 'night market', 'bazaar', 'citywalk'], 90),
  poi('food', '美食餐饮', 'Food', ['美食', '美食街', '餐饮', '餐飲', '餐厅', '餐厅美食', '小吃', '咖啡', '咖啡馆', 'food', 'restaurant', 'cuisine', 'cafe', 'coffee', 'food street'], 100),
  poi('shopping', '购物商圈', 'Shopping', ['购物', '購物', '商场', '商場', '商圈', '免税店', 'shopping', 'mall', 'shopping mall', 'market hall'], 110, '購物商圈'),
  poi('nightlife', '夜生活', 'Nightlife', ['夜生活', '酒吧', '夜店', 'bar', 'pub', 'nightlife', 'club'], 120),
  poi('activity', '体验玩乐', 'Activity', ['体验', '體驗', '玩乐', '玩樂', '潜水', '潛水', '浮潜', '浮潛', '冲浪', '衝浪', '徒步', '滑雪', '水上活动', 'spa', 'diving', 'snorkeling', 'surfing', 'hiking', 'skiing', 'activity', 'experience'], 130, '體驗玩樂'),
  poi('other', '其他/设施', 'Other', ['其他', '游客中心', '遊客中心', '非營利組織', '非营利组织', 'visitor center', 'information', 'other', 'facility'], 999),
];

const destCat = (
  code: string,
  name_zh: string,
  name_en: string,
  aliases: string[],
  sort_order: number,
): DictItemSeed => ({
  group_code: DICT_GROUPS.destinationCategory,
  code,
  name_zh,
  name_en,
  aliases,
  sort_order,
});

export const DEFAULT_DESTINATION_CATEGORY_SEEDS: DictItemSeed[] = [
  destCat('classic', '经典首访', 'Classic', ['经典', '经典首访', '經典首訪', '首访', '经典游', 'classic', 'first visit'], 10),
  destCat('island', '海岛度假', 'Island & Beach', ['海岛', '海岛度假', '海島度假', '海滩度假', 'island', 'beach', 'resort'], 20),
  destCat('food', '美食主题', 'Food', ['美食', '美食主题', '美食主題', '吃货', 'food', 'foodie', 'gastronomy'], 30),
  destCat('family', '亲子家庭', 'Family', ['亲子', '親子', '亲子家庭', '家庭游', 'family', 'kids'], 40),
  destCat('honeymoon', '情侣蜜月', 'Honeymoon', ['情侣', '情侶', '蜜月', '浪漫', '蜜月旅行', 'couple', 'honeymoon', 'romantic'], 50),
  destCat('culture', '人文历史', 'Culture', ['人文', '历史', '文化', '人文历史', '文化游', 'culture', 'history', 'heritage'], 60),
  destCat('nature', '自然风光', 'Nature', ['自然', '自然风光', '自然風光', '户外', '徒步', '户外徒步', 'nature', 'outdoor', 'hiking'], 70),
  destCat('citywalk', '城市漫游', 'Citywalk', ['城市漫游', '城市漫遊', '逛街', 'citywalk', 'city walk', 'urban'], 80),
  destCat('shopping', '购物休闲', 'Shopping', ['购物', '購物', '买买买', 'shopping', 'leisure'], 90),
];

export const DEFAULT_CONTINENT_SEEDS: DictItemSeed[] = [
  { group_code: DICT_GROUPS.continent, code: 'AS', name_zh: '亚洲', name_zh_hant: '亞洲', name_en: 'Asia', sort_order: 1 },
  { group_code: DICT_GROUPS.continent, code: 'EU', name_zh: '欧洲', name_zh_hant: '歐洲', name_en: 'Europe', sort_order: 2 },
  { group_code: DICT_GROUPS.continent, code: 'NA', name_zh: '北美洲', name_zh_hant: '北美洲', name_en: 'North America', sort_order: 3 },
  { group_code: DICT_GROUPS.continent, code: 'SA', name_zh: '南美洲', name_zh_hant: '南美洲', name_en: 'South America', sort_order: 4 },
  { group_code: DICT_GROUPS.continent, code: 'AF', name_zh: '非洲', name_zh_hant: '非洲', name_en: 'Africa', sort_order: 5 },
  { group_code: DICT_GROUPS.continent, code: 'OC', name_zh: '大洋洲', name_zh_hant: '大洋洲', name_en: 'Oceania', sort_order: 6 },
  { group_code: DICT_GROUPS.continent, code: 'AN', name_zh: '南极洲', name_zh_hant: '南極洲', name_en: 'Antarctica', sort_order: 7 },
];

export const DEFAULT_CURRENCY_SEEDS: DictItemSeed[] = [
  { group_code: DICT_GROUPS.currency, code: 'CNY', name_zh: '人民币', name_zh_hant: '人民幣', name_en: 'Renminbi', aliases: ['RMB', '人民币元', '¥', '块'], sort_order: 1 },
  { group_code: DICT_GROUPS.currency, code: 'MYR', name_zh: '马来西亚林吉特', name_en: 'Malaysian Ringgit', aliases: ['林吉特', '马币', '令吉', 'RM'], sort_order: 2 },
  { group_code: DICT_GROUPS.currency, code: 'THB', name_zh: '泰铢', name_en: 'Thai Baht', aliases: ['泰銖', '铢', '฿'], sort_order: 3 },
  { group_code: DICT_GROUPS.currency, code: 'SGD', name_zh: '新加坡元', name_en: 'Singapore Dollar', aliases: ['新币', '新元', '坡币', 'S$'], sort_order: 4 },
  { group_code: DICT_GROUPS.currency, code: 'HKD', name_zh: '港币', name_en: 'Hong Kong Dollar', aliases: ['港元', '港纸'], sort_order: 5 },
  { group_code: DICT_GROUPS.currency, code: 'TWD', name_zh: '新台币', name_en: 'New Taiwan Dollar', aliases: ['台币', '臺幣'], sort_order: 6 },
  { group_code: DICT_GROUPS.currency, code: 'JPY', name_zh: '日元', name_en: 'Japanese Yen', aliases: ['日圆', '日圓', '円', '¥JP'], sort_order: 7 },
  { group_code: DICT_GROUPS.currency, code: 'KRW', name_zh: '韩元', name_en: 'South Korean Won', aliases: ['韓元', '韩币', '₩'], sort_order: 8 },
  { group_code: DICT_GROUPS.currency, code: 'USD', name_zh: '美元', name_en: 'US Dollar', aliases: ['美金', '$', '美刀', 'US$'], sort_order: 9 },
  { group_code: DICT_GROUPS.currency, code: 'EUR', name_zh: '欧元', name_en: 'Euro', aliases: ['歐元', '€'], sort_order: 10 },
  { group_code: DICT_GROUPS.currency, code: 'GBP', name_zh: '英镑', name_en: 'British Pound', aliases: ['英鎊', '镑', '£'], sort_order: 11 },
  { group_code: DICT_GROUPS.currency, code: 'AUD', name_zh: '澳大利亚元', name_en: 'Australian Dollar', aliases: ['澳元', '澳币', 'A$'], sort_order: 12 },
  { group_code: DICT_GROUPS.currency, code: 'NZD', name_zh: '新西兰元', name_en: 'New Zealand Dollar', aliases: ['纽币', 'NZ$'], sort_order: 13 },
  { group_code: DICT_GROUPS.currency, code: 'CAD', name_zh: '加拿大元', name_en: 'Canadian Dollar', aliases: ['加元', '加币'], sort_order: 14 },
  { group_code: DICT_GROUPS.currency, code: 'IDR', name_zh: '印尼盾', name_en: 'Indonesian Rupiah', aliases: ['印度尼西亚卢比', 'Rp'], sort_order: 15 },
  { group_code: DICT_GROUPS.currency, code: 'PHP', name_zh: '菲律宾比索', name_en: 'Philippine Peso', aliases: ['披索'], sort_order: 16 },
  { group_code: DICT_GROUPS.currency, code: 'VND', name_zh: '越南盾', name_en: 'Vietnamese Dong', aliases: ['₫'], sort_order: 17 },
  { group_code: DICT_GROUPS.currency, code: 'CHF', name_zh: '瑞士法郎', name_en: 'Swiss Franc', aliases: ['瑞郎'], sort_order: 18 },
  { group_code: DICT_GROUPS.currency, code: 'AED', name_zh: '阿联酋迪拉姆', name_en: 'UAE Dirham', aliases: ['迪拉姆'], sort_order: 19 },
];

export const DEFAULT_LANGUAGE_SEEDS: DictItemSeed[] = [
  { group_code: DICT_GROUPS.language, code: 'zh-Hans', name_zh: '简体中文', name_zh_hant: '簡體中文', name_en: 'Simplified Chinese', aliases: ['zh-CN', 'zh', '中文', '简体'], sort_order: 1 },
  { group_code: DICT_GROUPS.language, code: 'zh-Hant', name_zh: '繁体中文', name_zh_hant: '繁體中文', name_en: 'Traditional Chinese', aliases: ['zh-TW', 'zh-HK', '繁体'], sort_order: 2 },
  { group_code: DICT_GROUPS.language, code: 'en', name_zh: '英语', name_zh_hant: '英語', name_en: 'English', aliases: ['英文', '英语', 'en-US', 'en-GB'], sort_order: 3 },
  { group_code: DICT_GROUPS.language, code: 'ms', name_zh: '马来语', name_zh_hant: '馬來語', name_en: 'Malay', aliases: ['馬來語', 'ms-MY'], sort_order: 4 },
  { group_code: DICT_GROUPS.language, code: 'th', name_zh: '泰语', name_zh_hant: '泰語', name_en: 'Thai', aliases: ['泰文', '泰語'], sort_order: 5 },
  { group_code: DICT_GROUPS.language, code: 'ja', name_zh: '日语', name_zh_hant: '日語', name_en: 'Japanese', aliases: ['日文', '日語'], sort_order: 6 },
  { group_code: DICT_GROUPS.language, code: 'ko', name_zh: '韩语', name_zh_hant: '韓語', name_en: 'Korean', aliases: ['韩文', '韓文', '朝鲜语'], sort_order: 7 },
];

export const DEFAULT_PREFERENCE_SEEDS: DictItemSeed[] = [
  { group_code: DICT_GROUPS.preferenceOption, code: 'beach', name_zh: '海边', name_zh_hant: '海邊', name_en: 'Beach', aliases: ['海边', '海邊', '海滩'], sort_order: 1 },
  { group_code: DICT_GROUPS.preferenceOption, code: 'nightMarket', name_zh: '夜市', name_zh_hant: '夜市', name_en: 'Night market', aliases: ['夜市', 'night market'], sort_order: 2 },
  { group_code: DICT_GROUPS.preferenceOption, code: 'temple', name_zh: '寺庙', name_zh_hant: '寺廟', name_en: 'Temples', aliases: ['寺庙', '寺廟', 'temple'], sort_order: 3 },
  { group_code: DICT_GROUPS.preferenceOption, code: 'foodStreet', name_zh: '美食街', name_zh_hant: '美食街', name_en: 'Food street', aliases: ['美食街', 'food street'], sort_order: 4 },
];

export const DEFAULT_CIRCLE_TYPE_SEEDS: DictItemSeed[] = [
  { group_code: DICT_GROUPS.circleType, code: 'plan', name_zh: '旅游计划', name_zh_hant: '旅遊計劃', name_en: 'Travel plan', aliases: ['旅游计划', '旅遊計劃', '计划'], sort_order: 1 },
  { group_code: DICT_GROUPS.circleType, code: 'photo', name_zh: '旅游拍照', name_zh_hant: '旅遊拍照', name_en: 'Travel photo', aliases: ['旅游拍照', '旅遊拍照', '拍照'], sort_order: 2 },
];

export const ALL_DEFAULT_DICT_ITEM_SEEDS: DictItemSeed[] = [
  ...DEFAULT_POI_CATEGORY_SEEDS,
  ...DEFAULT_DESTINATION_CATEGORY_SEEDS,
  ...DEFAULT_CONTINENT_SEEDS,
  ...DEFAULT_CURRENCY_SEEDS,
  ...DEFAULT_LANGUAGE_SEEDS,
  ...DEFAULT_PREFERENCE_SEEDS,
  ...DEFAULT_CIRCLE_TYPE_SEEDS,
];

/** GeoNames 内置 curated 补充（岛屿/度假地等 P 类未覆盖但行程常用的目的地）与中文别名修正。 */
export interface CuratedCitySeed {
  code: string;
  geoname_id: string;
  name: string;
  name_zh: string;
  iso2: string;
  adm1_code?: string;
  lat: number;
  lng: number;
  population?: number;
  aliases?: string[];
}

export const CURATED_TRAVEL_CITIES: CuratedCitySeed[] = [
  { code: 'langkawi', geoname_id: '1222381-curated', name: 'Langkawi', name_zh: '兰卡威', iso2: 'MY', adm1_code: '02', lat: 6.35, lng: 99.8, population: 64792, aliases: ['Langkawi', '浮罗交怡', '浮羅交怡'] },
  { code: 'penang', geoname_id: '1738047-curated', name: 'Penang Island', name_zh: '槟城', iso2: 'MY', adm1_code: '09', lat: 5.4164, lng: 100.3327, population: 1760000, aliases: ['Penang', 'Pulau Pinang', '槟城岛', '檳城'] },
];

export const CITY_ZH_AND_ALIAS_PATCH: Record<string, { name_zh?: string; aliases?: string[] }> = {
  '1733432': { name_zh: '亚庇', aliases: ['哥打基纳巴卢', '亞庇'] },
  '1735106': { name_zh: '乔治市', aliases: ['乔治城', '檳城喬治市'] },
  '1222396': { name_zh: '瓜镇', aliases: ['瓜埠', '兰卡威镇'] },
  '1735634': { name_zh: '古晋', aliases: ['古晉'] },
  '1734810': { name_zh: '芙蓉', aliases: ['芙蓉市', 'Seremban'] },
  '1645528': { name_zh: '登巴萨', aliases: ['巴厘岛', '巴厘島', '丹帕沙', 'Bali'] },
  '1151254': { name_zh: '普吉', aliases: ['普吉岛', '普吉島', '布吉', 'Phuket'] },
  '1609350': { name_zh: '曼谷', aliases: ['Bangkok'] },
  '1614295': { name_zh: '芭提雅', aliases: ['芭達亞', '芭堤雅', 'Pattaya'] },
  '1153671': { name_zh: '清迈', aliases: ['清邁', '清迈府'] },
  '1249910': { name_zh: '新加坡', aliases: ['狮城', '新加坡市'] },
  '1735161': { name_zh: '吉隆坡', aliases: ['KL', 'Kuala Lumpur City'] },
};

/** 常见区域/历史片区文本 → 标准城市 code（写进 region_mapping，target_kind='city'）。 */
export const REGION_TO_CITY_ALIASES: Record<string, string> = {
  沙巴: 'kota-kinabalu',
  沙巴州: 'kota-kinabalu',
  Sabah: 'kota-kinabalu',
  槟城州: 'penang',
  马六甲海峡: 'malacca',
  melaka: 'malacca',
  Melaka: 'malacca',
  马六甲市: 'malacca',
};
