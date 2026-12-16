// The CodeMirror extensions Editor builds on: the theme drawn from the --pg-* tokens, syntax
// colours, a diagnostics gutter, search matches and a highlighted line range.

import {
  EditorView, Decoration, type DecorationSet, gutter, GutterMarker, lineNumbers,
  highlightActiveLine, highlightActiveLineGutter, drawSelection, rectangularSelection,
} from '@codemirror/view';
import { EditorState, StateEffect, StateField, RangeSet } from '@codemirror/state';
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { tags } from '@lezer/highlight';
import { severityRank, type Severity } from '../core/types.js';

// ---- a highlighted line range --------------------------------------------

/** Lines from..to (1-based, inclusive) drawn with an accent bar, or null for none. */
export type Highlight = { from: number; to: number } | null;

/**
 * A request to move the cursor to a line, or to select the characters from..to. Pass a new nonce
 * to repeat a request for the same place.
 */
export type CursorRequest = { nonce: number } & ({ line: number } | { from: number; to: number });

export const setHighlight = StateEffect.define<Highlight>();

const highlightLine = Decoration.line({ class: 'pg-cm-tracked' });

// A StateField keeps the range across every other transaction (a scroll, a selection, a new
// document) without the component applying it again.
const highlightField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(current, tr) {
    for (const effect of tr.effects) {
      if (!effect.is(setHighlight)) {
        continue;
      }
      const range = effect.value;
      if (!range) {
        return Decoration.none;
      }

      const marks = [];
      const last = Math.min(range.to, tr.state.doc.lines);
      for (let line = Math.max(1, range.from); line <= last; line++) {
        marks.push(highlightLine.range(tr.state.doc.line(line).from));
      }

      return RangeSet.of(marks);
    }

    return current.map(tr.changes);
  },
  provide: (f) => EditorView.decorations.from(f),
});

// ---- search matches ------------------------------------------------------

/** The lines holding a search match, and the line of the current one. */
export type Matches = { lines: number[]; current: number | null };

export const setSearch = StateEffect.define<Matches>();

const matchLine = Decoration.line({ class: 'pg-cm-match' });
const currentMatchLine = Decoration.line({ class: 'pg-cm-match pg-cm-match-current' });

const searchField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(current, tr) {
    for (const effect of tr.effects) {
      if (!effect.is(setSearch)) {
        continue;
      }
      const { lines, current: at } = effect.value;
      const marks = lines
        .filter((line) => line >= 1 && line <= tr.state.doc.lines)
        .map((line) => (line === at ? currentMatchLine : matchLine).range(tr.state.doc.line(line).from));

      return RangeSet.of(marks, true);
    }

    return current.map(tr.changes);
  },
  provide: (f) => EditorView.decorations.from(f),
});

// ---- the diagnostics gutter ---------------------------------------------

/** A dot in the gutter beside line; title is its tooltip. */
export type GutterMark = { line: number; severity: Severity; title: string };

export const setMarks = StateEffect.define<GutterMark[]>();

class SeverityMarker extends GutterMarker {
  constructor(private readonly severity: Severity, private readonly title: string) {
    super();
  }

  override eq(other: SeverityMarker): boolean {
    return other.severity === this.severity && other.title === this.title;
  }

  override toDOM(): Node {
    const dot = document.createElement('span');
    dot.className = `pg-cm-mark pg-cm-mark-${this.severity}`;
    dot.title = this.title;
    // Hidden from screen readers: show the same diagnostics as text elsewhere.
    dot.setAttribute('aria-hidden', 'true');

    return dot;
  }
}

const marksField = StateField.define<GutterMark[]>({
  create: () => [],
  update(current, tr) {
    for (const effect of tr.effects) {
      if (effect.is(setMarks)) {
        return effect.value;
      }
    }

    return current;
  },
});

const diagnosticsGutter = gutter({
  class: 'pg-cm-gutter',
  // Redraw when the marks change. Without it the gutter keeps stale dots after a run that changes
  // the diagnostics but not the text.
  lineMarkerChange: (update) => update.transactions.some((tr) => tr.effects.some((e) => e.is(setMarks))),
  lineMarker(view, line) {
    const at = view.state.doc.lineAt(line.from).number;
    // Worst first: a line carrying both an error and a hint is an error line.
    const here = view.state.field(marksField).filter((m) => m.line === at);
    if (!here.length) {
      return null;
    }
    here.sort((a, b) => severityRank(a.severity) - severityRank(b.severity));

    return new SeverityMarker(here[0].severity, here.map((m) => m.title).join('\n'));
  },
  initialSpacer: () => new SeverityMarker('hint', ''),
});

// ---- theme ---------------------------------------------------------------

