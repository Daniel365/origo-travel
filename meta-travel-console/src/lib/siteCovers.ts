import type { CoverKey, CoversMap } from "@/types/siteConfig";

/** 管理端封面位与本地兜底图（config.extra.covers 有值时优先用配置图） */
export const COVER_ITEMS: ReadonlyArray<{ key: CoverKey; label: string; fallback: string }> = [
  { key: "homeHero", label: "首页主视觉", fallback: "/covers/home-hero.jpg" },
  { key: "homeGuide", label: "首页灵感卡片", fallback: "/covers/home-guide.jpg" },
  { key: "tripsHero", label: "行程页主视觉", fallback: "/covers/trips-hero.jpg" },
  { key: "destinationHero", label: "目的地页主视觉", fallback: "/covers/destination-hero.jpg" },
  { key: "circlesHero", label: "圈子页主视觉", fallback: "/covers/circles-hero.jpg" },
  { key: "mineHero", label: "个人中心主视觉", fallback: "/covers/mine-hero.jpg" },
  { key: "loginHero", label: "登录页背景", fallback: "/covers/login-hero.jpg" },
  { key: "profileHero", label: "个人资料页主视觉", fallback: "/covers/profile-hero.jpg" },
  { key: "membershipHero", label: "会员页主视觉", fallback: "/covers/membership-hero.jpg" },
  { key: "tripDetailHero", label: "行程详情主视觉", fallback: "/covers/trip-detail-hero.jpg" },
  { key: "tripCardCover", label: "行程卡片封面", fallback: "/covers/trip-card-cover.jpg" },
];

export function coverOf({ covers, key }: { covers?: CoversMap; key: CoverKey }): string {
  const custom = covers?.[key]?.trim();
  if (custom) return custom;
  return COVER_ITEMS.find((item) => item.key === key)?.fallback ?? "";
}
