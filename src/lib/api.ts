import { supabase, DEV_AUTH } from "./supabaseClient";

const RAW_API_URL = import.meta.env.VITE_API_URL as string;

// normalize once (no trailing slash)
const API_URL = (RAW_API_URL || "").replace(/\/+$/, "");

type Json = Record<string, any>;

async function getAccessToken(): Promise<string | null> {
  if (DEV_AUTH) return "dev";
  const {
    data: { session },
  } = await supabase.auth.getSession();
  return session?.access_token ?? null;
}

/**
 * A request the server refused. `message` reads as before ("400 Bad Request: ..."); `status` and
 * the JSON `payload` are kept so a page can show details such as a list of problems.
 */
export class ApiError extends Error {
  status: number;
  payload: unknown;

  constructor(status: number, message: string, payload: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.payload = payload;
  }

  /** The server's own message (the `error` field), without the status prefix. */
  get detail(): string {
    const p = this.payload as { error?: unknown } | null;
    return typeof p?.error === "string" ? p.error : this.message;
  }
}

/**
 * What to show for an error whose body is not JSON. A crashed server or a gateway answers with a whole
 * HTML page, which must never reach the screen; a short plain-text message is kept. The raw body stays on
 * `ApiError.payload` for anyone who needs it.
 */
function plainDetail(status: number, body: string): string {
  const text = body.trim();
  if (text && text.length <= 300 && !/[<>]/.test(text)) return text;
  if (status === 502 || status === 503 || status === 504) {
    return "The server is busy or restarting. Please try again in a minute.";
  }
  if (status >= 500) return "The server ran into a problem. Please try again in a minute, and tell us if it keeps happening.";
  return "The request could not be completed.";
}

async function parseResponse<T>(res: Response): Promise<T> {
  const contentType = res.headers.get("content-type") || "";
  const isJson = contentType.includes("application/json");
  const payload: any = isJson
    ? await res.json().catch(() => null)
    : await res.text().catch(() => "");

  if (!res.ok) {
    const detail =
      typeof payload === "string"
        ? plainDetail(res.status, payload)
        : payload?.error || payload?.detail || JSON.stringify(payload);
    throw new ApiError(res.status, `${res.status} ${res.statusText}: ${detail}`, payload);
  }

  return payload as T;
}

/**
 * Public JSON fetch (no auth). With `timeoutMs`, a request that has not answered by then is
 * aborted and the promise rejects, so a stalled server cannot leave the page waiting forever.
 */
export async function publicFetch<T = any>(
  path: string,
  { timeoutMs, ...options }: RequestInit & { json?: Json; timeoutMs?: number } = {}
): Promise<T> {
  const headers: Record<string, string> = {
    ...(options.headers as Record<string, string> | undefined),
  };

  let body: BodyInit | undefined = options.body as any;

  if (options.json !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(options.json);
  }

  const controller = timeoutMs ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const res = await fetch(`${API_URL}${path}`, {
      ...options,
      headers,
      body,
      signal: controller?.signal ?? options.signal,
    });
    return await parseResponse<T>(res);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Authenticated JSON fetch (requires Supabase session).
 */
export async function apiFetch<T = any>(
  path: string,
  options: RequestInit & { json?: Json } = {}
): Promise<T> {
  const token = await getAccessToken();
  if (!token) throw new Error("Not authenticated");

  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    ...(options.headers as Record<string, string> | undefined),
  };

  let body: BodyInit | undefined = options.body as any;

  if (options.json !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(options.json);
  }

  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    headers,
    body,
  });

  return parseResponse<T>(res);
}

/**
 * Authenticated upload (FormData).
 * IMPORTANT: do not set Content-Type manually; browser sets it with boundary.
 */
export async function apiUpload<T = any>(
  path: string,
  formData: FormData,
  options: RequestInit = {}
): Promise<T> {
  const token = await getAccessToken();
  if (!token) throw new Error("Not authenticated");

  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    ...(options.headers as Record<string, string> | undefined),
  };

  // Ensure we DON'T carry over a JSON content-type accidentally.
  delete headers["Content-Type"];

  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    method: options.method || "POST",
    headers,
    body: formData,
  });

  return parseResponse<T>(res);
}

/**
 * Public upload (FormData) — only if you need it.
 */
export async function publicUpload<T = any>(
  path: string,
  formData: FormData,
  options: RequestInit = {}
): Promise<T> {
  const headers: Record<string, string> = {
    ...(options.headers as Record<string, string> | undefined),
  };
  delete headers["Content-Type"];

  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    method: options.method || "POST",
    headers,
    body: formData,
  });

  return parseResponse<T>(res);
}

export { API_URL };