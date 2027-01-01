# AI

AI is used in two places: conversation ideas between matched people, and marketing drafts for staff. Matching itself does not use AI.

## Provider

`apps/functions/src/ai.ts` defines `AiProvider` with two methods: `configured()` and `complete()`. Claude is the included provider, with model `claude-opus-5-6`. To add another, implement the interface and list it in `PROVIDERS`.

## Turning it on

1. Create a key in the Claude Console for this deployment.
2. `firebase functions:secrets:set ANTHROPIC_API_KEY`
3. Set `USE_AI_SECRET=true` in `apps/functions/.env.<project-id>` and deploy.

On your own machine: `ant auth login   # or set ANTHROPIC_API_KEY, ant CLI: https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart`. The server code reads `ANTHROPIC_API_KEY`, so the emulator needs that variable set in the shell that starts it.

Good to know: `claude-opus-5-6` requires 30-day data retention on the Anthropic side. An organisation with zero data retention should set `AI_MODEL=claude-opus-5-5`. Server-side fallbacks are enabled, so a declined request may be answered by another Claude model. The model that answered is stored with the draft.

## Limits

- 20 requests a day per member, 100 for marketing staff
- A monthly budget in dollars. At the limit, AI returns `ai_budget` and everything else keeps working
- Two people can pass the check at the same moment, so spending can slightly exceed the budget. Set a hard limit in the Claude Console too

## Privacy

Conversation ideas send only the reasons two people matched, and only if the person asking turned AI on. Names, messages and notes are not sent. Prompts are not logged.

## Human approval

Marketing output is stored as `needs_review`. Using it creates a content draft, which still needs someone with `content.publish`.

## Not configured

The API returns 503 `ai_unconfigured` and the page says so. There is no pretend answer.
