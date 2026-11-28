import { API_BASE_URL } from '../config';
import { ApiError, normalizeApiError } from './errors';
import {
  clearTokens,
  getAccessToken,
  getRefreshToken,
  setAccessToken,
} from './tokenStorage';
import type {
  AuthUser,
  CreateUserPayload,
  DashboardSummary,
  LoadOperationPayload,
  LocationRecord,
  LoginPayload,
  LoginResponse,
  OperationResponse,
  RefreshResponse,
  SetPasswordPayload,
  ShuttleStatus,
  UnloadOperationPayload,
  UpdateUserPayload,
  UserRecord,
} from './types';

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  headers?: Record<string, string>;
  auth?: boolean;
  skipAuthRefresh?: boolean;
  signal?: AbortSignal;
}

type UnauthorizedHandler = (reason?: string) => void;

let unauthorizedHandler: UnauthorizedHandler | null = null;
let refreshPromise: Promise<string> | null = null;

export function setUnauthorizedHandler(handler: UnauthorizedHandler | null): void {
  unauthorizedHandler = handler;
}

function notifyUnauthorized(reason?: string): void {
  clearTokens();
  unauthorizedHandler?.(reason);
}

function buildUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${API_BASE_URL}${normalizedPath}`;
}

async function parseResponseBody(response: Response): Promise<unknown> {
  if (response.status === 204) {
    return undefined;
  }

  const text = await response.text();
  if (!text) {
    return undefined;
  }

  try {
    return JSON.parse(text) as unknown;
  } catch {
    return { detail: text };
  }
}

export async function refreshAccessToken(): Promise<string> {
  if (refreshPromise) {
    return refreshPromise;
  }

  const refreshToken = getRefreshToken();
  if (!refreshToken) {
    const message = 'Session expired. Please sign in again.';
    notifyUnauthorized(message);
    throw new ApiError(401, {
      detail: message,
      code: 'not_authenticated',
      field_errors: {},
    });
  }

  refreshPromise = (async () => {
    try {
      const data = await executeRequest<RefreshResponse>(
        '/api/auth/refresh/',
        {
          method: 'POST',
          body: { refresh: refreshToken },
          auth: false,
          skipAuthRefresh: true,
        },
        false,
      );
      if (!data || typeof data.access !== 'string' || !data.access) {
        throw new ApiError(401, {
          detail: 'Session expired. Please sign in again.',
          code: 'token_not_valid',
          field_errors: {},
        });
      }
      setAccessToken(data.access);
      return data.access;
    } catch (error) {
      const reason =
        error instanceof ApiError
          ? error.detail
          : 'Your session expired or is no longer active. Please sign in again.';
      notifyUnauthorized(reason);
      throw error;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

async function executeRequest<T>(
  path: string,
  options: RequestOptions = {},
  hasRetried = false,
): Promise<T> {
  const {
    method = 'GET',
    body,
    headers = {},
    auth = true,
    skipAuthRefresh = false,
    signal,
  } = options;

  const requestHeaders: Record<string, string> = {
    Accept: 'application/json',
    ...headers,
  };

  if (body !== undefined) {
    requestHeaders['Content-Type'] = 'application/json';
  }

  if (auth) {
    const token = getAccessToken();
    if (token) {
      requestHeaders.Authorization = `Bearer ${token}`;
    }
  }

  let response: Response;
  try {
    response = await fetch(buildUrl(path), {
      method,
      headers: requestHeaders,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal,
    });
  } catch (error) {
    if (
      signal?.aborted ||
      (error instanceof DOMException && error.name === 'AbortError')
    ) {
      throw error;
    }
    throw new ApiError(0, {
      detail: 'Unable to reach the server. Please check your connection.',
      code: 'network_error',
      field_errors: {},
    });
  }

  if (response.status === 401 && auth && !skipAuthRefresh) {
    if (!hasRetried && getRefreshToken()) {
      try {
        await refreshAccessToken();
        return executeRequest<T>(path, options, true);
      } catch (refreshError) {
        if (refreshError instanceof ApiError) {
          throw refreshError;
        }
        throw normalizeApiError(401, undefined, 'Session expired. Please log in again.');
      }
    }

    const errorBody = await parseResponseBody(response);
    const normalizedError = normalizeApiError(
      response.status,
      errorBody,
      response.statusText || 'Authentication required',
    );
    notifyUnauthorized(normalizedError.detail);
    throw normalizedError;
  }

  const parsed = await parseResponseBody(response);

  if (!response.ok) {
    throw normalizeApiError(
      response.status,
      parsed,
      response.statusText || 'Request failed',
    );
  }

  return parsed as T;
}

export const apiClient = {
  request: <T>(path: string, options?: RequestOptions) =>
    executeRequest<T>(path, options, false),
  get: <T>(path: string, options?: Omit<RequestOptions, 'method' | 'body'>) =>
    executeRequest<T>(path, { ...options, method: 'GET' }, false),
  post: <T>(
    path: string,
    body?: unknown,
    options?: Omit<RequestOptions, 'method' | 'body'>,
  ) => executeRequest<T>(path, { ...options, method: 'POST', body }, false),
  patch: <T>(
    path: string,
    body?: unknown,
    options?: Omit<RequestOptions, 'method' | 'body'>,
  ) => executeRequest<T>(path, { ...options, method: 'PATCH', body }, false),
};

export const healthApi = {
  wake: () =>
    apiClient
      .get<unknown>('/health/', { auth: false, skipAuthRefresh: true })
      .then(() => undefined)
      .catch(() => undefined),
};

export interface QueryRequestOptions {
  signal?: AbortSignal;
}

export const authApi = {
  login: (payload: LoginPayload) =>
    apiClient.post<LoginResponse>('/api/auth/login/', payload, {
      auth: false,
      skipAuthRefresh: true,
    }),
  refresh: (refresh: string) =>
    apiClient.post<RefreshResponse>(
      '/api/auth/refresh/',
      { refresh },
      { auth: false, skipAuthRefresh: true },
    ),
  me: (options?: QueryRequestOptions) =>
    apiClient.get<AuthUser>('/api/auth/me/', options),
};

export const dashboardApi = {
  getSummary: (options?: QueryRequestOptions) =>
    apiClient.get<DashboardSummary>('/api/dashboard/', options),
};

export const locationsApi = {
  list: (options?: QueryRequestOptions) =>
    apiClient.get<LocationRecord[]>('/api/locations/', options),
};

export const operationsApi = {
  load: (payload: LoadOperationPayload) =>
    apiClient.post<OperationResponse>('/api/operations/load/', payload),
  unload: (payload: UnloadOperationPayload) =>
    apiClient.post<OperationResponse>('/api/operations/unload/', payload),
};

export const shuttleApi = {
  getStatus: async (options?: QueryRequestOptions): Promise<ShuttleStatus | null> => {
    try {
      return await apiClient.get<ShuttleStatus | null>('/api/shuttle/', options);
    } catch (error) {
      if (
        error instanceof ApiError &&
        error.status === 404 &&
        error.code === 'not_found'
      ) {
        return null;
      }
      throw error;
    }
  },
};

export const usersApi = {
  list: (options?: QueryRequestOptions) =>
    apiClient.get<UserRecord[]>('/api/users/', options),
  create: (payload: CreateUserPayload) =>
    apiClient.post<UserRecord>('/api/users/', payload),
  update: (id: number, payload: UpdateUserPayload) =>
    apiClient.patch<UserRecord>(`/api/users/${id}/`, payload),
  setPassword: (id: number, payload: SetPasswordPayload) =>
    apiClient.post<void>(`/api/users/${id}/set-password/`, payload),
};
