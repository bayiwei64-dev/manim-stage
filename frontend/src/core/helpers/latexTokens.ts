/**
 * Commands that require following brace/delimiter arguments and must never be
 * isolated as bare standalone tokens (splitting `\frac` from `{a}{b}` crashes pdflatex).
 */
const ARGUMENT_TAKING_COMMANDS = new Set([
  "frac",
  "dfrac",
  "tfrac",
  "sqrt",
  "vec",
  "hat",
  "bar",
  "tilde",
  "dot",
  "ddot",
  "text",
  "textrm",
  "textbf",
  "textit",
  "mathrm",
  "mathbf",
  "mathit",
  "mathbb",
  "mathcal",
  "mathsf",
  "mathtt",
  "operatorname",
  "color",
  "textcolor",
  "left",
  "right",
  "big",
  "Big",
  "bigg",
  "Bigg",
  "begin",
  "end",
  "overline",
  "underline",
  "overbrace",
  "underbrace",
  "overset",
  "underset",
  "binom",
]);

function isAsciiLetter(ch: string): boolean {
  return (ch >= "a" && ch <= "z") || (ch >= "A" && ch <= "Z");
}

function isDigit(ch: string): boolean {
  return ch >= "0" && ch <= "9";
}

function isBalanced(s: string): boolean {
  let brace = 0;
  let paren = 0;
  for (let i = 0; i < s.length; i += 1) {
    const ch = s[i];
    if (ch === "\\") {
      i += 1;
      continue;
    }
    if (ch === "{") brace += 1;
    else if (ch === "}") {
      brace -= 1;
      if (brace < 0) return false;
    } else if (ch === "(") paren += 1;
    else if (ch === ")") {
      paren -= 1;
      if (paren < 0) return false;
    }
  }
  return brace === 0 && paren === 0;
}

function readBalancedGroup(
  src: string,
  startIdx: number,
  openCh: string,
  closeCh: string,
): number {
  if (src[startIdx] !== openCh) return -1;
  let depth = 0;
  for (let i = startIdx; i < src.length; i += 1) {
    const ch = src[i];
    if (ch === "\\") {
      i += 1;
      continue;
    }
    if (ch === openCh) depth += 1;
    else if (ch === closeCh) {
      depth -= 1;
      if (depth === 0) return i + 1;
    }
  }
  return -1;
}

/**
 * Reads an attached superscript/subscript suffix like `^{2}`, `_n`, `^{i\theta}`, `^2_1`.
 */
function readScriptSuffix(src: string, startIdx: number): number {
  let i = startIdx;
  while (i < src.length) {
    let j = i;
    while (j < src.length && (src[j] === " " || src[j] === "\t")) j += 1;
    if (j >= src.length || (src[j] !== "^" && src[j] !== "_")) {
      break;
    }
    j += 1;
    while (j < src.length && (src[j] === " " || src[j] === "\t")) j += 1;
    if (j >= src.length) break;

    if (src[j] === "{") {
      const end = readBalancedGroup(src, j, "{", "}");
      if (end === -1) break;
      i = end;
    } else if (src[j] === "\\") {
      let k = j + 1;
      while (k < src.length && isAsciiLetter(src[k])) k += 1;
      i = k > j + 1 ? k : j + 2;
    } else {
      i = j + 1;
    }
  }
  return i;
}

function extractCommandNames(src: string): Set<string> {
  const names = new Set<string>();
  const re = /\\([A-Za-z]+)/g;
  let match: RegExpExecArray | null = re.exec(src);
  while (match !== null) {
    names.add(match[1]);
    match = re.exec(src);
  }
  return names;
}

/**
 * Checks whether `token` ever appears immediately followed by `^` or `_` in `src`
 * (meaning isolating `token` would detach a base from its script and risk broken TeX).
 */
