export type FileSaveMethod = 'native' | 'fallback' | 'none';
export type FileSaveStatus = 'saved' | 'cancelled' | 'failed';

export type SaveFileResult = {
  ok: boolean;
  status: FileSaveStatus;
  method: FileSaveMethod;
};

export type NativeSaveAsFn = (options: {
  suggestedName?: string;
  mimeType?: string;
  data: string | ArrayBuffer | ArrayBufferView;
}) => Promise<{ status: 'saved' | 'cancelled' }>;

export type SaveFileOptions = {
  suggestedName: string;
  mimeType: string;
  data: string | ArrayBuffer | ArrayBufferView;
  saveAsFn?: NativeSaveAsFn | null;
};

const FALLBACK_ERROR_CODES = new Set(['not_permitted', 'unknown_method', 'unavailable']);
const CONTROL_CHAR_RE = /[\x00-\x1f\x7f]/g;
const WINDOWS_RESERVED_CHARS_RE = /[<>:"|?*]/g;
const WINDOWS_RESERVED_DEVICE_RE = /^(?:CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])$/i;
const MAX_EXPORT_FILENAME_CHARS = 120;

/**
 * Sanitizes a user-facing export filename for cross-platform safety (Windows, macOS, Linux).
 * Strips path separators, traversal sequences, control characters, and Windows reserved chars/names.
 */
export function sanitizeExportFilename(
  rawName: string,
  fallbackName = 'bot-world-export'
): string {
  const cleanFallback =
    typeof fallbackName === 'string' && fallbackName.trim().length > 0
      ? fallbackName
          .replace(CONTROL_CHAR_RE, '')
          .replace(WINDOWS_RESERVED_CHARS_RE, '')
          .replace(/[/\\]+/g, '')
          .replace(/^[\s.]+|[\s.]+$/g, '') || 'bot-world-export'
      : 'bot-world-export';

  if (typeof rawName !== 'string') {
    return cleanFallback;
  }

  const stripped = rawName
    .replace(CONTROL_CHAR_RE, '')
    .replace(WINDOWS_RESERVED_CHARS_RE, '');

  const segments = stripped
    .split(/[/\\]+/)
    .map((seg) => seg.trim())
    .filter((seg) => seg.length > 0 && seg !== '.' && !/^\.+$/.test(seg));

  let candidate = segments.length > 0 ? segments[segments.length - 1] : '';
  candidate = candidate
    .replace(/\.{2,}/g, '.')
    .replace(/^[\s.]+|[\s.]+$/g, '');

  if (!candidate) {
    candidate = cleanFallback;
  }

  const firstDot = candidate.indexOf('.');
  const deviceStem = firstDot >= 0 ? candidate.slice(0, firstDot) : candidate;
  if (WINDOWS_RESERVED_DEVICE_RE.test(deviceStem)) {
    candidate = `_${candidate}`;
  }

  if (candidate.length > MAX_EXPORT_FILENAME_CHARS) {
    let ext = '';
    if (candidate.endsWith('.botworld-pack.json')) {
      ext = '.botworld-pack.json';
    } else {
      const lastDot = candidate.lastIndexOf('.');
      if (lastDot > 0 && candidate.length - lastDot <= 16) {
        ext = candidate.slice(lastDot);
      }
    }
    const stem = ext.length > 0 ? candidate.slice(0, candidate.length - ext.length) : candidate;
    const maxStem = Math.max(1, MAX_EXPORT_FILENAME_CHARS - ext.length);
    const stemPoints = Array.from(stem);
    let end = Math.min(stemPoints.length, maxStem);
    while (end > 0 && stemPoints.slice(0, end).join('').length > maxStem) {
      end -= 1;
    }
    let trimmedStem = stemPoints.slice(0, end).join('').replace(/[\s.]+$/g, '');
    if (!trimmedStem) {
      const fbPoints = Array.from(cleanFallback);
      let fbEnd = Math.min(fbPoints.length, maxStem);
      while (fbEnd > 0 && fbPoints.slice(0, fbEnd).join('').length > maxStem) {
        fbEnd -= 1;
      }
      trimmedStem = fbPoints.slice(0, fbEnd).join('').replace(/[\s.]+$/g, '') || 'export';
    }
    candidate = `${trimmedStem}${ext}`;
    const postDot = candidate.indexOf('.');
    const postStem = postDot >= 0 ? candidate.slice(0, postDot) : candidate;
    if (WINDOWS_RESERVED_DEVICE_RE.test(postStem)) {
      const prefixed = `_${trimmedStem}`;
      const prefPoints = Array.from(prefixed);
      let pEnd = prefPoints.length;
      while (pEnd > 1 && prefPoints.slice(0, pEnd).join('').length > maxStem) {
        pEnd -= 1;
      }
      candidate = `${prefPoints.slice(0, pEnd).join('')}${ext}`;
    }
  }

  return candidate || 'bot-world-export';
}

