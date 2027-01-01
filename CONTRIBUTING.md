# Contributing

1. Set up with [Install and run](docs/developer/setup.md).
2. Make a branch. Keep one purpose per pull request.
3. Write a test that fails without your change. For access, test the person who must be refused.
4. Run `pnpm check`, then `pnpm test:emulated`. Run `pnpm test:e2e` if the interface changed.
5. Update the guide in `docs/guides` if people will notice the change. Add a line to `CHANGELOG.md`.

## Rules

- Clients never write to the database. Add an API route.
- Every route checks who is asking. Hiding a button is not a check.
- Never commit secrets, `.env` files or real people's data. Test data uses `example.test`.
- Never show a feature as working when it is not. Return `not_configured` and say so.
- Never invent a match reason, a statistic or an endorsement.
- Interface text is short, in sentence case, and says what to do next.
- Commit messages follow `type(scope): what changed`.

## Style

`pnpm format` formats code. `pnpm lint` must pass.
