import re
import unittest

from tests.support import ApiTestCase

UUID_PATTERN = re.compile(r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$")
HHMM_PATTERN = re.compile(r"^([01]\d|2[0-3]):[0-5]\d$")
ITEM_KEYS = {
    "id", "type", "title", "startTime", "durationMin", "transit",
    "costCny", "note", "closedWeekday",
}
DAY_KEYS = {"index", "city", "title", "dayStart", "remind", "planB", "ceremony", "items"}


def to_minutes(value: str) -> int:
    hours, minutes = value.split(":")
    return int(hours) * 60 + int(minutes)


class TestMockPlan(ApiTestCase):
    def data_of(self, *, query: str, pace: str = "normal"):
        response = self.generate(payload=self.payload(query=query, pace=pace))
        self.assertEqual(response.status_code, 200, response.text)
        body = response.json()
        self.assertTrue(body["success"])
        self.assertEqual(body["statusCode"], 200)
        self.assertNotIn("message", body)
        return body["data"]

    def ceremony_items(self, *, data):
        return [
            item
            for day in data["days"]
            for item in day["items"]
            if item["type"] == "ceremony"
        ]

    def test_seven_day_wedding(self):
        data = self.data_of(query="7天马来西亚旅行结婚")
        self.assertEqual(set(data.keys()), {"title", "parsed", "days", "provider", "model"})
        self.assertEqual(data["provider"], "mock")
        self.assertEqual(data["parsed"]["days"], 7)
        self.assertTrue(data["parsed"]["wedding"])
        self.assertEqual(len(data["days"]), 7)
        self.assertEqual(
            [day["city"] for day in data["days"]],
            ["吉隆坡", "吉隆坡", "槟城", "槟城", "兰卡威", "兰卡威", "兰卡威"],
        )
        self.assertEqual([day["index"] for day in data["days"]], list(range(7)))
        ceremony_days = [day for day in data["days"] if day["ceremony"]]
        self.assertEqual(len(ceremony_days), 1)
        self.assertEqual(ceremony_days[0]["title"], "仪式日")
        self.assertEqual(len(self.ceremony_items(data=data)), 3)
        self.assertIn("planB", ceremony_days[0])
        self.assertIn("婚纱", ceremony_days[0]["remind"])

    def test_wire_shape_and_ids(self):
        data = self.data_of(query="7天马来西亚旅行结婚")
        ids = set()
        for day in data["days"]:
            self.assertEqual(set(day.keys()), DAY_KEYS)
            self.assertRegex(day["dayStart"], HHMM_PATTERN)
            self.assertEqual(day["items"][0]["startTime"], day["dayStart"])
            for item in day["items"]:
                self.assertEqual(set(item.keys()), ITEM_KEYS)
                self.assertRegex(item["id"], UUID_PATTERN)
                self.assertRegex(item["startTime"], HHMM_PATTERN)
                ids.add(item["id"])
            last = day["items"][-1]
            self.assertEqual(last["transit"], {"mode": "none", "minutes": 0})
        total = sum(len(day["items"]) for day in data["days"])
        self.assertEqual(len(ids), total)

    def test_closed_weekday_present_even_when_null(self):
        data = self.data_of(query="7天马来西亚旅行结婚")
        twin_towers = data["days"][1]["items"][2]
        self.assertEqual(twin_towers["title"], "双子塔观景台")
        self.assertEqual(twin_towers["closedWeekday"], 1)
        self.assertIsNone(data["days"][0]["items"][0]["closedWeekday"])

    def test_times_recalculated(self):
        data = self.data_of(query="7天马来西亚旅行结婚")
        day0 = data["days"][0]
        self.assertEqual(
            [item["startTime"] for item in day0["items"]], ["14:00", "15:30", "17:15"]
        )
        day3 = data["days"][3]
        self.assertEqual(
            [item["startTime"] for item in day3["items"]],
            ["07:00", "09:30", "12:30", "16:10"],
        )
        for day in data["days"]:
            for position in range(1, len(day["items"])):
                prev = day["items"][position - 1]
                expected = to_minutes(prev["startTime"]) + prev["durationMin"] + prev["transit"]["minutes"]
                self.assertEqual(to_minutes(day["items"][position]["startTime"]), expected % 1440)

    def test_enum_mapping(self):
        data = self.data_of(query="7天马来西亚旅行结婚")
        first = data["days"][0]["items"][0]
        self.assertEqual(first["type"], "transport")
        self.assertEqual(first["transit"], {"mode": "train", "minutes": 30})
        self.assertEqual(data["days"][0]["items"][1]["type"], "lodging")
        self.assertEqual(data["days"][0]["items"][1]["transit"]["mode"], "walk")
        self.assertEqual(data["days"][0]["items"][2]["type"], "food")
        self.assertEqual(data["days"][1]["items"][0]["transit"], {"mode": "grab", "minutes": 40})
        self.assertEqual(data["days"][3]["items"][0]["transit"]["mode"], "car")

    def test_seven_day_non_wedding_has_no_ceremony(self):
        data = self.data_of(query="7天马来西亚情侣游")
        self.assertFalse(data["parsed"]["wedding"])
        self.assertEqual(len(data["days"]), 7)
        self.assertEqual(self.ceremony_items(data=data), [])
        self.assertTrue(all(day["ceremony"] is False for day in data["days"]))
        day3 = data["days"][3]
        self.assertEqual(day3["title"], "仪式日")
        self.assertEqual(
            [item["title"] for item in day3["items"]],
            ["升旗山", "极乐寺", "峇都丁宜海滩看日落"],
        )
        self.assertEqual(day3["dayStart"], "09:00")
        self.assertEqual(
            [item["startTime"] for item in day3["items"]], ["09:00", "12:30", "14:40"]
        )

    def test_three_day_trims_first_n_minus_1_plus_last(self):
        data = self.data_of(query="3天马来西亚")
        self.assertEqual(len(data["days"]), 3)
        self.assertEqual(
            [day["title"] for day in data["days"]], ["抵达 · 适应", "城市地标", "返程"]
        )
        self.assertEqual([day["index"] for day in data["days"]], [0, 1, 2])

    def test_five_day_trim(self):
        data = self.data_of(query="5天马来西亚情侣轻松游")
        self.assertEqual(
            [day["title"] for day in data["days"]],
            ["抵达 · 适应", "城市地标", "乔治市老城", "仪式日", "返程"],
        )

    def test_clamped_days_reported(self):
        data = self.data_of(query="12天马来西亚")
        self.assertEqual(data["parsed"]["days"], 7)
        self.assertEqual(data["parsed"]["rawDays"], 12)
        self.assertEqual(len(data["days"]), 7)

    def test_slow_pace_drops_last_sight(self):
        data = self.data_of(query="7天马来西亚情侣游", pace="slow")
        day1 = data["days"][1]
        self.assertEqual(len(day1["items"]), 3)
        self.assertNotIn("KLCC 公园音乐喷泉", [item["title"] for item in day1["items"]])

    def test_unsupported_destination(self):
        destination = self.destination(
            overrides={"code": "japan", "name": "日本", "regionGroups": []}
        )
        response = self.generate(payload=self.payload(query="5天日本", destination=destination))
        self.assertEqual(response.status_code, 200)
        data = response.json()["data"]["days"]
        self.assertEqual(len(data), 5)
        self.assertEqual(data[0]["city"], "日本")

    def test_east_only_group_has_no_sample_days(self):
        response = self.generate(payload=self.payload(query="5天沙巴仙本那"))
        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(response.json()["data"]["days"]), 5)


if __name__ == "__main__":
    unittest.main()
