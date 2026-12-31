# For Claude and Codex working in this repository

- PROTOCOL.md describes the meeting. A changed prompt, model, effort or formula needs a new `VERSION` in `council.py`.
- Never show one model the other's answer before both first answers are saved.
- Never replace a failed model with another one.
- Never read or commit `private.json`, `.env` or a journal.
- The model that wrote a major change does not review it.

- The app in `docs/` has no build step and no dependencies except the vendored PDF.js. Model text never becomes HTML: use `toDom` or `textContent`.
- Services go in `docs/providers.json`. Only official interfaces, never scraping a chat website.
- `--a` and `--b` are the two models and nothing else. Look at a screenshot in light, dark and phone width after a visual change.

Test: `python3 -m unittest` and `node --test tests/app.test.mjs`.
