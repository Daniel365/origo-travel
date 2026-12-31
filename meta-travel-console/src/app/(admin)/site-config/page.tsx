"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Loader2, RefreshCw, Save } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/api/client";
import { PageHeader } from "@/components/pageHeader";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { t, tError } from "@/i18n";
import type { SiteConfig, SiteConfigLanguage } from "@/types/siteConfig";

const LANGUAGES: readonly { code: SiteConfigLanguage; label: string }[] = [
  { code: "zh-Hans", label: "简体中文" },
  { code: "zh-Hant", label: "繁體中文" },
  { code: "en", label: "English" },
];

const PLATFORMS = ["app", "console"] as const;

const DEFAULT_CONFIG: SiteConfig = {
  id: "",
  code: "main",
  nameEn: "MetaTravel",
  logoUrl: null,
  iconUrl: null,
  showPlatforms: ["app", "console"],
  extra: {},
  translations: {
    "zh-Hans": { title: "沅弈游", slogan: "The art of wandering", footerCopyright: "" },
    "zh-Hant": { title: "沅弈遊", slogan: "The art of wandering", footerCopyright: "" },
    en: { title: "MetaTravel", slogan: "The art of wandering", footerCopyright: "" },
  },
  updatedAt: "",
};

type TranslationDraft = Record<SiteConfigLanguage, { title: string; slogan: string; footerCopyright: string }>;

export default function SiteConfigPage() {
  const [config, setConfig] = useState<SiteConfig>(DEFAULT_CONFIG);
  const [nameEn, setNameEn] = useState(DEFAULT_CONFIG.nameEn);
  const [logoUrl, setLogoUrl] = useState("");
  const [iconUrl, setIconUrl] = useState("");
  const [platforms, setPlatforms] = useState<string[]>([...DEFAULT_CONFIG.showPlatforms]);
  const [translations, setTranslations] = useState<TranslationDraft>(DEFAULT_CONFIG.translations);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const applyConfig = useCallback((next: SiteConfig) => {
    setConfig(next);
    setNameEn(next.nameEn);
    setLogoUrl(next.logoUrl ?? "");
    setIconUrl(next.iconUrl ?? "");
    setPlatforms([...next.showPlatforms]);
    setTranslations({
      "zh-Hans": next.translations["zh-Hans"],
      "zh-Hant": next.translations["zh-Hant"],
      en: next.translations.en,
    });
  }, []);

  useEffect(() => {
    let active = true;
    api.siteConfig
      .get()
      .then((next) => {
        if (!active) return;
        applyConfig(next);
        setFailed(false);
        setLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setFailed(true);
        setLoading(false);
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

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!nameEn.trim() || !translations["zh-Hans"].title.trim()) {
      return;
    }
    setSaving(true);
    try {
      const saved = await api.siteConfig.save({
        body: {
          nameEn: nameEn.trim(),
          logoUrl: logoUrl.trim() || null,
          iconUrl: iconUrl.trim() || null,
          showPlatforms: platforms,
          extra: config.extra,
          translations: LANGUAGES.map(({ code }) => ({
            language: code,
            title: translations[code].title.trim(),
            slogan: translations[code].slogan.trim(),
            footerCopyright: translations[code].footerCopyright.trim(),
          })),
        },
      });
      applyConfig(saved);
      toast.success(t("siteConfig.saved"));
    } catch (error) {
      toast.error(tError({ error }));
    } finally {
      setSaving(false);
    }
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
                        value={translations[code].footerCopyright}
                        onChange={(e) => updateTranslation(code, "footerCopyright", e.target.value)}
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