// Every value comes from the --pg-* tokens, so the editor follows the app's theme.
const theme = EditorView.theme({
  '&': {
    height: '100%',
    minHeight: '0',
    fontSize: 'var(--pg-fs-md)',
    backgroundColor: 'var(--pg-bg)',
    color: 'var(--pg-fg)',
  },
  '.cm-scroller': {
    fontFamily: 'var(--pg-font-mono)',
    lineHeight: 'var(--pg-lh-code)',
    overscrollBehavior: 'contain',
  },
  '.cm-content': { padding: 'var(--pg-s2) 0' },
  '.cm-gutters': {
    backgroundColor: 'var(--pg-bg)',
    color: 'var(--pg-fg-faint)',
    border: 'none',
  },
  '.cm-lineNumbers .cm-gutterElement': { padding: '0 var(--pg-s2) 0 var(--pg-s3)' },
  // Lighter than the highlighted range, which also has a background.
  '.cm-activeLine': { backgroundColor: 'var(--pg-bg-inset)' },
  '.cm-activeLineGutter': {
    backgroundColor: 'var(--pg-bg-inset)',
    color: 'var(--pg-fg)',
    fontWeight: '600',
  },
  '&.cm-focused': { outline: 'none' },
  '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, ::selection': {
    backgroundColor: 'var(--pg-accent-soft)',
  },
  '.cm-cursor': { borderLeftColor: 'var(--pg-fg)' },

  // The highlighted range. The left bar tells it apart from the active line when both fall on the
  // same line.
  '.pg-cm-tracked': {
    backgroundColor: 'var(--pg-accent-soft)',
    boxShadow: 'inset 3px 0 0 0 var(--pg-accent)',
  },
  '.pg-cm-tracked.cm-activeLine': {
    backgroundColor: 'var(--pg-accent-soft)',
  },

  // Every match, and the current one with the accent bar.
  '.pg-cm-match': { backgroundColor: 'var(--pg-match)' },
  '.pg-cm-match-current': {
    backgroundColor: 'var(--pg-match-current)',
    boxShadow: 'inset 3px 0 0 0 var(--pg-accent)',
  },

  '.pg-cm-gutter': { width: '0.9rem' },
  // The fold bar of the A/B diff (@codemirror/merge) has a light background of its own.
  '.cm-collapsedLines': {
    color: 'var(--pg-fg-muted)',
    background: 'var(--pg-bg-sunken)',
  },
  '.pg-cm-mark': {
    display: 'block',
    width: '6px',
    height: '6px',
    margin: '0.45em auto 0',
    borderRadius: '50%',
  },
  '.pg-cm-mark-error': { backgroundColor: 'var(--pg-error)' },
  '.pg-cm-mark-warning': { backgroundColor: 'var(--pg-warning)' },
  '.pg-cm-mark-info': { backgroundColor: 'var(--pg-info)' },
  '.pg-cm-mark-hint': { backgroundColor: 'var(--pg-hint)' },
});

const syntax = HighlightStyle.define([
  { tag: [tags.keyword, tags.moduleKeyword, tags.controlKeyword], color: 'var(--pg-syn-keyword)' },
  { tag: [tags.typeName, tags.className, tags.namespace], color: 'var(--pg-syn-type)' },
  { tag: [tags.string, tags.special(tags.string)], color: 'var(--pg-syn-string)' },
  { tag: [tags.number, tags.bool, tags.null], color: 'var(--pg-syn-number)' },
  { tag: [tags.comment, tags.lineComment, tags.blockComment], color: 'var(--pg-syn-comment)', fontStyle: 'italic' },
  { tag: [tags.propertyName, tags.definition(tags.propertyName)], color: 'var(--pg-syn-property)' },
  { tag: [tags.function(tags.variableName), tags.definition(tags.function(tags.variableName))], color: 'var(--pg-syn-func)' },
  { tag: [tags.operator, tags.punctuation, tags.separator], color: 'var(--pg-fg-muted)' },
]);

/** The extensions Editor installs, for an app that builds its own EditorView. */
export const baseExtensions = [
  lineNumbers(),
  // The active line marks the cursor in a read-only pane, where the caret is easy to miss.
  highlightActiveLine(),
  highlightActiveLineGutter(),
  // Draw the selection: the native one does not show in a read-only view.
  drawSelection(),
  rectangularSelection(),
  diagnosticsGutter,
  marksField,
  searchField,
  highlightField,
  syntaxHighlighting(syntax),
  theme,
  EditorView.lineWrapping,
];

/** scrollTo scrolls line to the middle of the view, keeping the lines around it in sight. */
export function scrollTo(view: EditorView, line: number) {
  const clamped = Math.max(1, Math.min(line, view.state.doc.lines));
  const pos = view.state.doc.line(clamped).from;
  view.dispatch({ effects: EditorView.scrollIntoView(pos, { y: 'center' }) });
}

/** lineOfSelection returns the line number of the main cursor. */
export function lineOfSelection(state: EditorState): number {
  return state.doc.lineAt(state.selection.main.head).number;
}
