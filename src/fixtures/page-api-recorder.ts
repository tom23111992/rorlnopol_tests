import { masked, parseJson } from '@api';
import { config } from '@config';
import type { BrowserContext, Request } from '@playwright/test';

export interface PageApiCall {
  title: string;
  request: unknown;
  response: unknown;
}

const isApiCall = (request: Request): boolean =>
  request.url().startsWith(`${config.apiUrl}/`) &&
  ['fetch', 'xhr'].includes(request.resourceType());

const bodyOf = (text: string | null | undefined): unknown =>
  text === null || text === undefined || text === '' ? undefined : masked(parseJson(text) ?? text);

const titleOf = (request: Request): string =>
  `${request.method()} ${request.url().slice(config.apiUrl.length)}`;

const describe = async (request: Request): Promise<PageApiCall> => {
  const response = await request.response().catch(() => null);
  const responseText = await response?.text().catch(() => undefined);
  const { responseEnd } = request.timing();
  return {
    title: titleOf(request),
    request: {
      method: request.method(),
      url: request.url(),
      headers: masked(request.headers()),
      body: bodyOf(request.postData()),
    },
    response: {
      status: response?.status(),
      durationMs: responseEnd < 0 ? undefined : Math.round(responseEnd),
      failure: request.failure()?.errorText,
      body: bodyOf(responseText),
    },
  };
};

export class PageApiRecorder {
  private filter: readonly string[] = [];
  private calls: Promise<PageApiCall>[] = [];

  watch(context: BrowserContext): void {
    const record = (request: Request): void => {
      if (isApiCall(request) && this.filter.some((prefix) => titleOf(request).startsWith(prefix))) {
        this.calls.push(describe(request));
      }
    };
    context.on('requestfinished', record);
    context.on('requestfailed', record);
  }

  start(filter: readonly string[]): void {
    this.filter = filter;
    this.calls = [];
  }

  async stop(): Promise<PageApiCall[]> {
    this.filter = [];
    return Promise.all(this.calls);
  }
}
