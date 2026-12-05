/**
 * 詳細設計書 2章のエラー形式を表す API エラークラス
 */
export class ApiError extends Error {
  /**
   * @param {{ code: string, message: string, details?: Array<{ field: string, message: string }> }} errorBody
   * @param {number} status
   */
  constructor(errorBody, status) {
    super(errorBody?.message || 'エラーが発生しました。時間をおいて再度お試しください');
    this.name = 'ApiError';
    this.status = status;
    this.code = errorBody?.code || 'INTERNAL_ERROR';
    this.details = errorBody?.details;
    this.error = errorBody;
  }
}

/**
 * fetch をラップし、エラー時は詳細設計書 2章の error を投げる共通関数
 *
 * @param {string} path `/api/...` の相対パス
 * @param {RequestInit & { body?: unknown }} [options]
 * @returns {Promise<any>}
 */
export async function apiFetch(path, options = {}) {
  const { body, headers, ...rest } = options;

  const isJsonBody =
    body !== undefined &&
    body !== null &&
    typeof body === 'object' &&
    !(body instanceof FormData);

  const requestHeaders = {
    ...(isJsonBody ? { 'Content-Type': 'application/json' } : {}),
    ...headers,
  };

  let response;
  try {
    response = await fetch(path, {
      credentials: 'same-origin',
      ...rest,
      headers: requestHeaders,
      body: isJsonBody ? JSON.stringify(body) : body,
    });
  } catch {
    throw new ApiError(
      {
        code: 'NETWORK_ERROR',
        message: 'エラーが発生しました。時間をおいて再度お試しください',
      },
      0
    );
  }

  const contentType = response.headers.get('content-type') || '';
  const isJsonResponse = contentType.includes('application/json');

  if (!response.ok) {
    if (isJsonResponse) {
      const data = await response.json().catch(() => null);
      if (data?.error) {
        throw new ApiError(data.error, response.status);
      }
    }

    throw new ApiError(
      {
        code: 'INTERNAL_ERROR',
        message: 'エラーが発生しました。時間をおいて再度お試しください',
      },
      response.status
    );
  }

  if (response.status === 204 || !isJsonResponse) {
    return null;
  }

  return response.json();
}

export const api = {
  get: (path, options) => apiFetch(path, { ...options, method: 'GET' }),
  post: (path, body, options) => apiFetch(path, { ...options, method: 'POST', body }),
  put: (path, body, options) => apiFetch(path, { ...options, method: 'PUT', body }),
  del: (path, options) => apiFetch(path, { ...options, method: 'DELETE' }),
};

export default apiFetch;
