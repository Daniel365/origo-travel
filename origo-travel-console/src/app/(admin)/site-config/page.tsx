"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ImagePlus, Loader2, Plus, RefreshCw, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Apis } from "@/api";
import { handleApiResults } from "@/api/requestUtils";
import { PageHeader } from "@/components/pageHeader";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { t, tError } from "@/i18n";
import { uploadImageToCos } from "@/lib/cosUpload";
import { COVER_ITEMS, coverOf } from "@/lib/siteCovers";
import type { CircleTypeOption, PreferenceOption } from "@/api/globals";
import type { CoverKey, CoversMap, SiteConfig, SiteConfigLanguage } from "@/types/siteConfig";

const LANGUAGES: readonly { code: SiteConfigLanguage; label: string }[] = [
  { code: "zh-Hans", label: "简体中文" },
  { code: "zh-Hant", label: "繁體中文" },
  { code: "en", label: "English" },
];

const PLATFORMS = ["app", "console"] as const;

const DEFAULT_PREFERENCES: PreferenceOption[] = [
  { code: "beach", label: { "zh-Hans": "海边", "zh-Hant": "海邊", en: "Beach" }, enabled: true, sort_order: 1 },
  { code: "nightMarket", label: { "zh-Hans": "夜市", "zh-Hant": "夜市", en: "Night market" }, enabled: true, sort_order: 2 },
  { code: "temple", label: { "zh-Hans": "寺庙", "zh-Hant": "寺廟", en: "Temples" }, enabled: true, sort_order: 3 },
  { code: "foodStreet", label: { "zh-Hans": "美食街", "zh-Hant": "美食街", en: "Food street" }, enabled: true, sort_order: 4 },
];

const DEFAULT_CIRCLE_TYPES: CircleTypeOption[] = [
  { code: "plan", label: { "zh-Hans": "旅游计划", "zh-Hant": "旅遊計劃", en: "Travel plan" }, enabled: true, sort_order: 1 },
  { code: "photo", label: { "zh-Hans": "旅游拍照", "zh-Hant": "旅遊拍照", en: "Travel photo" }, enabled: true, sort_order: 2 },
];

const DEFAULT_CONFIG: SiteConfig = {
  id: "",
  code: "main",
  name_en: "OrigoTravel",
  logo_url: null,
  icon_url: null,
  show_platforms: ["app", "console"],
  extra: { preference_options: DEFAULT_PREFERENCES, covers: {} },
  translations: {
    "zh-Hans": { title: "沅弈游", slogan: "The art of wandering", footer_copyright: "" },
    "zh-Hant": { title: "沅弈遊", slogan: "The art of wandering", footer_copyright: "" },
    en: { title: "OrigoTravel", slogan: "The art of wandering", footer_copyright: "" },
  },
  updated_at: "",
};

type TranslationDraft = Record<SiteConfigLanguage, { title: string; slogan: string; footer_copyright: string }>;

