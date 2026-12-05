# rorlnopol_tests

Test automation framework for the [Rolnopol](https://github.com/jaktestowac/rolnopol) web application, built with [Playwright](https://playwright.dev/) and TypeScript: end-to-end UI tests, REST API tests and frontend tests on mocked API responses.

| Document                                                             | Content                                                                              |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| README (this file)                                                   | running the application and the tests, environments, CI                              |
| [Architecture](./docs/ARCHITECTURE.md)                               | technologies, project structure, layers, fixtures, test design, test data, reporting |
| [Assumptions and limitations](./docs/ASSUMPTIONS-AND-LIMITATIONS.md) | what the framework assumes, where it stops, application bugs found by the tests      |

## Quick start

```bash
npm run app:up                        # start the application under test (Docker)
npm ci                                # install dependencies
npx playwright install chromium       # install the browser
npm test                              # run all tests
npm run report                        # open the HTML report
npm run report:allure                 # build the Allure report: allure-report/index.html
```

## Table of contents

- [Prerequisites](#prerequisites)
- [Running the application under test](#running-the-application-under-test)
  - [With Docker (recommended)](#with-docker-recommended)
  - [Changing the application version](#changing-the-application-version)
  - [Resetting application data](#resetting-application-data)
  - [Without Docker (fallback)](#without-docker-fallback)
- [Demo accounts](#demo-accounts)
- [Project setup](#project-setup)
- [Test suites](#test-suites)
- [Running tests](#running-tests)
- [Environments and configuration](#environments-and-configuration)
  - [One file per environment](#one-file-per-environment)
  - [Rate limits and the synthetic token](#rate-limits-and-the-synthetic-token)
  - [Selecting an environment](#selecting-an-environment)
  - [Adding an environment (dev, qa, ...)](#adding-an-environment-dev-qa-)
  - [Test accounts](#test-accounts)
- [Continuous integration](#continuous-integration)
  - [Lint (`lint.yml`)](#lint-lintyml)
  - [Tests (`tests.yml`)](#tests-testsyml)
- [Code quality](#code-quality)
- [Troubleshooting](#troubleshooting)

## Prerequisites

- [Docker](https://docs.docker.com/get-docker/) with Docker Compose v2 (`docker compose`)
- [Node.js](https://nodejs.org/) 22 or newer (see `.nvmrc`)
- [Git](https://git-scm.com/)

## Running the application under test

The source code of Rolnopol is **not** stored in this repository. The Docker image is built from a **pinned revision** of the upstream repository, so tests always run against a known version of the application, locally and in CI alike.

Rolnopol needs no external database: it stores its data in JSON files inside the container.

### With Docker (recommended)

```bash
# Build the image and start the app; waits until the app reports healthy
docker compose up -d --build --wait
```

The application is then available at:

| What        | URL                                      |
| ----------- | ---------------------------------------- |
| Web UI      | http://localhost:3000                    |
| Swagger UI  | http://localhost:3000/api-docs           |
| Healthcheck | http://localhost:3000/api/v1/healthcheck |

Other useful commands:

```bash
docker compose ps                 # status (should be "healthy")
npm run app:logs                  # follow application logs (docker compose logs -f rolnopol)
npm run app:down                  # stop and remove the container (docker compose down)
```

The image builds on both `amd64` (e.g. GitHub Actions runners) and `arm64` (e.g. Apple Silicon Macs).

To expose the app on a different host port:

```bash
APP_PORT=3001 docker compose up -d --wait
```

### Changing the application version

The pinned revision is defined in [`docker-compose.yml`](./docker-compose.yml) (`ROLNOPOL_REF`, a commit SHA from the upstream repository). To try another version without editing the file:

```bash
ROLNOPOL_REF=<commit-sha> docker compose up -d --build --wait
```

### Resetting application data

The application persists every change (including logins) to its JSON files, so state accumulates while the container runs. There are two ways to get back to the initial state:

```bash
# Restore the built-in base state without restarting the container
curl -X POST http://localhost:3000/api/debug/database/restore-base

# Or recreate the container from the image
docker compose down && docker compose up -d --wait
```

### Without Docker (fallback)

Requires [Node.js](https://nodejs.org/) 22 or newer.

```bash
git clone https://github.com/jaktestowac/rolnopol.git .app
git -C .app checkout 02751a9497d28817b7a0071bdc50e9d8549585ac
npm --prefix .app ci
npm --prefix .app start
```

The `.app/` directory is git-ignored.

## Demo accounts

Rolnopol ships with pre-configured demo users, for example:

| Email                        | Password      | Notes                  |
| ---------------------------- | ------------- | ---------------------- |
| `demo@example.com`           | `demo123`     | account with seed data |
| `emptyuser@rolnopol.demo.pl` | `demoPass123` | account with no data   |

The full list is in the [Rolnopol README](https://github.com/jaktestowac/rolnopol#demo-credentials).

## Project setup

```bash
npm ci                          # install dependencies (also installs the Git pre-commit hook)
npx playwright install chromium # install the browser used by UI tests
```

## Test suites

| Project  | File                               | What it tests                                                                                                                                                                            |
| -------- | ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ui`     | `tests/ui/farm-setup.spec.ts`      | register → log in → add field → add cows, goats and sheep to the field → add two staff members and assign them → farm overview lists everything                                          |
| `ui`     | `tests/ui/marketplace.spec.ts`     | seller offers a field, buyer buys it, ownership and both balances change; purchase blocked with "Insufficient funds", balance unchanged, finance page available; offers filtered by text |
| `ui`     | `tests/ui/farm.spec.ts`            | fields created through the API are listed on the farm page                                                                                                                               |
| `ui`     | `tests/ui/financial.spec.ts`       | income added through the API is the latest transaction and sets the balance; history filtered by transaction type                                                                        |
| `api`    | `tests/api/user-data.spec.ts`      | profile for every role; data of the logged-in user only; balance equals the sum of transactions; empty account; each worker on its own account                                           |
| `api`    | `tests/api/marketplace.spec.ts`    | purchase without funds rejected, balance and history unchanged; users do not see their own offers, others do                                                                             |
| `api`    | `tests/api/authorization.spec.ts`  | protected endpoints without a token and with a forged token; user token rejected by the admin API; admin sees all accounts                                                               |
| `mocked` | `tests/mocked/alerts.spec.ts`      | alerts rendered from the API, filters, empty state, celebration banner behind a feature flag, 5 kinds of invalid responses, HTML in error messages (known bug)                           |
| `mocked` | `tests/mocked/commodities.spec.ts` | for `withData` and `empty` users: prices and portfolio; error, empty and malformed responses (one known bug)                                                                             |

The first three UI scenarios are the ones listed in the application's documentation (`/docs.html#e2e-scenarios`); the farm, financial and offer filter tests prepare their data through the API and check it in the UI. API tests fail when any call is slower than `apiResponseBudgetMs` (500 ms locally); the whole `api` project runs in a few seconds. Details: [Architecture](./docs/ARCHITECTURE.md).

## Running tests

Start the application first (see [above](#with-docker-recommended)), then:

| Command                 | What it runs                                                                                                   |
| ----------------------- | -------------------------------------------------------------------------------------------------------------- |
| `npm run app:up`        | starts the application under test in Docker and waits until it is healthy                                      |
| `npm run app:down`      | stops and removes the application container                                                                    |
| `npm run app:logs`      | follows the application logs                                                                                   |
| `npm test`              | all projects                                                                                                   |
| `npm run test:api`      | project `api`: REST API tests                                                                                  |
| `npm run test:ui`       | project `ui`: end-to-end UI tests (Chromium)                                                                   |
| `npm run test:mocked`   | project `mocked`: UI tests with mocked API responses (Chromium)                                                |
| `npm run report`        | opens the HTML report of the last run                                                                          |
| `npm run report:allure` | builds the Allure report of the last run as one file, `allure-report/index.html`, which opens without a server |

Every project can be run on its own, and tests always run **in parallel** (`fullyParallel`), both across and within files. The number of workers equals the number of CPU cores, capped at the size of the account pool (see [Test accounts](#test-accounts)).

Useful Playwright options can be passed after `--`:

```bash
npm run test:ui -- --grep @e2e       # only tests tagged @e2e
npm run test:ui -- --headed          # watch the browser
npm run test:ui -- --workers=1       # run sequentially
```

## Environments and configuration

### One file per environment

Every environment is a single JSON file in [`src/config/envs/`](./src/config/envs), named after the environment. Today there is one, [`local.json`](./src/config/envs/local.json), which points to the application on `localhost`:

```json
{
  "baseUrl": "http://localhost:3000",
  "apiUrl": "http://localhost:3000/api",
  "apiResponseBudgetMs": 500,
  "syntheticToken": "rolnopol-local-synthetic-token",
  "users": {
    "withData": { "email": "demo@example.com", "password": "demo123" },
    "empty": { "email": "emptyuser@rolnopol.demo.pl", "password": "demoPass123" },
    "pool": [{ "email": "test@example.com", "password": "brownPass123" }]
  },
  "admin": { "username": "superadmin", "password": "SuperPass1234" }
}
```

| Key                   | Meaning                                                              |
| --------------------- | -------------------------------------------------------------------- |
| `baseUrl`             | URL of the web UI                                                    |
| `apiUrl`              | URL of the REST API                                                  |
| `apiResponseBudgetMs` | the longest accepted response time of an API call in API tests       |
| `syntheticToken`      | optional; sent as `X-Synthetic-Token` with every request (see below) |
| `users`               | test accounts by role (see [Test accounts](#test-accounts))          |
| `admin`               | administrator account                                                |

The file is validated when tests start. A missing key or a wrong value (e.g. an invalid URL or email) stops the run with a message that names the file and the field.

### Rate limits and the synthetic token

Rolnopol limits requests per IP address (100 per 30 s for most of the API). Parallel scenarios that create users and data exceed that limit and get `429 Too many requests`. The application lets verified test traffic skip the limiter: a request with the header `X-Synthetic-Token` equal to the server's `SYNTHETIC_TOKEN` is classed as `synthetic_verified`.

- `docker-compose.yml` starts the application with `SYNTHETIC_TOKEN` (default `rolnopol-local-synthetic-token`, can be overridden with the variable of the same name) and mounts `docker/feature-flags.ini`, which pins the `syntheticMonitoringEnabled` flag on.
- `local.json` holds the same token as `syntheticToken`; Playwright sends it with every request from the browser and from the API clients (`extraHTTPHeaders`).
- On a shared environment, put the token in a secret and reference it with `"syntheticToken": "${SYNTHETIC_TOKEN}"`, or leave the key out to run without it.

### Selecting an environment

The environment is selected with the `ENV` variable, which is the name of the file without `.json`. The default is `local`.

```bash
npm test               # src/config/envs/local.json
ENV=qa npm test        # src/config/envs/qa.json
ENV=dev npm run test:api
```

`ENV` can also be set in a `.env` file (see [`.env.example`](./.env.example)). An unknown name lists the available environments: `Unknown ENV "staging". Available envs: local.`

Two optional variables override URLs of any environment without editing its file:

```bash
BASE_URL=http://localhost:3001 npm test   # also sets apiUrl to <BASE_URL>/api
API_URL=http://localhost:3001/api npm test
```

### Adding an environment (dev, qa, ...)

The setup is ready for further environments; adding one requires no code changes:

1. Copy `src/config/envs/local.json` to `src/config/envs/<name>.json`, e.g. `qa.json`.
2. Set its URLs, accounts and response time budget.
3. Run with `ENV=qa npm test`.

**Secrets are not committed.** Any value can be a `${VARIABLE}` placeholder, filled in from the environment when tests start:

```json
{
  "baseUrl": "https://qa.rolnopol.example",
  "apiUrl": "https://qa.rolnopol.example/api",
  "apiResponseBudgetMs": 1000,
  "admin": { "username": "qa-admin", "password": "${QA_ADMIN_PASSWORD}" }
}
```

Placeholder values are read from the shell, from CI secrets, or from `.env` / `.env.<name>` files (git-ignored). A missing variable stops the run with `Missing environment variable "QA_ADMIN_PASSWORD" required by src/config/envs/qa.json.`

### Test accounts

Tests use the accounts that ship with Rolnopol's seed data; tests choose one with `test.use({ apiAs: role })` (API) or `test.use({ loggedInAs: role })` (browser), where the role is `withData`, `empty` or `worker`, and the report shows the account each test used. New accounts are created only where a scenario needs them: registration is the scenario itself, and the marketplace sale needs two users with a known state. They are deleted after the test, so the application's data does not grow with every run. Every environment defines the same **roles**, so a test asks for a role, not for a specific email:

| Role             | Purpose                                     | Local account                    |
| ---------------- | ------------------------------------------- | -------------------------------- |
| `users.withData` | read-only scenarios on an account with data | `demo@example.com`               |
| `users.empty`    | empty-state scenarios                       | `emptyuser@rolnopol.demo.pl`     |
| `users.pool`     | scenarios that modify data                  | all other usable seeded accounts |
| `admin`          | admin API (`adminApi` fixture)              | `superadmin`                     |

**Parallel execution:** each Playwright worker gets its own account from `users.pool`, and the number of workers is capped at the pool size. Tests that change data never touch the same account at the same time.

The accounts in `src/config/envs/local.json` are not typed in by hand. `npm run users:sync` downloads them from Rolnopol's seed data (`data/database-base-state.json`, the state the application is reset to) at the revision the Docker image is built from (`ROLNOPOL_REF` in `docker-compose.yml`). Inactive accounts and accounts marked as `protected` in Rolnopol (login rejected by design) are skipped. Run it again after changing `ROLNOPOL_REF`:

```bash
npm run users:sync
```

These are public demo accounts of Rolnopol, so `local.json` is committed.

## Continuous integration

### Lint (`lint.yml`)

Runs on every pull request: ESLint (`npm run lint`), the TypeScript compiler (`npm run typecheck`) and Prettier (`npm run format:check`), the same checks as the pre-commit hook, for the whole repository.

### Tests (`tests.yml`)

Started manually: **Actions → Tests → Run workflow** (available once the workflow is on the default branch).

| Input     | Default | Meaning                                                                                                                      |
| --------- | ------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `env`     | `local` | environment (`ENV`); for now only `local` is available                                                                       |
| `shards`  | `3`     | runners for `ui` and `mocked` when the project has more than 5 tests (1–10)                                                  |
| `workers` | `auto`  | Playwright workers on each runner: a number, or `auto` for one per CPU core of the runner (at most the size of `users.pool`) |

How it runs:

1. **Prepare matrix** validates the inputs, counts the tests of each project (`playwright test --list`) and builds the list of shards. Only the browser projects listed in `SHARDED_PROJECTS` (`ui`, `mocked`) are split, and only when they have more than 5 tests (`MAX_TESTS_WITHOUT_SHARDING`): into `shards` runners, but never more runners than tests. `api` always runs on one runner, since it finishes in a few seconds and each extra runner costs about a minute of setup (application image, `npm ci`). The split is written to the run summary.
2. **Test** runs a matrix of `project × shard`, e.g. with the defaults and the current tests 7 jobs (`api` × 1, `ui` × 3, `mocked` × 3) run at the same time. Each job prints the runner's CPU cores and memory to the run summary, starts its own copy of the application (`docker compose up`), runs `playwright test --project=<project> --shard=<n>/<total>` and uploads a blob report. Browser projects run inside the official Playwright image (`mcr.microsoft.com/playwright:v<version>-noble`, the version taken from `@playwright/test`), which already contains Chromium and its system libraries; the image is pulled while the application image is being built, so no browser installation step is needed. `api` runs directly on the runner. Every job has its own application instance, so jobs never share data.
3. **Merge reports** combines all blob reports (`playwright.merge.config.ts`) into one HTML report and one JUnit file, published as the `playwright-report` artifact, builds the Allure report, published as the `allure-report` artifact (both kept 14 days), and writes the test summary.

**Why `auto` workers.** A worker is one Playwright process running one test at a time. GitHub's standard hosted runners for public repositories have 4 CPU cores and 16 GB of memory (private repositories get 2 cores), so the old fixed value of 2 left half of a runner idle. With `auto`, Playwright uses `os.availableParallelism()`, so the number follows whatever runner the job gets instead of assuming one; the **Runner resources** step shows the cores each job actually had. The cap at the size of `users.pool` (12 accounts) still keeps every worker on its own account. A fixed number can still be given, e.g. to compare runs.

Where to see the results on GitHub:

| Place                                  | What it shows                                                                                                                                                |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Run page → **Summary**                 | totals (passed / failed / flaky / skipped, wall time), a table per project, failed and flaky tests first, every test with its duration, retries and location |
| Log of a test job → step **Run tests** | each test of that shard with ✓ / ✘ and its duration (`list` reporter)                                                                                        |
| Run page → **Annotations**             | failed tests with the error message and file/line (`github` reporter)                                                                                        |
| Artifact `playwright-report`           | full HTML report (open `index.html`), JUnit XML                                                                                                              |
| Artifact `allure-report`               | Allure report in one file (open `index.html`): tests grouped by project, steps with screenshots, requests and responses inside them                          |

The summary can be produced locally from any JSON report:

```bash
PLAYWRIGHT_JSON_OUTPUT_NAME=results.json npx playwright test --reporter=json
npm run report:summary -- results.json
```

The same run locally, for one shard:

```bash
npx playwright test --project=ui --shard=1/3 --workers=2
```

## Code quality

| Command                | What it does                                  |
| ---------------------- | --------------------------------------------- |
| `npm run lint`         | ESLint (type-aware rules + Playwright plugin) |
| `npm run lint:fix`     | ESLint with auto-fix                          |
| `npm run format`       | formats all files with Prettier               |
| `npm run format:check` | checks formatting                             |
| `npm run typecheck`    | TypeScript compiler, no output                |

A **pre-commit hook** (Husky + lint-staged) runs ESLint and Prettier on staged files and blocks the commit if any check fails. The rules are described in [Architecture › Code quality rules](./docs/ARCHITECTURE.md#code-quality-rules).

## Troubleshooting

| Problem                                    | Solution                                                               |
| ------------------------------------------ | ---------------------------------------------------------------------- |
| `port is already allocated` on port 3000   | Another process uses the port. Stop it, or start with `APP_PORT=3001`. |
| Container is `unhealthy` or restarting     | Check `docker compose logs rolnopol`.                                  |
| Old application version after a ref change | Rebuild the image: `docker compose up -d --build --wait`.              |
