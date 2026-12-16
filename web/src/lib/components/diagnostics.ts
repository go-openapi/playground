import { severities, severityRank, type Severity } from '../core/types.js';

export { severities };

/**
 * DiagnosticRow is one line of DiagnosticsDrawer. Each app maps its own diagnostics to rows and
 * keeps the original in data, which onPick hands back.
 */
export type DiagnosticRow = {
  severity: Severity;
  message: string;
  /** Shown as a tag: codescan's code, swaggerplay's source. */
  code?: string;
  /** Shown as is: "models/pet.go:12:3", "#/definitions/Pet". */
  location?: string;
  /** Stable id for the list. Defaults to the index. */
  key?: string;
  /** The app's own diagnostic. */
  data?: unknown;
};

/** Which severities the drawer shows. A severity left out is shown. */
export type Shown = Partial<Record<Severity, boolean>>;

/** isShown reports whether shown lets severity through: only an explicit false hides it. */
export function isShown(shown: Shown, severity: Severity): boolean {
  return shown[severity] !== false;
}

/** tally counts the rows of each severity. */
export function tally(rows: readonly DiagnosticRow[]): Record<Severity, number> {
  const n: Record<Severity, number> = { error: 0, warning: 0, info: 0, hint: 0 };
  for (const r of rows) {
    n[r.severity]++;
  }

  return n;
}

/** visible keeps the rows whose severity is shown, errors first. The sort is stable. */
export function visible(rows: readonly DiagnosticRow[], shown: Shown): DiagnosticRow[] {
  return rows.filter((r) => isShown(shown, r.severity)).sort((a, b) => severityRank(a.severity) - severityRank(b.severity));
}
