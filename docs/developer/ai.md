# AI

AI is used in four places: conversation ideas between matched people, marketing drafts for staff, the Academy tutor, and optional first feedback on practical work. Matching itself does not use AI.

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

The tutor sends the question, the course's approved lessons and the learner's results in that course. First feedback sends the written part and the measurements. Neither sends names or files.

## Grounding the tutor

- The published lessons are the only ground truth, and each fact must cite a lesson ID
- The server checks every ID against the course. An answer with no valid citation is shown with a warning
- Each paragraph is labelled Fact, Idea or Not sure
- It is told that it cannot hear audio, and not to answer a live quiz question
- It cannot mark, pass or certify anyone

The tests cover consent, limits and the "not connected" path. **Nobody has reviewed live tutor output.** Do that before telling learners about it.

## Human approval

Marketing output is stored as `needs_review`. Using it creates a content draft, which still needs someone with `content.publish`.

## Not configured

The API returns 503 `ai_unconfigured` and the page says so. There is no pretend answer.
