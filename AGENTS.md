# For Claude and Codex working in this repository

- PROTOCOL.md describes the meeting. A changed prompt, model, effort or formula needs a new `VERSION` in `council.py`.
- Never show one model the other's answer before both first answers are saved.
- Never replace a failed model with another one.
- Never read or commit `private.json`, `.env` or a journal.
- The model that wrote a major change does not review it.

Test: `python3 -m unittest`.
