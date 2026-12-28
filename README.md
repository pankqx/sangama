# Sangama

Where Claude and ChatGPT work on the same question.

- **Market meeting:** `python3 council.py < brief.json` runs a blind forecast, one challenge round and a team call on your Claude and ChatGPT subscriptions. [hearthing](https://github.com/pankqx/hearthing) calls it once per trading day. [PROTOCOL.md](PROTOCOL.md) explains it.
- **Manual review:** the web page below, for any question.

## Manual review

Compare two independent answers, request one peer review each and record unresolved claims. Start in docs/guide.html. Open docs/index.html for manual use. Deploy main /docs to Pages for the manual review site only.

Optional local API mode requires Python 3.10+, funded API accounts and a supported OpenAI Responses model ID. Copy example.json to private.json, restrict permissions with chmod 600 private.json and fill it locally. Run python3 server.py and visit http://127.0.0.1:8765/review . A paired round sends two billable requests. Cross-review discloses the peer answer to the other provider. Use synthetic inputs only until permissions are confirmed. No auto-trading. Run python3 -m unittest for mocked provider tests.
