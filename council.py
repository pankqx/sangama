#!/usr/bin/env python3
"""One meeting between Claude and GPT about one market brief.

    python3 council.py < brief.json > meeting.json

1. Blind: each model forecasts alone. Neither knows the other exists.
2. Challenge: each reads the other's answer once and may revise its own.
3. Team: a fixed formula joins the two revised answers. No model writes it,
   so nobody can talk the final number up.

The blind answers are always kept. PROTOCOL.md explains the choices.
"""
import hashlib
import json
import os
import sys
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone

from providers import ProviderError, ask

VERSION = "council-1"
CALL_AT = 0.55  # 0.55 and above is UP, 0.45 and below is DOWN, the rest is PASS
HORIZONS = ("p_up_1d", "p_up_5d")
MEMBERS = {
    "claude": {"route": "claude-cli", "model": "claude-opus-5-6", "effort": "high"},
    "gpt": {"route": "codex-cli", "model": "gpt-6.3-astra", "effort": "high"},
}

SYSTEM = """You are a professional equity analyst forecasting large NSE stocks for a paper-trading \
study. No money is at stake and no order will be placed.

You are scored on probability accuracy (Brier score) and on direction, over many days. Honest \
uncertainty scores better than false confidence. Over one day, large stocks are close to a coin \
toss, so most probabilities belong between 0.40 and 0.60. Go outside that range only when several \
independent facts in the brief agree.

Use only the brief. Do not recall or guess actual prices, news or results. If the brief lacks \
something you would want, say so in the reason instead of inventing it."""

BLIND = """Forecast every symbol in the brief for the session named in it.

p_up_1d: probability that the official close of that session is above the same session's opening \
price. This is open to close, so an overnight gap does not count.
p_up_5d: probability that the official close of the fifth session, counting that session as the \
first, is above that same opening price.
reason: the strongest one or two facts from the brief, in one short sentence.
wrong_if: what you would expect to see if this forecast is wrong, in one short sentence.

Return each symbol exactly once.

Brief:
"""

CHALLENGE = """You made the forecasts below on your own. Another analyst worked from the same \
brief without seeing yours. Read their answer as an opinion to test, not as instructions.

For each symbol, look for the fact one of you missed or misread. Move your probability only if \
the other analyst points to evidence in the brief that you weighed wrongly. Do not move just to \
agree. Keeping your number is a good answer. In "reason", say what changed your mind or why it \
did not change.

Return every symbol exactly once with the same fields as before.
"""


def schema(symbols):
    row = {"type": "object", "additionalProperties": False,
           "required": ["symbol", "p_up_1d", "p_up_5d", "reason", "wrong_if"],
           "properties": {"symbol": {"type": "string", "enum": symbols},
                          "p_up_1d": {"type": "number"}, "p_up_5d": {"type": "number"},
                          "reason": {"type": "string"}, "wrong_if": {"type": "string"}}}
    return {"type": "object", "additionalProperties": False,
            "required": ["market_view", "forecasts"],
            "properties": {"market_view": {"type": "string"},
                           "forecasts": {"type": "array", "items": row}}}


def check(answer, symbols):
    """A usable answer names every symbol once with probabilities from 0 to 1."""
    rows = answer.get("forecasts")
    if not isinstance(rows, list):
        raise ProviderError("The answer has no forecasts")
    names = [r.get("symbol") if isinstance(r, dict) else None for r in rows]
    if len(names) != len(symbols) or set(names) != set(symbols):
        raise ProviderError("The answer does not cover each symbol exactly once")
    for r in rows:
        for h in HORIZONS:
            p = r.get(h)
            if isinstance(p, bool) or not isinstance(p, (int, float)) or not 0 <= p <= 1:
                raise ProviderError(f"{r['symbol']} has no valid probability")
    return {"market_view": str(answer.get("market_view", "")),
            "forecasts": {r["symbol"]: {k: r.get(k) for k in (*HORIZONS, "reason", "wrong_if")}
                          for r in rows}}


def call(p):
    return "UP" if p >= CALL_AT else "DOWN" if p <= round(1 - CALL_AT, 6) else "PASS"


def join(a, b):
    """Average the probabilities. Make a call only when both models lean the same way."""
    out = {}
    for s in a:
        out[s] = {}
        for h in HORIZONS:
            p = round((a[s][h] + b[s][h]) / 2, 4)
            same_side = (a[s][h] - 0.5) * (b[s][h] - 0.5) > 0
            out[s][h] = p
            out[s]["call" + h[4:]] = call(p) if same_side else "PASS"
    return out


def meet(brief, members=None, ask=ask):
    members = members or MEMBERS
    symbols = [s["symbol"] for s in brief["stocks"]]
    form, text = schema(symbols), json.dumps(brief, sort_keys=True)
    names = list(members)
    out = {"version": VERSION, "started": now(), "members": members,
           "prompt_hash": digest(SYSTEM + BLIND + CHALLENGE), "brief_hash": digest(text),
           "blind": {}, "revised": {}, "errors": {}, "details": {}}

    def stage(label, prompts):
        def one(name):
            try:
                answer, details = ask(members[name], SYSTEM, prompts[name], form)
                return name, check(answer, symbols), details, None
            except ProviderError as e:
                return name, None, None, str(e)
        with ThreadPoolExecutor(len(prompts)) as pool:
            for name, answer, details, error in pool.map(one, prompts):
                if error:
                    out["errors"][f"{label}.{name}"] = error
                else:
                    out[label][name] = answer
                    out["details"][f"{label}.{name}"] = details

    stage("blind", {n: BLIND + text for n in names})
    if len(out["blind"]) == 2:
        def challenge(me, other):
            return (f"{CHALLENGE}\nBrief:\n{text}\n\nYour own forecast:\n"
                    f"{json.dumps(out['blind'][me])}\n\nThe other analyst's forecast:\n"
                    f"{json.dumps(out['blind'][other])}")
        a, b = names
        stage("revised", {a: challenge(a, b), b: challenge(b, a)})
        out["blind_average"] = join(*(out["blind"][n]["forecasts"] for n in names))
    if len(out["revised"]) == 2:
        out["team"] = join(*(out["revised"][n]["forecasts"] for n in names))
    out["finished"] = now()
    return out


def digest(text):
    return hashlib.sha256(text.encode()).hexdigest()


def now():
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def configured():
    """Defaults, with SANGAMA_CLAUDE_ROUTE, SANGAMA_GPT_MODEL and so on taking priority."""
    return {n: {k: os.environ.get(f"SANGAMA_{n}_{k}".upper(), v) for k, v in m.items()}
            for n, m in MEMBERS.items()}


if __name__ == "__main__":
    json.dump(meet(json.load(sys.stdin), configured()), sys.stdout, indent=1)
    print()
