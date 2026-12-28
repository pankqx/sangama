import copy
import json
import unittest

import council
from providers import ProviderError, tools_used

BRIEF = {"session": "2027-01-04", "stocks": [{"symbol": "AAA"}, {"symbol": "BBB"}]}


def answer(a, b):
    return {"market_view": "flat", "forecasts": [
        {"symbol": s, "p_up_1d": p, "p_up_5d": p, "reason": "r", "wrong_if": "w"}
        for s, p in (("AAA", a), ("BBB", b))]}


class Desk:
    """Stands in for both providers and remembers every prompt."""
    def __init__(self, replies):
        self.replies, self.seen = copy.deepcopy(replies), []

    def __call__(self, cfg, system, prompt, schema):
        name = "claude" if cfg["model"].startswith("claude") else "gpt"
        self.seen.append((name, prompt))
        reply = self.replies[name].pop(0)
        if isinstance(reply, Exception):
            raise reply
        return reply, {}


class CouncilTests(unittest.TestCase):
    def test_blind_answers_survive_and_team_uses_the_revised_ones(self):
        desk = Desk({"claude": [answer(.70, .60), answer(.62, .60)],
                     "gpt": [answer(.40, .60), answer(.54, .56)]})
        m = council.meet(BRIEF, ask=desk)
        self.assertEqual(m["blind"]["claude"]["forecasts"]["AAA"]["p_up_1d"], .70)
        self.assertEqual(m["team"]["AAA"], {"p_up_1d": .58, "call_1d": "UP", "p_up_5d": .58, "call_5d": "UP"})
        self.assertEqual(m["blind_average"]["AAA"]["p_up_1d"], .55)
        self.assertEqual(m["blind_average"]["AAA"]["call_1d"], "PASS")  # they disagreed

    def test_both_models_get_the_same_blind_prompt_without_the_other_answer(self):
        desk = Desk({"claude": [answer(.6, .6)] * 2, "gpt": [answer(.6, .6)] * 2})
        council.meet(BRIEF, ask=desk)
        first, second = desk.seen[:2]
        self.assertEqual(first[1], second[1])
        self.assertNotIn("other analyst", first[1])

    def test_one_missing_model_means_no_team_call(self):
        desk = Desk({"claude": [answer(.6, .6)], "gpt": [ProviderError("signed out")]})
        m = council.meet(BRIEF, ask=desk)
        self.assertEqual(m["errors"], {"blind.gpt": "signed out"})
        self.assertIn("claude", m["blind"])
        self.assertNotIn("team", m)
        self.assertEqual(len(desk.seen), 2)

    def test_bad_answers_are_rejected(self):
        for bad in ({}, {"forecasts": [1, 2]}, answer(1.2, .5), answer(True, .5),
                    {"forecasts": answer(.5, .5)["forecasts"][:1]},
                    {"forecasts": answer(.5, .5)["forecasts"][:1] * 2}):
            with self.subTest(bad), self.assertRaises(ProviderError):
                council.check(bad, ["AAA", "BBB"])

    def test_codex_tool_use_is_noticed(self):
        quiet = '{"type":"turn.started"}\nnot json\n{"type":"item.completed","item":{"type":"agent_message"}}'
        self.assertEqual(tools_used(quiet), "")
        self.assertEqual(tools_used(quiet + '\n{"type":"item.started","item":{"type":"command_execution"}}'), "command_execution")

    def test_call_edges(self):
        self.assertEqual([council.call(p) for p in (.55, .5499, .45, .4501)], ["UP", "PASS", "DOWN", "PASS"])

    def test_meeting_is_plain_json(self):
        desk = Desk({"claude": [answer(.6, .6)] * 2, "gpt": [answer(.6, .6)] * 2})
        json.dumps(council.meet(BRIEF, ask=desk))


if __name__ == "__main__":
    unittest.main()
