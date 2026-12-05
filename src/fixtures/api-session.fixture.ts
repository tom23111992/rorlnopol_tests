import { AdminClient, AuthClient, UserSessionClient, type ApiTiming } from '@api';
import { config, type UserRole } from '@config';
import { expect } from '@playwright/test';
import { annotateUser, usersTest } from './users.fixture';

interface ApiSessionFixtures {
  apiAs: UserRole;
  apiTimings: ApiTiming[];
  apiFor: (role: UserRole) => Promise<UserSessionClient>;
  userApi: UserSessionClient;
  anonymousApi: UserSessionClient;
  adminApi: AdminClient;
}

const formatTimings = (timings: ApiTiming[]): string =>
  timings
    .map(
      (timing) =>
        `${timing.method.padEnd(6)} ${timing.path.padEnd(32)} ${String(timing.status)}  ${String(timing.durationMs).padStart(5)} ms`,
    )
    .join('\n');

export const apiSessionTest = usersTest.extend<ApiSessionFixtures>({
  apiAs: ['worker', { option: true }],
  apiTimings: async ({}, use, testInfo) => {
    const timings: ApiTiming[] = [];
    await use(timings);
    if (timings.length === 0) {
      return;
    }
    await testInfo.attach('api-timings', {
      body: formatTimings(timings),
      contentType: 'text/plain',
    });
    const slow = timings.filter((timing) => timing.durationMs > config.apiResponseBudgetMs);
    expect(
      slow,
      `API calls slower than ${String(config.apiResponseBudgetMs)} ms:\n${formatTimings(slow)}`,
    ).toEqual([]);
  },
  apiFor: async ({ request, apiTimings, credentialsFor }, use) => {
    const auth = new AuthClient(request, config.apiUrl);
    await use(async (role) =>
      apiSessionTest.step(
        `log in to the API as "${role}"`,
        async () => {
          const credentials = credentialsFor(role);
          annotateUser(`api ${role}`, credentials.email);
          const token = await auth.login(credentials);
          return new UserSessionClient(request, config.apiUrl, (timing) =>
            apiTimings.push(timing),
          ).authorize(token);
        },
        { box: true },
      ),
    );
  },
  userApi: async ({ apiFor, apiAs }, use) => {
    await use(await apiFor(apiAs));
  },
  anonymousApi: async ({ request, apiTimings }, use) => {
    await use(new UserSessionClient(request, config.apiUrl, (timing) => apiTimings.push(timing)));
  },
  adminApi: async ({ request, apiTimings }, use) => {
    annotateUser('api admin', config.admin.username);
    const token = await new AdminClient(request, config.apiUrl).login(config.admin);
    await use(
      new AdminClient(request, config.apiUrl, (timing) => apiTimings.push(timing)).authorize(token),
    );
  },
});