function isFollowedByScriptIn(token: string, src: string): boolean {
  let idx = src.indexOf(token);
  while (idx !== -1) {
    let after = idx + token.length;
    while (after < src.length && (src[after] === " " || src[after] === "\t")) {
      after += 1;
    }
    if (after < src.length && (src[after] === "^" || src[after] === "_")) {
      return true;
    }
    idx = src.indexOf(token, idx + 1);
  }
  return false;
}

function collectAtomicCandidates(src: string): Set<string> {
  const candidates = new Set<string>();
  let i = 0;
  const n = src.length;

  while (i < n) {
    const ch = src[i];

    if (ch === " " || ch === "\t" || ch === "\n" || ch === "\r") {
      i += 1;
      continue;
    }

    // LaTeX command
    if (ch === "\\") {
      let j = i + 1;
      if (j < n && isAsciiLetter(src[j])) {
        while (j < n && isAsciiLetter(src[j])) j += 1;
        const cmdName = src.slice(i + 1, j);
        const cmdFull = src.slice(i, j);

        if (ARGUMENT_TAKING_COMMANDS.has(cmdName)) {
          // Do not isolate `\frac` or `\sqrt` bare; continue scanning inside its brace args
          i = j;
          continue;
        }

        const withScriptEnd = readScriptSuffix(src, j);
        if (withScriptEnd > j) {
          candidates.add(src.slice(i, withScriptEnd));
        }
        candidates.add(cmdFull);
        i = withScriptEnd;
        continue;
      }
      // Escaped punctuation (e.g. \, \; \{ \}) — skip
      i = Math.min(n, i + 2);
      continue;
    }

    // Short balanced parenthesized group like `(x)` or `(t)`
    if (ch === "(") {
      const end = readBalancedGroup(src, i, "(", ")");
      if (end !== -1) {
        const group = src.slice(i, end);
        if (group.length >= 3 && group.length <= 6 && !group.includes("\\")) {
          candidates.add(group);
        }
      }
      i += 1;
      continue;
    }

    // Skip structural delimiters & script markers
    if (ch === "{" || ch === "}" || ch === ")" || ch === "^" || ch === "_" || ch === "&" || ch === "'") {
      i += 1;
      continue;
    }

    // Operators & relations
    if (ch === "=" || ch === "+" || ch === "-" || ch === "<" || ch === ">") {
      candidates.add(ch);
      i += 1;
      continue;
    }

    // Variable letter (optionally with attached superscript/subscript like `a^{2}`, `x_1`)
    if (isAsciiLetter(ch)) {
      const withScriptEnd = readScriptSuffix(src, i + 1);
      if (withScriptEnd > i + 1) {
        candidates.add(src.slice(i, withScriptEnd));
        i = withScriptEnd;
      } else {
        candidates.add(ch);
        i += 1;
      }
      continue;
    }

    // Numeric literal (optionally with attached script)
    if (isDigit(ch)) {
      let j = i + 1;
      while (j < n && isDigit(src[j])) j += 1;
      const withScriptEnd = readScriptSuffix(src, j);
      if (withScriptEnd > j) {
        candidates.add(src.slice(i, withScriptEnd));
        i = withScriptEnd;
      } else {
        candidates.add(src.slice(i, j));
        i = j;
      }
      continue;
    }

    i += 1;
  }

  return candidates;
}

/**
 * Smartly extracts Manim-safe shared LaTeX tokens between `fromLatex` and `toLatex`
 * for `MathTex(..., substrings_to_isolate=[...])` + `TransformMatchingTex`.
 *
 * Guarantees:
 * - Never isolates a letter/substring that occurs inside any `\command` name (preventing `\sin` slicing crashes).
 * - Never isolates unbalanced braces/parens or argument-taking commands (`\frac`, `\sqrt`, etc.).
 * - Never isolates a bare base token if it is immediately followed by `^` or `_` in either formula.
 * - Deduplicated, sorted longest-first, and pruned of redundant sub-tokens already covered by a longer match.
 */
