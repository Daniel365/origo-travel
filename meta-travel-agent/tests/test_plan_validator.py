import unittest

from app.exceptions import AppError
from app.models.schemas import DraftDay, DraftItem, PlanDraft, RegionGroup, Transit
from app.services.plan.plan_validator import plan_validator
from app.services.plan.query_parser import query_parser
from tests.support import AgentTestCase


class TestPlanValidator(AgentTestCase):
    def item(self, *, title: str, duration: int = 60, minutes: int = 15) -> DraftItem:
        return DraftItem(
            type="sight",
            title=title,
            duration_min=duration,
            transit=Transit(mode="grab", minutes=minutes),
            cost_cny=0,
        )

    def day(self, *, city: str, items=None, day_start: str = "09:00", title: str = "d") -> DraftDay:
        if items is None:
            items = [self.item(title=f"{city}-a"), self.item(title=f"{city}-b")]
        return DraftDay(city=city, title=title, day_start=day_start, items=items)

    def run_validate(self, *, days, query: str = "7天马来西亚"):
        kb = self.kb()
        parsed = query_parser.parse(query=query, destination=kb)
        group = query_parser.pick_group(parsed=parsed, destination=kb)
        draft = PlanDraft(title="t", days=days)
        return plan_validator.validate(draft=draft, parsed=parsed, group=group)

    def test_recalc_anchors_first_item_and_chains(self):
        days = self.run_validate(
            days=[
                self.day(
                    city="吉隆坡",
                    day_start="08:00",
                    items=[
                        self.item(title="a", duration=90, minutes=30),
                        self.item(title="b", duration=60, minutes=15),
                        self.item(title="c", duration=30, minutes=99),
                    ],
                )
            ]
        )
        times = [item.start_time for item in days[0].items]
        self.assertEqual(times, ["08:00", "10:00", "11:15"])
        self.assertEqual(days[0].items[-1].transit.minutes, 0)
        self.assertEqual(days[0].items[-1].transit.mode.value, "none")

    def test_time_wraps_modulo_24h(self):
        days = self.run_validate(
            days=[
                self.day(
                    city="吉隆坡",
                    day_start="22:00",
                    items=[
                        self.item(title="a", duration=120, minutes=30),
                        self.item(title="b", duration=30, minutes=0),
                    ],
                )
            ]
        )
        self.assertEqual([item.start_time for item in days[0].items], ["22:00", "00:30"])

    def test_assigns_unique_uuids_and_indices(self):
        days = self.run_validate(days=[self.day(city="吉隆坡"), self.day(city="槟城")])
        self.assertEqual([day.index for day in days], [0, 1])
        ids = [item.id for day in days for item in day.items]
        self.assertEqual(len(ids), len(set(ids)))
        self.assertEqual(len(ids[0]), 36)

    def test_drops_days_outside_region_group(self):
        days = self.run_validate(
            days=[self.day(city="吉隆坡"), self.day(city="仙本那"), self.day(city="槟城")]
        )
        self.assertEqual([day.city for day in days], ["吉隆坡", "槟城"])
        self.assertEqual([day.index for day in days], [0, 1])

    def test_all_days_outside_group_is_invalid_output(self):
        with self.assertRaises(AppError) as ctx:
            self.run_validate(days=[self.day(city="仙本那")])
        self.assertEqual(ctx.exception.code.value, "PLAN_LLM_INVALID_OUTPUT")
        self.assertEqual(ctx.exception.status_code, 502)

    def test_empty_day_is_invalid_output(self):
        with self.assertRaises(AppError) as ctx:
            self.run_validate(days=[self.day(city="吉隆坡"), self.day(city="槟城", items=[])])
        self.assertEqual(ctx.exception.code.value, "PLAN_LLM_INVALID_OUTPUT")
        self.assertEqual(ctx.exception.status_code, 502)

    def test_trims_to_requested_days(self):
        cities = ["吉隆坡", "槟城", "兰卡威", "马六甲", "吉隆坡"]
        days = self.run_validate(
            days=[self.day(city=city, title=f"d{pos}") for pos, city in enumerate(cities)],
            query="3天马来西亚",
        )
        self.assertEqual([day.title for day in days], ["d0", "d1", "d4"])

    def test_parse_draft_rejects_bad_schema(self):
        with self.assertRaises(AppError) as ctx:
            plan_validator.parse_draft(raw={"title": "x", "days": [{"city": "吉隆坡"}]})
        self.assertEqual(ctx.exception.code.value, "PLAN_LLM_INVALID_OUTPUT")

    def test_parse_draft_accepts_camel_case(self):
        draft = plan_validator.parse_draft(
            raw={
                "title": "x",
                "days": [
                    {
                        "city": "吉隆坡",
                        "title": "d",
                        "dayStart": "09:00",
                        "planB": "b",
                        "items": [
                            {
                                "type": "food",
                                "title": "t",
                                "durationMin": 30,
                                "transit": {"mode": "walk", "minutes": 5},
                                "costCny": 10,
                                "closedWeekday": None,
                            }
                        ],
                    }
                ],
            }
        )
        self.assertEqual(draft.days[0].plan_b, "b")
        self.assertEqual(draft.days[0].items[0].duration_min, 30)


if __name__ == "__main__":
    unittest.main()
