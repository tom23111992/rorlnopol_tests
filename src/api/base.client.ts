import { attachJson } from '@reporting';
import { test, type APIRequestContext } from '@playwright/test';
import { masked, parseJson } from './utils';

export interface ApiEnvelope<T> {
  success: boolean;
  data: T;
  error?: string;
}

export interface ApiResult<T> {
  status: number;
  ok: boolean;
  data: T | undefined;
  error: string | undefined;
  durationMs: number;
}

export interface ApiTiming {
  method: HttpMethod;
  path: string;
  status: number;
  durationMs: number;
}

export type ApiTimingListener = (timing: ApiTiming) => void;

type HttpMethod = 'GET' | 'POST' | 'PUT' | 'DELETE';

interface SendOptions {
  data?: unknown;
  token?: string | undefined;
}

export abstract class BaseClient {
  constructor(
    protected readonly request: APIRequestContext,
    protected readonly apiUrl: string,
    private readonly onTiming?: ApiTimingListener,
  ) {}

  protected async send<T>(
    method: HttpMethod,
    path: string,
    { data, token }: SendOptions = {},
  ): Promise<ApiResult<T>> {
    return test.step(`${method} ${path}`, async () => {
      const url = `${this.apiUrl}${path}`;
      const headers = token === undefined ? {} : { Authorization: `Bearer ${token}` };
      const started = performance.now();
      const response = await this.request.fetch(url, {
        method,
        headers,
        ...(data !== undefined && { data }),
      });
      const durationMs = Math.round(performance.now() - started);
      const text = await response.text();
      const body = parseJson(text) as ApiEnvelope<T> | undefined;
      const status = response.status();
      this.onTiming?.({ method, path, status, durationMs });
      await attachJson('request', { method, url, headers: masked(headers), body: masked(data) });
      await attachJson('response', { status, durationMs, body: masked(body ?? text) });
      return {
        status,
        ok: response.ok() && body?.success === true,
        data: body?.data,
        error: body?.error,
        durationMs,
      };
    });
  }

  protected async post<T>(path: string, data: unknown, token?: string): Promise<T> {
    return this.dataOf(await this.send<T>('POST', path, { data, token }), `POST ${path}`);
  }

  protected async delete<T>(path: string, token: string): Promise<T> {
    return this.dataOf(await this.send<T>('DELETE', path, { token }), `DELETE ${path}`);
  }

  private dataOf<T>(result: ApiResult<T>, operation: string): T {
    if (!result.ok || result.data === undefined) {
      throw new Error(
        `${operation} failed with ${String(result.status)}: ${result.error ?? 'unknown error'}`,
      );
    }
    return result.data;
  }
}
