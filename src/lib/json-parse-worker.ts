/**
 * json-parse-worker.ts
 * Web Worker that fetches, optionally gzip-inflates, and JSON-parses a data
 * asset entirely off the renderer main thread. Large payloads (e.g. the
 * 15MB+ hadith collections) would otherwise block the main thread for long
 * stretches — a common trigger for WebView renderer-process death on Android.
 *
 * Bundled via Vite's `?worker` import; the worker is a classic worker so it
 * loads reliably inside the Capacitor local server (no module-worker/CORS
 * concerns).
 */

interface ParseRequest {
  id: number;
  url: string;
  gzipped: boolean;
}

interface ParseResponse {
  id: number;
  ok: boolean;
  data?: unknown;
  error?: string;
}

const workerScope = self as unknown as {
  onmessage: ((e: MessageEvent<ParseRequest>) => void) | null;
  postMessage: (msg: ParseResponse) => void;
};

workerScope.onmessage = async (event: MessageEvent<ParseRequest>) => {
  const { id, url, gzipped } = event.data;
  try {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Failed to fetch ${url}: ${response.status} ${response.statusText}`);
    }

    let text: string;
    if (gzipped) {
      const buffer = await response.arrayBuffer();
      const bytes = new Uint8Array(buffer);
      const isGzipMagic = bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b;

      if (!isGzipMagic) {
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
          text = new TextDecoder("utf-8").decode(bytes);
        } else {
          throw new Error("Unexpected payload format: neither gzip nor JSON");
        }
      } else if (typeof DecompressionStream === "function") {
        const ds = new DecompressionStream("gzip");
        const stream = new Blob([bytes]).stream().pipeThrough(ds);
        text = await new Response(stream).text();
      } else {
        throw new Error("DECOMPRESSION_UNSUPPORTED");
      }
    } else {
      text = await response.text();
    }

    const data = JSON.parse(text);
    workerScope.postMessage({ id, ok: true, data } satisfies ParseResponse);
  } catch (error) {
    workerScope.postMessage({
      id,
      ok: false,
      error: error instanceof Error ? error.message : String(error),
    } satisfies ParseResponse);
  }
};
