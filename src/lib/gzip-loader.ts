/**
 * gzip-loader.ts
 * Loads gzip-compressed JSON assets from the local bundle (see clean-dist-data.js).
 *
 * At build time hadith data is shipped as *.json.gz (~65-70% smaller in the APK);
 * at runtime we decompress it with DecompressionStream (Chromium 103+, i.e. all
 * modern Android WebViews). Older WebViews fall back to the caller's plain-fetch
 * path via isGzipSupported().
 *
 * Heavy loads (the hadith collections are 15MB+ of JSON) are parsed inside a
 * Web Worker so the renderer main thread is never blocked for long stretches —
 * long synchronous work in the renderer is a common cause of WebView
 * renderer-process death on Android. If the worker can't be created or fails,
 * we transparently fall back to the original inline path.
 */

import JsonParseWorker from "./json-parse-worker?worker";

/** True when the runtime WebView/browser supports DecompressionStream. */
export const isGzipSupported = (): boolean =>
  typeof DecompressionStream === "function";

export class DecompressionUnsupportedError extends Error {
  readonly code = "DECOMPRESSION_UNSUPPORTED";
  constructor() {
    super("DecompressionStream is not supported in this browser");
    this.name = "DecompressionUnsupportedError";
  }
}

export function getUnsupportedDecompressionNotice(): string {
  try {
    const lang =
      localStorage.getItem("app-language") ||
      localStorage.getItem("language") ||
      localStorage.getItem("i18nextLng") ||
      "en";
    if (lang.toLowerCase().startsWith("ur")) {
      return "آف لائن احادیث کے مجموعے پڑھنے کے لیے براہِ کرم اپنا براؤزر اپ ڈیٹ کریں۔";
    }
  } catch {
    // Fallback to English
  }
  return "Please update your browser to read offline Hadith collections.";
}

/**
 * Inspects magic bytes of an ArrayBuffer:
 * - Gzip (0x1f 0x8b): decompresses via DecompressionStream('gzip'), or throws DecompressionUnsupportedError.
 * - Plain JSON (first non-whitespace byte '{' or '['): decodes UTF-8 directly (prevents CDN double-decompression crashes).
 */
export async function decodeGzipOrJsonBuffer<T>(buffer: ArrayBuffer): Promise<T> {
  const bytes = new Uint8Array(buffer);
  const isGzipMagic = bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b;

  if (!isGzipMagic) {
    // Find first non-whitespace byte (space, tab, CR, LF, or UTF-8 BOM)
    let i = 0;
    if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
      i = 3;
    }
    while (
      i < bytes.length &&
      (bytes[i] === 0x20 || bytes[i] === 0x09 || bytes[i] === 0x0a || bytes[i] === 0x0d)
    ) {
      i++;
    }
    const firstByte = bytes[i];
    if (firstByte === 0x7b /* { */ || firstByte === 0x5b /* [ */) {
      const text = new TextDecoder("utf-8").decode(bytes);
      return JSON.parse(text) as T;
    }
    throw new Error("Unexpected payload format: neither gzip nor JSON");
  }

  if (typeof DecompressionStream !== "function") {
    throw new DecompressionUnsupportedError();
  }

  const ds = new DecompressionStream("gzip");
  const stream = new Blob([bytes]).stream().pipeThrough(ds);
  const text = await new Response(stream).text();
  return JSON.parse(text) as T;
}

interface PendingRequest {
  resolve: (value: unknown) => void;
  reject: (reason: Error) => void;
}

let workerInstance: Worker | null = null;
let workerRequestSeq = 0;
let workerBroken = false;
const pendingRequests = new Map<number, PendingRequest>();

/** Get the shared parse worker, or null if workers are unavailable. */
function getParseWorker(): Worker | null {
  if (workerBroken) return null;
  if (workerInstance) return workerInstance;

  let instance: Worker;
  try {
    instance = new JsonParseWorker();
  } catch {
    workerBroken = true;
    return null;
  }

  instance.onmessage = (event: MessageEvent) => {
    const msg = event.data as {
      id?: number;
      ok?: boolean;
      data?: unknown;
      error?: string;
    };
    if (typeof msg?.id !== "number") return;
    const pending = pendingRequests.get(msg.id);
    if (!pending) return;
    pendingRequests.delete(msg.id);
    if (msg.ok) {
      pending.resolve(msg.data);
    } else {
      pending.reject(new Error(msg.error || "Worker failed to parse data"));
    }
  };

  instance.onerror = () => {
    // Worker crashed or failed to load — reject everything pending and stop
    // trying so callers fall back to the inline parse path.
    workerBroken = true;
    for (const pending of pendingRequests.values()) {
      pending.reject(new Error("Worker unavailable"));
    }
    pendingRequests.clear();
    if (workerInstance) {
      try {
        workerInstance.terminate();
      } catch {
        // ignore
      }
    }
    workerInstance = null;
  };

  workerInstance = instance;
  return instance;
}

/**
 * Fetch a gzipped JSON file and parse it.
 * Throws when the request fails or the payload is not valid JSON.
 */
export async function loadGzippedJson<T>(url: string): Promise<T> {
  const worker = getParseWorker();
  if (worker) {
    try {
      return await new Promise<T>((resolve, reject) => {
        const id = ++workerRequestSeq;
        const timer = setTimeout(() => {
          if (pendingRequests.has(id)) {
            pendingRequests.delete(id);
            reject(new Error("Worker timed out"));
          }
        }, 3000);
        pendingRequests.set(id, {
          resolve: (v) => {
            clearTimeout(timer);
            (resolve as (v: unknown) => void)(v);
          },
          reject: (err) => {
            clearTimeout(timer);
            reject(err);
          }
        });
        worker.postMessage({ id, url, gzipped: true });
      });
    } catch (err) {
      if (err instanceof DecompressionUnsupportedError || (err instanceof Error && err.message === "DECOMPRESSION_UNSUPPORTED")) {
        throw new DecompressionUnsupportedError();
      }
      // Worker path failed (crash, timeout, unsupported) — fall through silently to the
      // inline implementation so loading still works everywhere.
    }
  }

  return loadGzippedJsonInline<T>(url);
}

/** Inline (main-thread) implementation, used as a fallback. */
async function loadGzippedJsonInline<T>(url: string): Promise<T> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to fetch ${url}: ${response.status} ${response.statusText}`);
  }
  const buffer = await response.arrayBuffer();
  return decodeGzipOrJsonBuffer<T>(buffer);
}
