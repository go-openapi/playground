// Number formatting for the status bar.

/**
 * humanDuration formats a duration as genspec-tui's status line does: "947ms", "3s", "1m 3s", and
 * "2m" when the seconds are zero. Below a second it shows milliseconds, above it whole seconds.
 * It returns "—" for a negative or non-finite input.
 */
export function humanDuration(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) {
    return '—';
  }
  // Round before comparing: 999.6 ms rounds to 1000 and must print as "1s", not "1000ms".
  const rounded = Math.round(ms);
  if (rounded < 1000) {
    return `${rounded}ms`;
  }

  const seconds = Math.round(ms / 1000);
  if (seconds < 60) {
    return `${seconds}s`;
  }

  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;

  return rest === 0 ? `${minutes}m` : `${minutes}m ${rest}s`;
}

/**
 * humanBytes formats a size with a unit that changes as it grows: "512 B", "2 KB", "5.0 MB",
 * "885 MB", "2.20 GB". Megabytes get one decimal below 10, gigabytes two. It returns "—" for a
 * negative or non-finite input.
 */
export function humanBytes(n: number): string {
  if (!Number.isFinite(n) || n < 0) {
    return '—';
  }
  if (n < 1024) {
    return `${Math.round(n)} B`;
  }
  if (n < 1024 * 1024) {
    return `${Math.round(n / 1024)} KB`;
  }
  if (n < 1024 * 1024 * 1024) {
    const mb = n / 1024 / 1024;

    return `${mb < 10 ? mb.toFixed(1) : Math.round(mb)} MB`;
  }

  return `${(n / 1024 / 1024 / 1024).toFixed(2)} GB`;
}

/**
 * expectedBytes returns the body length declared by Content-Length, or undefined when there is
 * none or when the body is compressed. A compressed body decodes to more bytes than the header
 * counts, so a progress bar built on it would pass 100 %.
 */
export function expectedBytes(headers: Headers): number | undefined {
  if (headers.get('content-encoding')) {
    return undefined;
  }

  const declared = Number(headers.get('content-length') ?? 0);

  return Number.isFinite(declared) && declared > 0 ? declared : undefined;
}