function resolveFrameSaveAs(override?: NativeSaveAsFn | null): NativeSaveAsFn | null {
  if (override !== undefined) {
    return typeof override === 'function' ? override : null;
  }
  if (typeof globalThis === 'undefined') return null;
  const g = globalThis as { orca?: { files?: { saveAs?: unknown } } };
  const fn = g.orca?.files?.saveAs;
  if (typeof fn !== 'function') return null;
  return fn.bind(g.orca!.files) as NativeSaveAsFn;
}

/**
 * Saves data via Orca's native `files.saveAs` dialog when available in panel/editor frames,
 * falling back to an `<a download>` blob URL only when `files.saveAs` is unavailable or
 * rejected as unsupported/not_permitted (never when the user cancels).
 */
export async function saveFileWithFallback(options: SaveFileOptions): Promise<SaveFileResult> {
  const safeName = sanitizeExportFilename(options.suggestedName);
  const saveAs = resolveFrameSaveAs(options.saveAsFn);
  if (saveAs) {
    try {
      const res = await saveAs({
        suggestedName: safeName,
        mimeType: options.mimeType,
        data: options.data,
      });
      if (res?.status === 'saved') {
        return { ok: true, status: 'saved', method: 'native' };
      }
      if (res?.status === 'cancelled') {
        return { ok: false, status: 'cancelled', method: 'native' };
      }
      return { ok: false, status: 'failed', method: 'native' };
    } catch (err) {
      const code =
        err && typeof err === 'object' ? (err as { code?: unknown }).code : undefined;
      if (code === 'cancelled') {
        return { ok: false, status: 'cancelled', method: 'native' };
      }
      if (typeof code !== 'string' || !FALLBACK_ERROR_CODES.has(code)) {
        return { ok: false, status: 'failed', method: 'native' };
      }
    }
  }

  if (
    typeof document === 'undefined' ||
    typeof Blob === 'undefined' ||
    typeof URL === 'undefined' ||
    typeof URL.createObjectURL !== 'function' ||
    typeof URL.revokeObjectURL !== 'function'
  ) {
    return { ok: false, status: 'failed', method: 'none' };
  }

  let objectUrl: string | null = null;
  let anchor: HTMLAnchorElement | null = null;
  try {
    const blob = new Blob([options.data as BlobPart], { type: options.mimeType });
    objectUrl = URL.createObjectURL(blob);
    anchor = document.createElement('a');
    anchor.href = objectUrl;
    anchor.download = safeName;
    anchor.className = 'bw-sr-only';
    document.body?.appendChild(anchor);
    anchor.click();
    return { ok: true, status: 'saved', method: 'fallback' };
  } catch {
    return { ok: false, status: 'failed', method: 'fallback' };
  } finally {
    if (anchor && anchor.parentNode) {
      anchor.parentNode.removeChild(anchor);
    }
    if (objectUrl) {
      try {
        URL.revokeObjectURL(objectUrl);
      } catch {
        // Ignore revoke failure
      }
    }
  }
}
