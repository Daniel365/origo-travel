import unittest

from tests.support import AgentTestCase
from app.services.plan.query_parser import query_parser


class TestQueryParser(AgentTestCase):
    def parse(self, *, query: str):
        return query_parser.parse(query=query, destination=self.kb())

    def group_of(self, *, query: str) -> str:
        parsed = self.parse(query=query)
        return query_parser.pick_group(parsed=parsed, destination=self.kb()).code

    def test_wedding_7_days(self):
        parsed = self.parse(query="7天马来西亚旅行结婚")
        self.assertEqual(parsed.days, 7)
        self.assertEqual(parsed.raw_days, 7)
        self.assertTrue(parsed.wedding)
        self.assertEqual(parsed.cities, [])
        self.assertEqual(self.group_of(query="7天马来西亚旅行结婚"), "west")

    def test_couple_5_days(self):
        parsed = self.parse(query="5天马来西亚情侣轻松游")
        self.assertEqual(parsed.days, 5)
        self.assertFalse(parsed.wedding)

    def test_mixed_regions(self):
        query = "7天吉隆坡+仙本那"
        parsed = self.parse(query=query)
        self.assertEqual(parsed.cities, ["吉隆坡", "仙本那"])
        self.assertEqual(self.group_of(query=query), "west")

    def test_most_mentioned_group_wins(self):
        self.assertEqual(self.group_of(query="6天沙巴仙本那加吉隆坡"), "east")

    def test_clamped_high(self):
        parsed = self.parse(query="12天马来西亚蜜月")
        self.assertEqual(parsed.days, 7)
        self.assertEqual(parsed.raw_days, 12)
        self.assertTrue(parsed.wedding)

    def test_clamped_low(self):
        parsed = self.parse(query="2 天槟城")
        self.assertEqual(parsed.days, 3)
        self.assertEqual(parsed.raw_days, 2)
        self.assertEqual(parsed.cities, ["槟城"])

    def test_no_number_defaults_to_7(self):
        parsed = self.parse(query="马来西亚婚纱旅拍")
        self.assertEqual(parsed.days, 7)
        self.assertEqual(parsed.raw_days, 7)
        self.assertTrue(parsed.wedding)

    def test_wire_shape(self):
        data = self.parse(query="12天马来西亚").model_dump(by_alias=True)
        self.assertEqual(set(data.keys()), {"days", "rawDays", "wedding", "cities"})


if __name__ == "__main__":
    unittest.main()
