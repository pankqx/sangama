"""Ask one model for one JSON answer. Four routes, one function: ask().

claude-cli  Claude Code, signed in with the Claude plan. No API key.
codex-cli   OpenAI Codex, signed in with the ChatGPT plan. No API key.
anthropic   Claude API. Needs ANTHROPIC_API_KEY and `pip install anthropic`.
openai      OpenAI API. Needs OPENAI_API_KEY and `pip install openai`.

Every route runs with no tools and no web access, so a model sees only the
prompt. A failure is raised, never replaced by another model: a silent switch
would put the wrong name on a forecast.
"""
import json
import os
import subprocess
import tempfile
from pathlib import Path

TIMEOUT = 900


class ProviderError(Exception):
    pass


def run(cmd, prompt, cwd, env=None):
    try:
        done = subprocess.run(cmd, input=prompt, capture_output=True, text=True,
                              timeout=TIMEOUT, cwd=cwd, env=env)
    except FileNotFoundError:
        raise ProviderError(f"{cmd[0]} is not installed on this computer") from None
    except subprocess.TimeoutExpired:
        raise ProviderError(f"{cmd[0]} gave no answer in {TIMEOUT // 60} minutes") from None
    return done


def plan_env(*keys):
    """Hide API keys from a CLI, so it bills the subscription and not the API account."""
    return {k: v for k, v in os.environ.items() if k not in keys}


def claude_cli(cfg, system, prompt, schema):
    cmd = ["claude", "-p", "--model", cfg["model"], "--effort", cfg["effort"],
           "--output-format", "json", "--json-schema", json.dumps(schema),
           "--system-prompt", system, "--tools", "", "--safe-mode",
           "--strict-mcp-config", "--no-session-persistence"]
    with tempfile.TemporaryDirectory() as empty:
        done = run(cmd, prompt, empty, plan_env("ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN"))
    try:
        out = json.loads(done.stdout)
    except ValueError:
        raise ProviderError(f"Claude Code failed: {(done.stderr or done.stdout).strip()[-300:]}") from None
    if out.get("is_error") or not isinstance(out.get("structured_output"), dict):
        raise ProviderError(f"Claude Code gave no usable answer: {str(out.get('result'))[:300]}")
    used = sorted(out.get("modelUsage") or {})
    return out["structured_output"], {"models_used": used, "usage": out.get("usage")}


def tools_used(events):
    """The first tool in Codex's event stream, or an empty string."""
    for line in events.splitlines():
        try:
            kind = json.loads(line)["item"]["type"]
        except (ValueError, KeyError, TypeError):
            continue
        if kind in ("command_execution", "file_change", "mcp_tool_call", "web_search"):
            return kind
    return ""


def codex_cli(cfg, system, prompt, schema):
    with tempfile.TemporaryDirectory() as empty, tempfile.TemporaryDirectory() as side:
        ask_for, answer = Path(side, "schema.json"), Path(side, "answer.json")
        ask_for.write_text(json.dumps(schema))
        cmd = ["codex", "exec", "--model", cfg["model"], "--effort", cfg["effort"],
               "--sandbox", "read-only", "--web-search", "disabled", "--ephemeral",
               "--ignore-user-config", "--skip-git-repo-check", "--no-read-memories",
               "--no-subagents", "--color", "never", "--json", "--output-schema", str(ask_for),
               "--output-last-message", str(answer), "-"]
        done = run(cmd, system + "\n\nDo not run commands or read files.\n\n" + prompt,
                   empty, plan_env("OPENAI_API_KEY", "CODEX_API_KEY"))
        if done.returncode or not answer.exists():
            raise ProviderError(f"Codex failed: {(done.stderr or done.stdout).strip()[-300:]}")
        if used := tools_used(done.stdout):
            raise ProviderError(f"Codex used a tool ({used}), so its answer was not from the brief alone")
        try:
            return json.loads(answer.read_text()), {"models_used": [cfg["model"]]}
        except ValueError:
            raise ProviderError("Codex did not answer in JSON") from None


def anthropic_api(cfg, system, prompt, schema):
    try:
        import anthropic
    except ImportError:
        raise ProviderError("Run: pip install anthropic") from None
    try:
        with anthropic.Anthropic().messages.stream(
                model=cfg["model"], max_tokens=64000, system=system,
                thinking={"type": "adaptive"},
                output_config={"effort": cfg["effort"],
                               "format": {"type": "json_schema", "schema": schema}},
                messages=[{"role": "user", "content": prompt}]) as stream:
            r = stream.get_final_message()
        if r.stop_reason != "end_turn":
            raise ProviderError(f"Claude API stopped early: {r.stop_reason}")
        text = next(b.text for b in reversed(r.content) if b.type == "text")
        return json.loads(text), {"models_used": [r.model], "usage": {
            "input_tokens": r.usage.input_tokens, "output_tokens": r.usage.output_tokens}}
    except (anthropic.AnthropicError, StopIteration, ValueError, TypeError) as e:
        raise ProviderError(f"Claude API failed: {type(e).__name__}") from None


def openai_api(cfg, system, prompt, schema):
    try:
        import openai
    except ImportError:
        raise ProviderError("Run: pip install openai") from None
    try:
        r = openai.OpenAI().responses.create(
            model=cfg["model"], instructions=system, input=prompt, store=False,
            reasoning={"effort": cfg["effort"]},
            text={"format": {"type": "json_schema", "name": "forecast",
                             "schema": schema, "strict": True}})
        if r.status != "completed":
            raise ProviderError(f"OpenAI API stopped early: {r.status}")
        return json.loads(r.output_text), {"models_used": [r.model], "usage": {
            "input_tokens": r.usage.input_tokens, "output_tokens": r.usage.output_tokens}}
    except (openai.OpenAIError, ValueError) as e:
        raise ProviderError(f"OpenAI API failed: {type(e).__name__}") from None


ROUTES = {"claude-cli": claude_cli, "codex-cli": codex_cli,
          "anthropic": anthropic_api, "openai": openai_api}


def ask(cfg, system, prompt, schema):
    """cfg: {"route", "model", "effort"}. Returns (answer, details) or raises ProviderError."""
    return ROUTES[cfg["route"]](cfg, system, prompt, schema)
