/** 构造景点在 OTA 平台的官方搜索/预订跳转链接（外链跳转，不抓取页面、不缓存票价）。 */
export function buildAttractionOtaLinks({
  name,
  city,
  allianceId,
}: {
  name: string;
  city?: string;
  allianceId?: string;
}): { ctrip: string; trip: string } {
  const keyword = encodeURIComponent([city, name].filter(Boolean).join(' ').trim() || name);
  const extra = allianceId ? `&AllianceID=${encodeURIComponent(allianceId)}` : '';
  return {
    ctrip: `https://you.ctrip.com/searchsite/?query=${keyword}${extra}`,
    trip: `https://www.trip.com/travel-guide/search?keyword=${keyword}`,
  };
}
