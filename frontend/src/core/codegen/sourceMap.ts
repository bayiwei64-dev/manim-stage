/**
 * Out-of-band SourceMap lookup utilities.
 *
 * Why out-of-band instead of inline marker comments?
 * Storing 1-based line ranges in memory alongside the compiled Python lets the UI
 * synchronize canvas/storyboard selection with CodeMirror highlights and locate
 * backend traceback lines — while keeping the generated `.py` completely free of
 * editor-specific comments or wrapper macros.
 */
import type { SourceMapEntry } from "../ir/types";

const KIND_PRIORITY: Record<SourceMapEntry["kind"], number> = {
  action: 0,
  object: 1,
  step: 2,
  settings: 3,
};

/**
 * Finds the most specific SourceMapEntry covering a 1-based line number.
 * Prefers narrower spans and more specific kinds (action > object > step > settings).
 */
export function findSourceNodeByLine(
  sourceMap: SourceMapEntry[],
  lineNumber: number,
): SourceMapEntry | undefined {
  if (!Number.isFinite(lineNumber) || lineNumber < 1) {
    return undefined;
  }

  const matches = sourceMap.filter(
    (entry) => entry.startLine <= lineNumber && lineNumber <= entry.endLine,
  );

  if (matches.length === 0) {
    return undefined;
  }

  matches.sort((a, b) => {
    const spanDiff = a.endLine - a.startLine - (b.endLine - b.startLine);
    if (spanDiff !== 0) {
      return spanDiff;
    }
    return KIND_PRIORITY[a.kind] - KIND_PRIORITY[b.kind];
  });

  return matches[0];
}

/**
 * Looks up the 1-based line range entry for an object, step, action, or settings node ID.
 */
export function findLinesByNodeId(
  sourceMap: SourceMapEntry[],
  id: string,
  kind?: SourceMapEntry["kind"],
): SourceMapEntry | undefined {
  return sourceMap.find(
    (entry) => entry.id === id && (kind === undefined || entry.kind === kind),
  );
}
