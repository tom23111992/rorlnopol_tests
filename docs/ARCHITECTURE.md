# Architecture

How the framework is built and why. For running the tests see the [README](../README.md); for what the framework assumes and where it stops see [Assumptions and limitations](./ASSUMPTIONS-AND-LIMITATIONS.md).

## Contents

- [Technologies](#technologies)
- [Project structure](#project-structure)
- [Layers](#layers)
- [Fixtures](#fixtures)
- [UI tests and the Page Object Model](#ui-tests-and-the-page-object-model)
- [API tests](#api-tests)
- [Frontend tests on mocks](#frontend-tests-on-mocks)
- [Test data management](#test-data-management)
- [Parallel execution](#parallel-execution)
- [Reporting](#reporting)
- [Code quality rules](#code-quality-rules)

## Technologies

| Tool                                          | Used for                               | Why                                                                                                                                                                                                                          |
| --------------------------------------------- | -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Allure Report (`allure-playwright`, `allure`) | test report with steps                 | screenshots, requests and responses open inside the step they belong to, which the Playwright HTML report cannot be configured to do (see [Reporting](#reporting)); one self-contained HTML file that opens without a server |
| Playwright Test                               | UI, API and mocked tests in one runner | one tool for browser, HTTP and network mocking; fixtures, projects, sharding, parallelism and reports built in                                                                                                               |
| TypeScript (strict)                           | all code                               | typed page objects, API models and config catch mistakes before a test runs; `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`                                                                                        |
| zod                                           | validation of environment files        | a wrong config stops the run at start with the file and field named, instead of failing tests later                                                                                                                          |
| dotenv                                        | `.env` / `.env.<name>` files           | secrets and local overrides stay out of the repository                                                                                                                                                                       |
| Docker Compose                                | the application under test             | the same pinned application version locally and in CI, one command to start                                                                                                                                                  |
| ESLint (typescript-eslint, Playwright plugin) | static analysis                        | type-aware rules (floating promises, unsafe `any`) and Playwright rules (awaited calls, web-first assertions)                                                                                                                |
| Prettier                                      | formatting                             | no style discussions in review                                                                                                                                                                                               |
| Husky + lint-staged                           | pre-commit hook                        | lint and formatting are checked before code reaches the repository                                                                                                                                                           |
| GitHub Actions                                | CI                                     | lint on every pull request; tests on demand with a matrix of projects × shards and one merged report                                                                                                                         |

## Project structure

```
.
├── .github/workflows/
│   ├── lint.yml                    # ESLint, TypeScript and Prettier on every pull request
│   └── tests.yml                   # manually triggered test run (matrix + sharding + merged report)
├── docker/
│   ├── Dockerfile                  # image of the application under test (pinned revision)
│   └── feature-flags.ini           # flags pinned in the test instance (synthetic traffic)
├── docker-compose.yml              # starts the application under test
├── docs/                           # architecture, assumptions and limitations
├── scripts/
│   ├── sync-test-users.mts         # refreshes test accounts in src/config/envs/local.json
│   └── test-summary.mts            # Markdown summary of a JSON report (CI job summary)
├── src/
│   ├── api/
│   │   ├── base.client.ts          # HTTP call, response envelope, timing of every call
│   │   ├── models.ts               # typed API responses
│   │   └── clients/                # auth, users, fields, financial, user session, admin
│   ├── config/
│   │   ├── envs/local.json         # one JSON file per environment, selected with ENV
│   │   ├── env.schema.ts           # schema of an environment file
│   │   └── index.ts                # loads, resolves and validates the selected environment
│   ├── data/
│   │   ├── factories/              # unique users, fields, animals, staff
│   │   └── *.data.ts               # inputs and expected messages
│   ├── fixtures/
│   │   ├── pages.fixture.ts        # page objects
│   │   ├── users.fixture.ts        # worker account, setup API, createUser, deleteAfterTest
│   │   ├── browser.fixture.ts      # login through the API, extra browser sessions, uiStep
│   │   ├── page-api-recorder.ts    # records the page's API calls chosen in a uiStep
│   │   ├── api-session.fixture.ts  # API clients logged in as a role, response time budget
│   │   ├── mocks.fixture.ts        # apiMock
│   │   └── index.ts                # merges all fixtures into one `test`
│   ├── mocks/
│   │   ├── api-mock.ts             # page.route() helpers
│   │   └── data/                   # mocked API responses, invalid responses
│   ├── pages/
│   │   ├── components/             # notifications, confirmation modal
│   │   ├── utils/                  # select option by text, ROL amounts (formatRol, parseRol)
│   │   ├── base.page.ts            # path, open(), urlPattern, waiting for the front-end
│   │   └── *.page.ts               # one class per page
│   └── reporting/
│       ├── attachments.ts          # JSON and image attachments shown inside the current step
│       ├── reporters.ts            # Allure reporter settings shared by both configs
│       └── global-setup.ts         # clears old Allure results before a run
├── tests/
│   ├── api/                        # Playwright project "api"
│   ├── ui/                         # Playwright project "ui"
│   └── mocked/                     # Playwright project "mocked"
├── playwright.config.ts
├── playwright.merge.config.ts      # reporters for merging CI shards
├── allurerc.mjs                    # Allure report: single file, grouped by project
├── eslint.config.mjs
├── tsconfig.json
└── .env.example
```

## Layers

Each layer depends only on the layers below it. Tests never contain selectors, URLs or HTTP details.

| Layer         | Location                | Responsibility                                                                                |
| ------------- | ----------------------- | --------------------------------------------------------------------------------------------- |
| Tests         | `tests/`                | scenarios and assertions                                                                      |
| Fixtures      | `src/fixtures/`         | build what a test needs (page objects, logged-in clients, users, mocks) and clean up after it |
| Page objects  | `src/pages/`            | one class per page, extending `BasePage`; locators and user actions only, no assertions       |
| Components    | `src/pages/components/` | UI parts used by many pages, composed into page objects                                       |
| API clients   | `src/api/`              | typed calls to the REST API, used by API tests and for fast test data setup                   |
| Mocks         | `src/mocks/`            | replacing API responses in the browser                                                        |
| Test data     | `src/data/`             | factories producing unique data, inputs and expected messages                                 |
| Configuration | `src/config/`           | URLs, accounts and limits of the selected environment                                         |

Imports use path aliases: `@fixtures`, `@pages`, `@api`, `@mocks`, `@mocks/*`, `@config`, `@data/*`.

## Fixtures

The fixtures are split by responsibility and merged with `mergeTests` in `src/fixtures/index.ts`, so every test imports a single `test`:

| Fixture                                 | Module                   | What it gives                                                                                                                                                                                                                                                                          |
| --------------------------------------- | ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `loginPage`, `farmPage`, …              | `pages.fixture.ts`       | page objects for the test's page                                                                                                                                                                                                                                                       |
| `workerUser`                            | `users.fixture.ts`       | the account of the current worker from `users.pool`                                                                                                                                                                                                                                    |
| `api`                                   | `users.fixture.ts`       | clients for data setup: `auth`, `fields`, `financial`, `users`                                                                                                                                                                                                                         |
| `createUser(setup)`                     | `users.fixture.ts`       | registers a new user through the API, with optional fields and balance, as one report step (`create user "seller" with 1 field`); deleted after the test. Called in `beforeEach`, so the report shows it under Before Hooks                                                            |
| `deleteAfterTest(user)`                 | `users.fixture.ts`       | deletes a user after the test (for users registered through the UI)                                                                                                                                                                                                                    |
| `test.use({ loggedInAs: role })`        | `browser.fixture.ts`     | the browser starts logged in as `withData`, `empty` or `worker`, through `POST /login` instead of the form; the login is part of the `context` fixture, so tests without a page (API tests) never start a browser                                                                      |
| `openSession(name)`                     | `browser.fixture.ts`     | another, independent browser session with its own page objects; `name` labels its screenshots                                                                                                                                                                                          |
| `uiStep(title, body, { showApiCalls })` | `browser.fixture.ts`     | a boxed `test.step` with a screenshot of every open page at its end, also when it fails. `showApiCalls` lists the page's API calls to show under the step (`'POST /v1/marketplace/buy'`, a prefix of `METHOD /path`), each with `request` and `response`; other calls are not recorded |
| `test.use({ apiAs: role })`             | `api-session.fixture.ts` | the account `userApi` logs in as: `withData`, `empty` or `worker` (default)                                                                                                                                                                                                            |
| `credentialsFor(role)`                  | `users.fixture.ts`       | the credentials behind a role (`worker` is the worker's pool account)                                                                                                                                                                                                                  |
| `userApi`                               | `api-session.fixture.ts` | API client logged in as the `apiAs` role                                                                                                                                                                                                                                               |
| `apiFor(role)`                          | `api-session.fixture.ts` | another logged-in API client, for tests that need several users at once; the login is one report step (`log in to the API as "empty"`)                                                                                                                                                 |
| `anonymousApi`                          | `api-session.fixture.ts` | API client without a token (or with any token set by `authorize()`)                                                                                                                                                                                                                    |
| `adminApi`                              | `api-session.fixture.ts` | admin API client logged in with `admin` from the config                                                                                                                                                                                                                                |
| `apiTimings`                            | `api-session.fixture.ts` | every call made by the clients above, with its status and duration (response time budget)                                                                                                                                                                                              |
| `apiMock`                               | `mocks.fixture.ts`       | `respondWith`, `failWith`, `respondWithRaw`, `setFeatureFlags`                                                                                                                                                                                                                         |

## UI tests and the Page Object Model

```ts
test('purchase is blocked when the user has insufficient funds', async ({
  loginPage,
  marketplacePage,
}) => {
  await loginPage.openAndLoginAs(config.users.empty);
  await marketplacePage.open();

  const offer = marketplacePage.offers.first();
  await marketplacePage.buy(offer);

  await expect(marketplacePage.notifications.errorWith(INSUFFICIENT_FUNDS_MESSAGE)).toBeVisible();
});
```

- Locators prefer `data-testid` attributes and roles; pages without test ids use element ids.
- Page objects expose locators and actions; assertions stay in tests and use web-first `expect`.
- `BasePage.open()` waits until the application's front-end has initialised (`window.App.isInitialized`); before that, forms have no submit handlers.
- `LoginPage.openAndLoginAs()` opens the login page, logs in and waits until the login redirect has happened, so the next step never races it.
- Amounts are compared through `formatRol()` and read with `parseRol()`, which accept both the Polish format of the financial page (`19 750,00 ROL`) and the plain one of the marketplace (`130.99 ROL`).
- Scenarios, `ui` and `mocked` alike, are split into steps with `uiStep()`. Each step appears in the report with a full-page screenshot of every open page, labelled with the session name when there are several, and with the API calls named in `showApiCalls`, only where the request is what the step is about (creating an offer, buying). Mocks are set up before the first step, because they do not touch the page.
- Test data is created in `beforeEach` (`createUser`), so the report separates it from the scenario.
- `uiStep` is boxed (`box: true`), so a failure inside it is reported at the `uiStep` call; the exact line is in the error stack.
- Data is set up through the API when it is a precondition, and through the UI when it is the behaviour under test.
- Scenarios with more than one user open a named browser session per user (`openSession('seller')`, `openSession('buyer')`).

The `ui` project covers all three scenarios from the application's documentation (`/docs.html#e2e-scenarios`):

| Scenario (from the documentation)      | Test                                                                             | Data                                                                                               |
| -------------------------------------- | -------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| Register and Set Up Farm               | `farm-setup.spec.ts` › new user registers and sets up a farm                     | new user registered through the UI; field, 3 animal types and 2 staff members added through the UI |
| Sell a Field on the Marketplace        | `marketplace.spec.ts` › user sells a field to another user                       | seller (with a field) and buyer (with 1000 ROL) created through the API                            |
| Attempt to Buy with Insufficient Funds | `marketplace.spec.ts` › purchase is blocked when the user has insufficient funds | seeded `users.empty` account (balance 0)                                                           |

## API tests

API tests work on the seeded accounts and only read data or try operations the application rejects, so they leave no trace and need no cleanup. The account a test runs as is chosen with one line:

```ts
test.describe('account without data', () => {
  test.use({ apiAs: 'empty' });

  test('has no farm resources, offers or money', async ({ userApi }) => {
    const [fields, account] = await Promise.all([userApi.fields(), userApi.account()]);

    expect(fields.data).toStrictEqual([]);
    expect(account.data?.account).toMatchObject({ balance: 0, transactions: [] });
  });
});
```

A test that needs two users at once asks for them with `apiFor('withData')` and `apiFor('empty')`. The same test can run for several users by looping over roles:

```ts
for (const role of USER_ROLES) {
  test.describe(`logged in as ${role}`, () => {
    test.use({ apiAs: role });

    test('profile belongs to the logged-in user', async ({ userApi, credentialsFor }) => {
      const profile = await userApi.profile();

      expect(profile.data).toMatchObject({ email: credentialsFor(role).email, isActive: true });
    });
  });
}
```

Every login done by a fixture adds a `logged in as` annotation to the test (for example `api empty (emptyuser@rolnopol.demo.pl)` or `browser withData (demo@example.com)`), so the report shows which account each test used.

- **Request and response logs.** Every API call is a step named after the method and path (`GET /v1/fields`), with two attachments: `request` (URL, headers, body) and `response` (status, duration, body). Passwords, tokens and card data are replaced with `***`.

- Clients return `{ status, ok, data, error, durationMs }` instead of throwing, so tests assert error responses (401, 403, 400) the same way as successful ones.
- **Response time budget.** Every call made through `userApi`, `apiFor`, `anonymousApi` and `adminApi` is recorded. After the test its list is attached to the report (`api-timings`) and the test fails if any call took longer than `apiResponseBudgetMs` from the environment file (500 ms locally). Logins done by the fixtures are not counted, so the budget measures the endpoints under test.
- Data-driven tests (`PROTECTED_ENDPOINTS` in `src/data/api.data.ts`) check every protected endpoint without a token and with a forged one.

| File                    | What it covers                                                                                                                                                             |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `user-data.spec.ts`     | profile of the logged-in user for each role; fields, animals and staff belong only to that user; balance equals the sum of transactions; empty account; per-worker account |
| `marketplace.spec.ts`   | purchase without funds rejected with 400 and no change to balance or history; users do not see their own offers, others do                                                 |
| `authorization.spec.ts` | 7 protected endpoints × no token (401) and forged token (403); user token rejected by the admin API; admin sees every configured account                                   |

## Frontend tests on mocks

The `mocked` project runs the real front-end against the real server and replaces chosen API responses with `page.route()`. It covers pages whose endpoints the `ui` project does not use.

| Page                          | Mocked endpoints                                              | Why mocked                                                                                      |
| ----------------------------- | ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `/alerts.html`                | `GET /v1/alerts`, `GET /v1/alerts/celebration-events`         | real alerts are generated per date; mocks give fixed alerts of every severity and an empty list |
| `/financial-commodities.html` | `GET /v1/commodities/prices`, `GET /v1/commodities/portfolio` | the feature is disabled on the server; mocks give prices, holdings and errors                   |
| both                          | `GET /v1/feature-flags`                                       | the real response is fetched and only the flags a test needs are switched on                    |

```ts
test.use({ loggedInAs: 'withData' });

test('lists current prices and the user portfolio', async ({ apiMock, commoditiesPage }) => {
  await apiMock.setFeatureFlags({ financialCommoditiesEnabled: true });
  await apiMock.respondWith('v1/commodities/prices', { prices: COMMODITY_PRICES });
  await apiMock.respondWith('v1/commodities/portfolio', PORTFOLIO);

  await commoditiesPage.open();

  await expect(commoditiesPage.priceRows).toHaveCount(COMMODITY_PRICES.length);
});
```

- `respondWith(endpoint, data)` returns `{ success: true, data }`, the envelope of the real API; `failWith(endpoint, status, error)` returns an error; `respondWithRaw(endpoint, status, body)` returns any body, also one that is not valid JSON. Endpoints are matched by path, so query parameters do not matter.
- Invalid responses are data-driven (`src/mocks/data/invalid-responses.mock-data.ts`): server error with a message, `success: false` with status 200, error without a message, HTML instead of JSON, truncated JSON. Each must end with an error notification and no alerts.
- Mocked data uses fixed dates and values, so assertions compare exact text.
- A test for a known application bug is marked `test.fail()` with the reason. It describes the correct behaviour, passes as "expected to fail" today and starts failing, as a reminder to remove the mark, once the bug is fixed.

## Test data management

| Data                      | Source                                                         | Lifetime                                                  |
| ------------------------- | -------------------------------------------------------------- | --------------------------------------------------------- |
| Seeded accounts           | `src/config/envs/<env>.json`, synced with `npm run users:sync` | permanent; tests only read them or do rejected operations |
| Worker accounts           | `users.pool`, one per worker (`workerUser`)                    | permanent; never shared by two workers at the same time   |
| New users and their data  | factories in `src/data/factories` with a unique suffix         | created by `createUser` or the UI, deleted after the test |
| Inputs and expected texts | `src/data/*.data.ts`                                           | static                                                    |
| Mocked responses          | `src/mocks/data/`                                              | static, used only in the browser                          |

Unique suffixes keep parallel tests apart; deleting users keeps the application's data from growing with every run.

## Parallel execution

- `fullyParallel` is on: tests run in parallel across and within files.
- The number of workers equals the number of CPU cores (`os.availableParallelism()`, also in CI where `workers` is `auto`), capped at the size of `users.pool`, so no two workers share an account.
- Tests do not depend on each other or on order; each creates or chooses its own data.
- In CI the projects and shards run as a matrix of separate jobs, each with its own application instance (see the README).

## Reporting

### Why Allure next to the Playwright HTML report

The report has to show, inside each step, the screenshot taken at its end and the requests and responses of the API calls made in it, without the lines of code. Playwright's HTML report cannot be configured for this: it always collects screenshots in a separate **Screenshots** section and other attachments in **Attachments** at the bottom of the test, and a step only gets a paperclip link to them (checked with `testInfo.attach()` and `step.attach()` on Playwright 1.65). It has no options or plugins for its layout.

Allure shows attachments inside the step they were added in, so the screenshots, requests and responses are attached with `attachment()` from `allure-js-commons`; the Playwright HTML report still receives them as ordinary attachments. Both reports are built: the HTML report keeps Playwright's own view and its Trace Viewer, and in CI each is published as an artifact, `playwright-report` and `allure-report`.

| Where                          | Reporter                                                                                                               | Content                                                                                                                                   |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| local run                      | `list`, `html`, `allure-playwright`                                                                                    | console progress, HTML report, Allure results (`npm run report:allure` builds the Allure report)                                          |
| CI test job                    | `list`, `github`, `blob`                                                                                               | per-test lines in the log, annotations on failures, blob for merging                                                                      |
| CI merge job                   | `html`, `junit`, `json`, `allure-playwright` (`playwright.merge.config.ts`) + `allure generate` + `test-summary.mts`   | one HTML report, one Allure report and one JUnit file for all shards, Markdown summary on the run page                                    |
| API tests                      | steps `METHOD /path` with `request` / `response`, attachment `api-timings`                                             | every API call with its request, response, status and duration                                                                            |
| browser tests (`ui`, `mocked`) | each `uiStep`: screenshots and the API calls named in `showApiCalls`; `trace: 'on'`                                    | the state of every page after each step, chosen requests and responses; a trace with console, network and DOM snapshots of the whole test |
| Allure report                  | steps without code lines and without Playwright actions (`detail: false`), tree grouped by project → file → `describe` | attachments open inside their step; set up in `src/reporters.ts` and `allurerc.mjs`                                                       |
| all tests                      | annotation `logged in as`                                                                                              | role and account each test logged in as                                                                                                   |

## Code quality rules

- TypeScript in strict mode with `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes`.
- ESLint with `strictTypeChecked` and `stylisticTypeChecked` from typescript-eslint, `no-floating-promises`, explicit return types and no `console`.
- `eslint-plugin-playwright` on tests, page objects, fixtures and mocks:

| Scope                         | Rules                                                                                                                                                                                                                                 |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| tests, pages, fixtures, mocks | every Playwright call is awaited; no `waitForTimeout`, `waitForSelector`, `networkidle`, `force: true`, element handles, `$eval` or `page.pause()`                                                                                    |
| tests                         | no `test.only` / commented-out tests; every test inside a `describe` and tagged; web-first assertions and specific matchers (`toHaveCount`, `toBe`, `toContain`, `toStrictEqual`, comparison matchers); hooks at the top and in order |

Rules left out on purpose: `no-raw-locators` (the application has `data-testid` only on some pages), `max-expects` (end-to-end scenarios check many things in one flow), `no-nth-methods` (`.first()` is needed for stacked notifications) and `no-slowed-test` (the farm setup scenario is slow by nature).

- No comments in code; explanations live in these documents.
