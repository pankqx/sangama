# The meeting, version council-2

`council.py` takes one market brief and returns everything both models said.

| Stage | What happens | Why |
|---|---|---|
| 1. Blind | Each model gets the same prompt and answers alone | Two independent opinions are worth more than one repeated |
| 2. Challenge | Each reads the other's answer once and may revise its own | Catches a misread fact. One round only: longer debates can drift to a shared mistake |
| 3. Team | The two revised probabilities are averaged | A formula cannot be talked round by a confident answer |

Each model must take a side on every stock: above 50% is UP, below is DOWN. Version 1 allowed a pass and told the models to stay near 50%, and they passed on everything.

The first answers are never overwritten. `blind_average` applies the stage 3 formula to the first answers, so the value of the challenge can be measured.

If a model fails at any stage, the reason goes into `errors` and there is no team call. Nothing is retried with a different model.

## Models

| Member | Default route | Model | Effort |
|---|---|---|---|
| claude | Claude Code with the Claude plan | `claude-opus-5-6` | high |
| gpt | Codex with the ChatGPT plan | `gpt-6.3-astra` | high |

Change one with an environment variable, for example `SANGAMA_GPT_ROUTE=openai` or `SANGAMA_GPT_MODEL=...`. Routes: `claude-cli`, `codex-cli`, `anthropic`, `openai`. Each result records the settings used and a hash of the prompts.

Both run in an empty folder without web access. Claude has no tools. Codex is told not to use its own and is limited to reading. If it uses one anyway, its answer is rejected.

## Input and output

Input: JSON with a `stocks` list, each with a `symbol`. Any other fields are passed to the models as they are.

Output: `blind`, `revised`, `blind_average`, `team`, `errors`, plus version, times and hashes. Each forecast has `p_up_1d` and `p_up_5d` from 0 to 1, a `reason` and a `wrong_if`.

A changed prompt, model, effort or formula needs a new `VERSION`.
