import type { AxiosAdapter, AxiosResponse } from "axios";
import {
  isForceMockErrorEnabled,
  isMockDbEnabled,
  mockDelay,
} from "@/services/mock/mockConfig";
import { resolveMockHttpResponse } from "./mockRouteHandlers";

function normalizeRequestUrl(url: string, baseURL?: string): string {
  const raw = url.startsWith("http")
    ? url
    : `${(baseURL || "").replace(/\/$/, "")}/${url.replace(/^\//, "")}`;
  try {
    const parsed = new URL(raw, "http://localhost");
    return `${parsed.pathname}${parsed.search}`;
  } catch {
    return url.split("?")[0] || url;
  }
}

function pathOnly(url: string): string {
  return url.split("?")[0] || url;
}

/**
 * Short-circuits HTTP with fixtures when mock mode is explicitly enabled.
 *
 * Does NOT catch timeouts or backend errors — when mock is off, requests go
 * straight to the real API and failures surface normally.
 */
export function createMockAxiosAdapter(): AxiosAdapter {
  return async (config) => {
    if (isForceMockErrorEnabled()) {
      throw new Error("Mock database API failed");
    }

    const method = (config.method || "get").toUpperCase();
    const fullUrl = normalizeRequestUrl(config.url || "", config.baseURL);
    const pathname = pathOnly(fullUrl).replace(/^\/api/, "") || "/";
    const searchParams = new URL(fullUrl, "http://localhost").searchParams;

    const mock = await resolveMockHttpResponse({
      method,
      pathname,
      searchParams,
      data: config.data,
      headers: config.headers as Record<string, unknown> | undefined,
    });

    const delayed = await mockDelay(mock.data, mock.delayMs ?? 250);

    let responseData: unknown = delayed;
    if (config.responseType === "blob") {
      responseData =
        delayed instanceof Blob
          ? delayed
          : new Blob([
              typeof delayed === "string" ? delayed : JSON.stringify(delayed ?? null),
            ]);
    } else if (config.responseType === "arraybuffer" && !(delayed instanceof ArrayBuffer)) {
      const text = typeof delayed === "string" ? delayed : JSON.stringify(delayed ?? null);
      responseData = new TextEncoder().encode(text).buffer;
    }

    const response = {
      data: responseData,
      status: mock.status ?? 200,
      statusText: "OK",
      headers: { "content-type": "application/json", ...(mock.headers ?? {}) },
      config,
      request: {},
    } as AxiosResponse;
    return response;
  };
}

export function attachMockAxiosInterceptor(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  api: { interceptors: { request: { use: (fn: (config: any) => any) => void } } },
) {
  api.interceptors.request.use((config) => {
    // Opt-in only: never replace the network adapter unless mock is enabled.
    // Real timeouts / 5xx are never rewritten to fixtures.
    if (!isMockDbEnabled()) {
      return config;
    }
    config.adapter = createMockAxiosAdapter();
    return config;
  });
}

/**
 * Drop-in fetch for stream/upload callers. Same opt-in gate as axios.
 * When mock is off, this is a plain `fetch` — no fallback on failure.
 */
export async function apiFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  if (!isMockDbEnabled()) {
    return fetch(input, init);
  }

  if (isForceMockErrorEnabled()) {
    return new Response(JSON.stringify({ detail: "Mock database API failed" }), {
      status: 500,
      headers: { "content-type": "application/json" },
    });
  }

  const url =
    typeof input === "string"
      ? input
      : input instanceof URL
        ? input.toString()
        : input.url;
  const method = (init?.method || "GET").toUpperCase();
  let pathname = url;
  try {
    const parsed = new URL(url, typeof window !== "undefined" ? window.location.origin : "http://localhost");
    pathname = parsed.pathname.replace(/^\/api/, "") + parsed.search;
  } catch {
    pathname = url.replace(/^\/api/, "");
  }

  const path = pathOnly(pathname);
  const searchParams = new URL(pathname, "http://localhost").searchParams;

  let data: unknown = undefined;
  if (init?.body) {
    if (typeof init.body === "string") {
      try {
        data = JSON.parse(init.body);
      } catch {
        data = init.body;
      }
    } else if (typeof FormData !== "undefined" && init.body instanceof FormData) {
      data = init.body;
    } else {
      data = init.body;
    }
  }

  const mock = await resolveMockHttpResponse({
    method,
    pathname: path,
    searchParams,
    data,
  });

  await mockDelay(null, mock.delayMs ?? 250);

  if (mock.streamBody) {
    return new Response(mock.streamBody, {
      status: mock.status ?? 200,
      headers: {
        "content-type": mock.headers?.["content-type"] ?? "text/event-stream",
        ...(mock.headers ?? {}),
      },
    });
  }

  return new Response(JSON.stringify(mock.data ?? null), {
    status: mock.status ?? 200,
    headers: { "content-type": "application/json", ...(mock.headers ?? {}) },
  });
}
