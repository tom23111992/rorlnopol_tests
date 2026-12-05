import { AuthClient } from '@api';
import { config, type UserRole } from '@config';
import { attachImage, attachJson } from '@reporting';
import type { BrowserContext } from '@playwright/test';
import { PageApiRecorder, type PageApiCall } from './page-api-recorder';
import { pageObjects, type PageObjects } from './pages.fixture';
import { annotateUser, usersTest } from './users.fixture';

export interface UiStepOptions {
  showApiCalls?: readonly string[];
}

interface BrowserFixtures {
  loggedInAs: UserRole | undefined;
  pageApiRecorder: PageApiRecorder;
  sessionContexts: Map<string, BrowserContext>;
  openSession: (name: string) => Promise<PageObjects>;
  uiStep: <T>(title: string, body: () => Promise<T>, options?: UiStepOptions) => Promise<T>;
}

export const browserTest = usersTest.extend<BrowserFixtures>({
  loggedInAs: [undefined, { option: true }],
  pageApiRecorder: async ({}, use) => {
    await use(new PageApiRecorder());
  },
  context: async ({ context, pageApiRecorder, credentialsFor, loggedInAs }, use) => {
    pageApiRecorder.watch(context);
    if (loggedInAs !== undefined) {
      const credentials = credentialsFor(loggedInAs);
      annotateUser(`browser ${loggedInAs}`, credentials.email);
      const { user } = await new AuthClient(context.request, config.apiUrl).startSession(
        credentials,
      );
      await context.addCookies(
        Object.entries({
          rolnopolIsLogged: 'true',
          rolnopolUserId: String(user.id),
          rolnopolUserLabel: encodeURIComponent(user.displayedName ?? user.email),
        }).map(([name, value]) => ({ name, value, url: config.baseUrl })),
      );
    }
    await use(context);
  },
  sessionContexts: async ({}, use) => {
    const contexts = new Map<string, BrowserContext>();
    await use(contexts);
    await Promise.all([...contexts.values()].map((context) => context.close()));
  },
  openSession: async ({ browser, pageApiRecorder, sessionContexts }, use) => {
    await use(async (name) => {
      const context = await browser.newContext();
      pageApiRecorder.watch(context);
      sessionContexts.set(name, context);
      return pageObjects(await context.newPage());
    });
  },
  uiStep: async ({ context, pageApiRecorder, sessionContexts }, use) => {
    await use((title, body, { showApiCalls = [] } = {}) =>
      browserTest.step(
        title,
        async () => {
          pageApiRecorder.start(showApiCalls);
          try {
            return await body();
          } finally {
            await attachApiCalls(await pageApiRecorder.stop());
            await attachScreenshots(title, [['main', context], ...sessionContexts]);
          }
        },
        { box: true },
      ),
    );
  },
});

const attachApiCalls = async (calls: PageApiCall[]): Promise<void> => {
  for (const call of calls) {
    await browserTest.step(call.title, async () => {
      await attachJson('request', call.request);
      await attachJson('response', call.response);
    });
  }
};

const attachScreenshots = async (
  title: string,
  sessions: [string, BrowserContext][],
): Promise<void> => {
  const pages = sessions.flatMap(([name, context]) =>
    context
      .pages()
      .filter((page) => page.url() !== 'about:blank')
      .map((page) => ({ name, page })),
  );
  for (const { name, page } of pages) {
    const screenshot = await page.screenshot({ fullPage: true }).catch(() => undefined);
    if (screenshot !== undefined) {
      await attachImage(pages.length > 1 ? `${title} [${name}]` : title, screenshot);
    }
  }
};
