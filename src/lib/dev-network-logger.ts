const LOGGER_INSTALLED_FLAG = '__DEV_NETWORK_LOGGER_INSTALLED__';
const MAX_BODY_PREVIEW_LENGTH = 800;

function isMetroInternalUrl(url: string): boolean {
  return (
    url.includes('/symbolicate') ||
    url.includes('/logs') ||
    url.includes('.bundle?') ||
    url.includes('hot-update')
  );
}

function resolveUrl(input: RequestInfo | URL): string {
  if (typeof input === 'string') return input;
  if (input instanceof URL) return input.toString();
  return input.url;
}

function formatBodyPreview(raw: string): unknown {
  if (!raw) return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    return JSON.parse(trimmed);
  } catch {
    return trimmed.length > MAX_BODY_PREVIEW_LENGTH
      ? `${trimmed.slice(0, MAX_BODY_PREVIEW_LENGTH)}...`
      : trimmed;
  }
}

/**
 * Wraps `global.fetch` in `__DEV__` mode so API requests, responses, and network
 * errors are printed to the React Native DevTools Console tab.
 */
export function installDevNetworkLogger(): void {
  if (!__DEV__) return;

  const globalObj = globalThis as Record<string, unknown>;
  if (globalObj[LOGGER_INSTALLED_FLAG]) return;
  globalObj[LOGGER_INSTALLED_FLAG] = true;

  const originalFetch = globalThis.fetch;

  globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = resolveUrl(input);
    if (isMetroInternalUrl(url)) {
      return originalFetch(input, init);
    }

    const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase();
    const startTime = Date.now();

    if (typeof init?.body === 'string' && init.body.length > 0) {
      console.log(`[API ->] ${method} ${url}`, formatBodyPreview(init.body));
    } else {
      console.log(`[API ->] ${method} ${url}`);
    }

    try {
      const response = await originalFetch(input, init);
      const durationMs = Date.now() - startTime;

      let preview: unknown = '';
      try {
        const text = await response.clone().text();
        preview = formatBodyPreview(text);
      } catch {
        preview = '<unreadable body>';
      }

      const logFn = response.ok ? console.log : console.warn;
      logFn(`[API <-] ${response.status} ${method} ${url} (${durationMs}ms)`, preview);
      return response;
    } catch (error) {
      const durationMs = Date.now() - startTime;
      console.error(`[API ERR] ${method} ${url} (${durationMs}ms)`, error);
      throw error;
    }
  };
}
