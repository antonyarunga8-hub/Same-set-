# CI/CD

`.github/workflows/ci.yml` runs on every push to `main` and `build/**` branches, and on pull requests.

| Job | Steps |
|---|---|
| `check` | Install from the lockfile, lint, typecheck, unit tests, production build, index file is current, dependency audit |
| `emulated` | Rules and integration tests on the Firebase emulators |
| `e2e` | Browser journeys. Keeps traces if something fails |
| `secrets` | Scans the history for committed secrets |
| `deploy-config` | Checks the files a deployment needs |

`.github/workflows/desktop.yml` builds Windows, macOS and Linux installers. It runs only when someone starts it, because macOS minutes cost more. The installers are unsigned.

## Deployment from GitHub

There is no automatic deployment, because no production project exists yet. To add one, use Workload Identity Federation instead of a service account key, put it behind a protected `production` environment with a required reviewer, and run the steps in [Deployment](deployment.md).
