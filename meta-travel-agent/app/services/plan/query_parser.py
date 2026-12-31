"""
一句话解析（契约第 8 节，移植自 demo/app.js parseQuery）

- days：/(\\d+)\\s*天/，默认 7，夹到 3..7；rawDays 保留原值
- wedding：/结婚|婚礼|蜜月|婚纱/
- cities：按 regionGroups 顺序列出 query 里提到的城市
- pick_group：命中城市最多的 regionGroup，并列取靠前的
"""

import re
from typing import List

from app.models.schemas import DestinationKb, Parsed, RegionGroup


class QueryParser:
    days_pattern = re.compile(r"(\d+)\s*天")
    wedding_pattern = re.compile(r"结婚|婚礼|蜜月|婚纱")
    default_days = 7
    min_days = 3
    max_days = 7

    def parse(self, *, query: str, destination: DestinationKb) -> Parsed:
        raw_days = self.default_days
        match = self.days_pattern.search(query)
        if match:
            raw_days = int(match.group(1))
        return Parsed(
            days=min(max(raw_days, self.min_days), self.max_days),
            raw_days=raw_days,
            wedding=self.wedding_pattern.search(query) is not None,
            cities=self.mentioned_cities(query=query, destination=destination),
        )

    def mentioned_cities(self, *, query: str, destination: DestinationKb) -> List[str]:
        cities: List[str] = []
        for group in destination.region_groups:
            for city in group.cities:
                if city in query and city not in cities:
                    cities.append(city)
        return cities

    def pick_group(self, *, parsed: Parsed, destination: DestinationKb) -> RegionGroup:
        if not destination.region_groups:
            return RegionGroup(code="all", cities=[])
        best = destination.region_groups[0]
        best_hits = -1
        for group in destination.region_groups:
            hits = len([city for city in parsed.cities if city in group.cities])
            if hits > best_hits:
                best = group
                best_hits = hits
        return best


query_parser = QueryParser()