export function autoIsolateLatexTokens(
  fromLatex: string,
  toLatex: string,
): string[] {
  const from = fromLatex.trim();
  const to = toLatex.trim();
  if (!from || !to) {
    return [];
  }

  const fromCandidates = collectAtomicCandidates(from);
  const toCandidates = collectAtomicCandidates(to);
  const allCmdNames = new Set([
    ...extractCommandNames(from),
    ...extractCommandNames(to),
  ]);

  const shared: string[] = [];

  for (const raw of fromCandidates) {
    if (!toCandidates.has(raw)) {
      continue;
    }
    const tok = raw.trim();
    if (!tok || !isBalanced(tok)) {
      continue;
    }

    // Never slice inside a LaTeX command name (e.g. isolating "i" breaks `\sin` / `\pi`!)
    if (/^[A-Za-z]+$/.test(tok)) {
      let collidesWithCommand = false;
      for (const cmd of allCmdNames) {
        if (cmd.includes(tok)) {
          collidesWithCommand = true;
          break;
        }
      }
      if (collidesWithCommand) {
        continue;
      }
    }

    // Never detach a base token from an attached `^` or `_` in either formula
    if (isFollowedByScriptIn(tok, from) || isFollowedByScriptIn(tok, to)) {
      continue;
    }

    shared.push(tok);
  }

  // Sort longest-first, then lexicographically for deterministic output
  shared.sort((a, b) => b.length - a.length || a.localeCompare(b));

  // Prune shorter tokens that are strict substrings of an already-selected longer token
  // (e.g. if `(x)` is selected, don't also isolate `x`; if `a^{2}` is selected, don't also isolate `a` or `2`).
  const selected: string[] = [];
  for (const tok of shared) {
    const coveredByLonger = selected.some(
      (longer) => longer.length > tok.length && longer.includes(tok),
    );
    if (!coveredByLonger) {
      selected.push(tok);
    }
    if (selected.length >= 10) {
      break;
    }
  }

  return selected;
}

export interface UnsafeIsolatedSubstring {
  token: string;
  reason: "unbalanced" | "argument_command" | "command_collision";
}

/**
 * Checks user-supplied `substringsToIsolate` entries for patterns that reliably
 * break `pdflatex` when Manim splits a `MathTex` string into submobjects:
 * 1. Unbalanced `{}` or `()` delimiters (`"unbalanced"`).
 * 2. Bare argument-taking LaTeX commands like `\frac` or `\sqrt` (`"argument_command"`).
 * 3. Pure ASCII letter tokens that appear inside a `\command` name present in `latex`
 *    (e.g., isolating `"i"` when `\sin` or `\pi` is used -> `"command_collision"`).
 */
export function findUnsafeIsolatedSubstrings(
  latex: string,
  substrings: string[],
): UnsafeIsolatedSubstring[] {
  if (!substrings.length) {
    return [];
  }

  const cmdNames = extractCommandNames(latex);
  const issues: UnsafeIsolatedSubstring[] = [];
  const seen = new Set<string>();

  for (const raw of substrings) {
    const tok = raw.trim();
    if (!tok || seen.has(tok)) {
      continue;
    }
    seen.add(tok);

    if (!isBalanced(tok)) {
      issues.push({ token: tok, reason: "unbalanced" });
      continue;
    }

    const cmdMatch = /^\\([A-Za-z]+)$/.exec(tok);
    if (cmdMatch && ARGUMENT_TAKING_COMMANDS.has(cmdMatch[1])) {
      issues.push({ token: tok, reason: "argument_command" });
      continue;
    }

    if (/^[A-Za-z]+$/.test(tok)) {
      for (const cmd of cmdNames) {
        if (cmd.includes(tok)) {
          issues.push({ token: tok, reason: "command_collision" });
          break;
        }
      }
    }
  }

  return issues;
}
