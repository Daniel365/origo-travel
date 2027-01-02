"use client";

import { useEffect, useState } from "react";
import { Apis } from "@/api";

export interface DictOption {
  value: string;
  label: string;
  code?: string;
  name_zh?: string;
  name_zh_hant?: string;
  name_en?: string;
}

export interface CountryOption {
  code: string;
  iso2: string;
  label: string;
  name_zh?: string;
  name_en?: string;
  continent_code?: string;
  continent_name?: string;
}

interface DictOptionsResponse {
  groups?: Record<string, DictOption[]>;
  countries?: CountryOption[];
}

export function useGeoDictOptions(groupCodes: readonly string[] = ["poi_category", "destination_category", "continent"]) {
  const [groups, setGroups] = useState<Record<string, DictOption[]>>({});
  const [countries, setCountries] = useState<CountryOption[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.all([
      Apis.dictGroups.options({ params: { groups: groupCodes.join(",") } }) as unknown as Promise<DictOptionsResponse>,
      Apis.countries.options({ params: {} }) as unknown as Promise<CountryOption[]>,
    ])
      .then(([dictRes, countryRes]) => {
        if (!active) return;
        setGroups(dictRes.groups || {});
        setCountries(countryRes || []);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [groupCodes.join(",")]);

  const countrySelectOptions = countries.map((c) => ({ value: c.code, label: c.label || `${c.name_zh || c.name_en} (${c.iso2})` }));
  const poiCategories = (groups.poi_category || []).map((i) => ({ value: i.value, label: i.label }));
  const themes = (groups.destination_category || []).map((i) => ({ value: i.value, label: i.label }));
  const continents = (groups.continent || []).map((i) => ({ value: i.value, label: i.label }));

  return { groups, countries, countrySelectOptions, poiCategories, themes, continents, loading };
}
