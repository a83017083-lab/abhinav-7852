import { adminApiFetch } from '../api';

// Thin compatibility helper matching our new module signatures -> real adminApiFetch options
export function moduleApiFetch<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    body?: string | Record<string, unknown>;
    headers?: Record<string, string>;
  } = {},
  sessionToken?: string | null
): Promise<T> {
  const parsedBody =
    typeof options.body === 'string'
      ? (() => {
          try {
            return JSON.parse(options.body);
          } catch {
            return options.body;
          }
        })()
      : options.body;
  return adminApiFetch<T>(path, {
    method: options.method ?? 'GET',
    token: sessionToken || undefined,
    body: parsedBody,
    headers: options.headers,
  });
}
