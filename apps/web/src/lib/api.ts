export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export interface Api {
  get<T>(path: string): Promise<T>;
  post<T>(path: string, body?: unknown): Promise<T>;
  put<T>(path: string, body: unknown): Promise<T>;
}

/** Turns a failed response into a message that can be shown as it is. */
export async function readError(response: Response): Promise<ApiError> {
  const body = (await response.json().catch(() => null)) as { message?: string | string[] } | null;
  const message = Array.isArray(body?.message) ? body.message.join('. ') : body?.message;
  if (response.status >= 500 || !message) {
    return new ApiError(response.status, 'The library system is not answering. Try again in a moment.');
  }
  return new ApiError(response.status, message);
}

export function createApi(token?: string, onSignedOut?: () => void): Api {
  async function send<T>(method: string, path: string, body?: unknown): Promise<T> {
    let response: Response;
    try {
      response = await fetch(`/api${path}`, {
        method,
        headers: {
          ...(token ? { authorization: `Bearer ${token}` } : {}),
          ...(body === undefined ? {} : { 'content-type': 'application/json' }),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch {
      throw new ApiError(0, 'No connection. Check your network and try again.');
    }
    if (!response.ok) {
      const error = await readError(response);
      if (response.status === 401 && token) onSignedOut?.();
      throw error;
    }
    return (response.status === 204 ? undefined : await response.json()) as T;
  }

  return {
    get: (path) => send('GET', path),
    post: (path, body) => send('POST', path, body),
    put: (path, body) => send('PUT', path, body),
  };
}
