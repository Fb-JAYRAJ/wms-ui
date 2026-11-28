import type { ApiErrorShape } from './types';

function normalizeFieldErrors(raw: unknown): Record<string, string[]> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {};
  }

  const normalized: Record<string, string[]> = {};
  for (const [field, messages] of Object.entries(raw)) {
    if (Array.isArray(messages)) {
      normalized[field] = messages.map((msg) => String(msg));
    } else if (messages !== undefined && messages !== null) {
      normalized[field] = [String(messages)];
    }
  }
  return normalized;
}

export class ApiError extends Error implements ApiErrorShape {
  readonly status: number;
  readonly detail: string;
  readonly code: string;
  readonly field_errors: Record<string, string[]>;

  constructor(status: number, payload: ApiErrorShape) {
    super(payload.detail);
    this.name = 'ApiError';
    this.status = status;
    this.detail = payload.detail;
    this.code = payload.code;
    this.field_errors = payload.field_errors;
  }
}

export function normalizeApiError(
  status: number,
  body: unknown,
  fallbackDetail = 'Request failed',
): ApiError {
  if (body && typeof body === 'object' && !Array.isArray(body)) {
    const record = body as Record<string, unknown>;
    const detail =
      typeof record.detail === 'string' && record.detail.trim()
        ? record.detail
        : fallbackDetail;
    const code =
      typeof record.code === 'string' && record.code.trim()
        ? record.code
        : status > 0
          ? `http_${status}`
          : 'network_error';
    const field_errors = normalizeFieldErrors(record.field_errors);
    return new ApiError(status, { detail, code, field_errors });
  }

  return new ApiError(status, {
    detail: fallbackDetail,
    code: status > 0 ? `http_${status}` : 'network_error',
    field_errors: {},
  });
}
