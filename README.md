# Sangama

Ask any two AI models at once. Read them side by side, let them check each other, and follow every thought on a map.

**[Open the app](https://pankqx.github.io/sangama/)** · no account, no server, your own keys

![Two answers side by side](docs/art/read.png)

*Sangama* is Sanskrit for the place where rivers meet. The two models are two rivers with their own colours, and the otter sees both.

## What it does

- **Two answers you can read.** They fill the window. Drag the line between them, open one at full size, or change the text size.
- **Any two models.** Gemini, Groq, OpenRouter, Mistral, Cohere, NVIDIA and Puter have free tiers. OpenAI, Claude, Grok and DeepSeek work with a paid key. OpenRouter connects with one click.
- **Meeting.** Both answer alone, each checks the other, then one writes the joint answer.
- **A map.** Click any answer and the next question grows from it. A branch remembers only what it grew from. Save the map as a picture.
- **Summary map.** A topic, a long text or a PDF becomes a few short cards. Ask about any card.
- **Blind vote.** Hide the names, vote for the better answer, and see which models do best on your questions.
- **Settings for almost everything**: roles for each side, standing instructions, length, language, memory, colours, fonts, layout.

![The map](docs/art/map.png)

## Start

**In the browser:** open the app, go to Settings, connect a maker, pick two models.

**On your computer**, with Python 3.10 or newer and nothing to install:

```bash
git clone https://github.com/pankqx/sangama.git
cd sangama
python3 chat.py
```

It opens http://127.0.0.1:8766. This version can also use the Claude and ChatGPT subscriptions you are signed in to through Claude Code and Codex, your Ollama models, and makers that refuse calls from web pages (Groq is one).

## Your keys and chats

- Chats stay in your browser. Export them from Settings now and then.
- Keys last until you close the tab, unless you turn on *Remember keys on this device*. Exports never contain them.
- Each question goes straight to the makers of the two models you picked, and to nobody else. In the local version it passes through `chat.py` on your own computer.
- Many free tiers may train on what you send. Settings says which. Do not send secrets.
- All pages under `pankqx.github.io` share one browser storage, so only trusted projects should be published there.

Duck.ai and LMArena are not connected: neither has a public interface for apps, and their terms forbid automatic use.

## How it is built

Plain HTML, CSS and JavaScript in `docs/`, with no build step. `chat.py` uses only Python's standard library.

| File | Job |
|---|---|
| `docs/providers.json` | The services. Add one here and both versions have it |
| `docs/app/engine.js` | Runs a turn: answers, checks, joint answer, summary map |
| `docs/app/ai.js` | One streamed request to one model |
| `docs/app/prompts.js` | Every word said to a model, and what each one remembers |
| `docs/app/layout.js`, `map.js`, `read.js` | Places on the map, the map, the reading view |
| `docs/app/markdown.js` | Shows answers without ever using them as HTML |
| `tools/make_art.py` | Draws the otter. To swap the art, replace `docs/art/hero.svg` and `icon.svg` |

Tests: `python3 -m unittest` and `node --test tests/app.test.mjs`.

## Also in this repository

- **Market meeting:** `python3 council.py < brief.json` runs a blind forecast, one challenge round and a team call. [hearthing](https://github.com/pankqx/hearthing) calls it once per trading day. [PROTOCOL.md](PROTOCOL.md) explains it. It shares no code with the app.
- **Manual review:** [docs/review.html](docs/review.html), for pasting two answers by hand. With paid API keys in `private.json` (copy `example.json`, then `chmod 600 private.json`), `python3 server.py` serves it at http://127.0.0.1:8765/review and can send both requests.

Fonts: Bricolage Grotesque and Hanken Grotesk (SIL OFL). Icons: Lucide (ISC). PDF reading: PDF.js (Apache 2.0).
