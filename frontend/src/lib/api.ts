const rawApiUrl = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';
export const API_URL = rawApiUrl === 'same-origin' ? '' : rawApiUrl.replace(/\/$/, '');

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public code: string,
    public details?: { path: string; message: string }[],
  ) {
    super(message);
  }
}

interface RequestOptions {
  token?: string | null;
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: unknown;
}

export async function apiFetch<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    method: options.method ?? 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
    },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
    cache: 'no-store',
  });

  let payload: unknown = null;
  try {
    payload = await res.json();
  } catch {
    // Empty or non-JSON response.
  }

  if (!res.ok) {
    const err = (payload as { error?: { code?: string; message?: string; details?: { path: string; message: string }[] } })?.error;
    throw new ApiError(err?.message ?? 'Request failed', res.status, err?.code ?? 'request_failed', err?.details);
  }
  return payload as T;
}

/** Download a file from the API (exports) with the auth header, then save it. */
export async function downloadFile(path: string, token: string | null, fallbackName: string): Promise<void> {
  const res = await fetch(`${API_URL}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    cache: 'no-store',
  });
  if (!res.ok) {
    let message = 'Could not download this file';
    try {
      const body = (await res.json()) as { error?: { message?: string } };
      message = body.error?.message ?? message;
    } catch {
      // Not JSON.
    }
    throw new ApiError(message, res.status, 'download_failed');
  }
  const disposition = res.headers.get('Content-Disposition') ?? '';
  const match = /filename="?([^";]+)"?/.exec(disposition);
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = match?.[1] ?? fallbackName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