export default function SiteConfigPage() {
  const [config, setConfig] = useState<SiteConfig>(DEFAULT_CONFIG);
  const [nameEn, setNameEn] = useState(DEFAULT_CONFIG.name_en);
  const [logoUrl, setLogoUrl] = useState("");
  const [iconUrl, setIconUrl] = useState("");
  const [platforms, setPlatforms] = useState<string[]>([...DEFAULT_CONFIG.show_platforms]);
  const [translations, setTranslations] = useState<TranslationDraft>(DEFAULT_CONFIG.translations);
  const [preferences, setPreferences] = useState<PreferenceOption[]>(DEFAULT_PREFERENCES);
  const [circleTypes, setCircleTypes] = useState<CircleTypeOption[]>(DEFAULT_CIRCLE_TYPES);
  const [covers, setCovers] = useState<CoversMap>({});
  const [uploadingCover, setUploadingCover] = useState<CoverKey | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const applyConfig = useCallback((next: SiteConfig) => {
    setConfig(next);
    setNameEn(next.name_en);
    setLogoUrl(next.logo_url ?? "");
    setIconUrl(next.icon_url ?? "");
    setPlatforms([...next.show_platforms]);
    setTranslations({
      "zh-Hans": next.translations["zh-Hans"],
      "zh-Hant": next.translations["zh-Hant"],
      en: next.translations.en,
    });
    setPreferences(next.extra.preference_options?.length ? next.extra.preference_options : []);
    setCircleTypes(next.extra.circle_types?.length ? next.extra.circle_types : [...DEFAULT_CIRCLE_TYPES]);
    setCovers(next.extra.covers ?? {});
  }, []);

  useEffect(() => {
    let active = true;
    void handleApiResults({
      api: () => Apis.siteConfig.details({ params: {} }),
      showLoading: (val) => {
        if (active) setLoading(val);
      },
      onSuccess: (res) => {
        if (!active) return;
        if (res.data) applyConfig(res.data);
        setFailed(!res.data);
      },
      onError: () => {
        if (active) setFailed(true);
      },
    });
    return () => {
      active = false;
    };
  }, [applyConfig, reloadKey]);

  function updateTranslation(language: SiteConfigLanguage, field: keyof TranslationDraft["en"], value: string) {
    setTranslations((prev) => ({
      ...prev,
      [language]: { ...prev[language], [field]: value },
    }));
  }

  function togglePlatform(platform: string) {
    setPlatforms((prev) => (prev.includes(platform) ? prev.filter((item) => item !== platform) : [...prev, platform]));
  }

  function updatePreference(index: number, patch: Partial<PreferenceOption>) {
    setPreferences((prev) => prev.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  }

  function updatePreferenceLabel(index: number, language: SiteConfigLanguage, value: string) {
    setPreferences((prev) =>
      prev.map((item, i) => (i === index ? { ...item, label: { ...item.label, [language]: value } } : item)),
    );
  }

  function addPreference() {
    setPreferences((prev) => [
      ...prev,
      {
        code: `interest${prev.length + 1}`,
        label: { "zh-Hans": "", "zh-Hant": "", en: "" },
        enabled: true,
        sort_order: prev.length + 1,
      },
    ]);
  }

  function updateCircleType(index: number, patch: Partial<CircleTypeOption>) {
    setCircleTypes((prev) => prev.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  }

  function updateCircleTypeLabel(index: number, language: SiteConfigLanguage, value: string) {
    setCircleTypes((prev) =>
      prev.map((item, i) => (i === index ? { ...item, label: { ...item.label, [language]: value } } : item)),
    );
  }

  function addCircleType() {
    setCircleTypes((prev) => [
      ...prev,
      {
        code: `type${prev.length + 1}`,
        label: { "zh-Hans": "", "zh-Hant": "", en: "" },
        enabled: true,
        sort_order: prev.length + 1,
      },
    ]);
  }

  async function uploadCover({ key, file }: { key: CoverKey; file: File }) {
    setUploadingCover(key);
    try {
      const url = await uploadImageToCos({ file });
      setCovers((prev) => ({ ...prev, [key]: url }));
      toast.success(t("siteConfig.saved"));
    } catch (error) {
      toast.error(`${t("siteConfig.uploadFailed")}：${tError({ error })}`);
    } finally {
      setUploadingCover(null);
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!nameEn.trim() || !translations["zh-Hans"].title.trim()) {
      return;
    }
    await handleApiResults({
      api: () =>
        Apis.siteConfig.update({
          data: {
            name_en: nameEn.trim(),
            logo_url: logoUrl.trim() || null,
            icon_url: iconUrl.trim() || null,
            show_platforms: platforms,
            extra: {
              ...config.extra,
              preferenceOptions: preferences.map((item, index) => ({ ...item, sortOrder: index + 1 })),
              circleTypes: circleTypes.map((item, index) => ({ ...item, sortOrder: index + 1 })),
              covers,
            },
            translations: LANGUAGES.map(({ code }) => ({
              language: code,
              title: translations[code].title.trim(),
              slogan: translations[code].slogan.trim(),
              footerCopyright: translations[code].footer_copyright.trim(),
            })),
          },
        }),
      successMessage: t("siteConfig.saved"),
      showLoading: setSaving,
      onSuccess: (res) => {
        if (res.data) applyConfig(res.data);
      },
    });
  }

  return (
    <div className="space-y-4">
      <PageHeader title={t("siteConfig.title")} subtitle={t("siteConfig.subtitle")} />
      {loading ? (
        <Card>
          <CardContent className="flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" />
            {t("siteConfig.loading")}
          </CardContent>
        </Card>
      ) : failed ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-12 text-sm text-muted-foreground">
            <span>{t("common.empty")}</span>
            <Button variant="outline" size="sm" onClick={() => setReloadKey((key) => key + 1)}>
              <RefreshCw />
              {t("common.retry")}
            </Button>
          </CardContent>
        </Card>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>{t("siteConfig.title")}</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="site-name-en">{t("siteConfig.nameEn")}</Label>
                <Input id="site-name-en" value={nameEn} onChange={(e) => setNameEn(e.target.value)} maxLength={128} required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="site-logo">{t("siteConfig.logoUrl")}</Label>
                <Input id="site-logo" value={logoUrl} onChange={(e) => setLogoUrl(e.target.value)} maxLength={512} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="site-icon">{t("siteConfig.iconUrl")}</Label>
                <Input id="site-icon" value={iconUrl} onChange={(e) => setIconUrl(e.target.value)} maxLength={512} />
              </div>
              <div className="space-y-2">
                <Label>{t("siteConfig.platforms")}</Label>
                <div className="flex items-center gap-4 pt-2">
                  {PLATFORMS.map((platform) => (
                    <label key={platform} className="flex items-center gap-2 text-sm">
                      <Checkbox
                        checked={platforms.includes(platform)}
                        onCheckedChange={() => togglePlatform(platform)}
                      />
                      {platform}
                    </label>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{t("siteConfig.preferences")}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <p className="text-xs text-muted-foreground">{t("siteConfig.preferencesHint")}</p>
              {preferences.map((item, index) => (
                <div key={index} className="grid gap-2 rounded-lg border p-3 md:grid-cols-[140px_1fr_auto] md:items-center">
                  <div className="space-y-1">
                    <Label className="text-xs">{t("siteConfig.preferenceCode")}</Label>
                    <Input
                      value={item.code}
                      onChange={(e) => updatePreference(index, { code: e.target.value.trim() })}
                      maxLength={32}
                    />
                  </div>
                  <div className="grid gap-2 sm:grid-cols-3">
                    {LANGUAGES.map(({ code, label }) => (
                      <div key={code} className="space-y-1">
                        <Label className="text-xs">{label}</Label>
                        <Input
                          value={item.label[code] ?? ""}
                          onChange={(e) => updatePreferenceLabel(index, code, e.target.value)}
                          maxLength={32}
                        />
                      </div>
                    ))}
                  </div>
                  <div className="flex items-center gap-2">
                    <label className="flex items-center gap-1.5 text-xs">
                      <Checkbox
                        checked={item.enabled}
                        onCheckedChange={(checked) => updatePreference(index, { enabled: checked === true })}
                      />
                      {t("siteConfig.preferenceEnabled")}
                    </label>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => setPreferences((prev) => prev.filter((_, i) => i !== index))}
                    >
                      <Trash2 />
                    </Button>
                  </div>
                </div>
              ))}
              <Button type="button" variant="outline" size="sm" onClick={addPreference}>
                <Plus />
                {t("siteConfig.preferenceAdd")}
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{t("siteConfig.circleTypes")}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <p className="text-xs text-muted-foreground">{t("siteConfig.circleTypesHint")}</p>
              {circleTypes.map((item, index) => (
                <div key={index} className="grid gap-2 rounded-lg border p-3 md:grid-cols-[140px_1fr_auto] md:items-center">
                  <div className="space-y-1">
                    <Label className="text-xs">{t("siteConfig.preferenceCode")}</Label>
                    <Input
                      value={item.code}
                      onChange={(e) => updateCircleType(index, { code: e.target.value.trim() })}
                      maxLength={32}
                    />
                  </div>
                  <div className="grid gap-2 sm:grid-cols-3">
                    {LANGUAGES.map(({ code, label }) => (
                      <div key={code} className="space-y-1">
                        <Label className="text-xs">{label}</Label>
                        <Input
                          value={item.label[code] ?? ""}
                          onChange={(e) => updateCircleTypeLabel(index, code, e.target.value)}
                          maxLength={32}
                        />
                      </div>
                    ))}
                  </div>
                  <div className="flex items-center gap-2">
                    <label className="flex items-center gap-1.5 text-xs">
                      <Checkbox
                        checked={item.enabled}
                        onCheckedChange={(checked) => updateCircleType(index, { enabled: checked === true })}
                      />
                      {t("siteConfig.preferenceEnabled")}
                    </label>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => setCircleTypes((prev) => prev.filter((_, i) => i !== index))}
                    >
                      <Trash2 />
                    </Button>
                  </div>
                </div>
              ))}
              <Button type="button" variant="outline" size="sm" onClick={addCircleType}>
                <Plus />
                {t("siteConfig.circleTypeAdd")}
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{t("siteConfig.covers")}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <p className="text-xs text-muted-foreground">{t("siteConfig.coversHint")}</p>
              {COVER_ITEMS.map(({ key, label, fallback }) => {
                const preview = coverOf({ covers, key });
                return (
                  <div key={key} className="grid gap-3 rounded-lg border p-3 md:grid-cols-[120px_1fr_auto] md:items-center">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={preview || fallback}
                      alt={label}
                      className="h-16 w-28 rounded object-cover"
                    />
                    <div className="space-y-1">
                      <Label className="text-xs">{label}</Label>
                      <Input
                        value={covers[key] ?? ""}
                        placeholder={t("siteConfig.coverUrlPlaceholder")}
                        onChange={(e) => setCovers((prev) => ({ ...prev, [key]: e.target.value }))}
                        maxLength={512}
                      />
                    </div>
                    <label className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-md border px-3 py-2 text-sm">
                      {uploadingCover === key ? <Loader2 className="size-4 animate-spin" /> : <ImagePlus className="size-4" />}
                      {uploadingCover === key ? t("siteConfig.coverUploading") : t("siteConfig.coverUpload")}
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        disabled={uploadingCover !== null}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) void uploadCover({ key, file });
                          e.target.value = "";
                        }}
                      />
                    </label>
                  </div>
                );
              })}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{t("siteConfig.translations")}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              {LANGUAGES.map(({ code, label }) => (
                <div key={code} className="space-y-3 rounded-lg border p-4">
                  <div className="text-sm font-medium">{label}</div>
                  <div className="grid gap-3 md:grid-cols-3">
                    <div className="space-y-2">
                      <Label htmlFor={`title-${code}`}>{t("siteConfig.titleLabel")}</Label>
                      <Input
                        id={`title-${code}`}
                        value={translations[code].title}
                        onChange={(e) => updateTranslation(code, "title", e.target.value)}
                        maxLength={128}
                        required={code === "zh-Hans"}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor={`slogan-${code}`}>{t("siteConfig.sloganLabel")}</Label>
                      <Input
                        id={`slogan-${code}`}
                        value={translations[code].slogan}
                        onChange={(e) => updateTranslation(code, "slogan", e.target.value)}
                        maxLength={256}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor={`footer-${code}`}>{t("siteConfig.footerLabel")}</Label>
                      <Input
                        id={`footer-${code}`}
                        value={translations[code].footer_copyright}
                        onChange={(e) => updateTranslation(code, "footer_copyright", e.target.value)}
                        maxLength={256}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          <div className="flex justify-end">
            <Button type="submit" disabled={saving}>
              {saving ? <Loader2 className="animate-spin" /> : <Save />}
              {t("siteConfig.save")}
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
