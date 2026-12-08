/**
 * Whitelist-only recursive-descent parser & sanitizer for FunctionPlot math expressions.
 *
 * Why a full tokenizer + AST parser instead of regex blacklists or `eval`?
 * 1. User expressions are embedded directly into `lambda x: ...` in generated Manim Python
 *    code and also evaluated live on the 2D canvas. Parsing into a closed expression AST
 *    guarantees only `x`, whitelisted `np.*` math functions/constants, numbers, and arithmetic
 *    operators can ever reach Python — preventing code injection and attribute traversal.
 * 2. Parsing also normalizes friendly math input (`^` -> `**`, implicit `2x`/`sin(x)cos(x)`
 *    multiplication, Unicode minus) and preserves Python's `-x ** 2` unary/power precedence.
 */
import type { Language, SanitizeExpressionResult } from "../ir/types";

const MAX_EXPR_LENGTH = 500;
const MAX_AST_DEPTH = 64;

export const ALLOWED_MATH_FUNCTIONS = new Set([
  "sin",
  "cos",
  "tan",
  "arcsin",
  "arccos",
  "arctan",
  "sinh",
  "cosh",
  "tanh",
  "exp",
  "log",
  "log10",
  "log2",
  "sqrt",
  "abs",
  "floor",
  "ceil",
]);

const ALLOWED_CONSTANTS: Record<string, string> = {
  pi: "np.pi",
  e: "np.e",
  tau: "(2 * np.pi)",
};

type TokenType =
  | "NUMBER"
  | "IDENT"
  | "PLUS"
  | "MINUS"
  | "STAR"
  | "SLASH"
  | "POWER"
  | "LPAREN"
  | "RPAREN"
  | "COMMA"
  | "EOF";

interface Token {
  type: TokenType;
  value: string;
  pos: number;
}

class ParseError extends Error {
  readonly messageEn: string;
  readonly position: number;

  constructor(messageZh: string, messageEn: string, position: number) {
    super(messageZh);
    this.name = "ParseError";
    this.messageEn = messageEn;
    this.position = position;
  }
}

type ExprNode =
  | { kind: "number"; raw: string }
  | { kind: "var"; name: "x" }
  | { kind: "const"; name: string; py: string }
  | { kind: "unary"; op: "+" | "-"; operand: ExprNode }
  | { kind: "binary"; op: "+" | "-" | "*" | "/" | "**"; left: ExprNode; right: ExprNode }
  | { kind: "call"; fn: string; args: ExprNode[] };

function isDigit(ch: string): boolean {
  return ch >= "0" && ch <= "9";
}

function isIdentStart(ch: string): boolean {
  return (ch >= "a" && ch <= "z") || (ch >= "A" && ch <= "Z") || ch === "_";
}

function isIdentPart(ch: string): boolean {
  return isIdentStart(ch) || isDigit(ch);
}

function tokenize(input: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  const n = input.length;

  while (i < n) {
    const ch = input[i];

    if (ch === " " || ch === "\t" || ch === "\n" || ch === "\r") {
      i += 1;
      continue;
    }

    if (isDigit(ch) || (ch === "." && i + 1 < n && isDigit(input[i + 1]))) {
      const start = i;
      let seenDot = false;
      while (i < n && (isDigit(input[i]) || (!seenDot && input[i] === "."))) {
        if (input[i] === ".") {
          seenDot = true;
        }
        i += 1;
      }

      if (i < n && (input[i] === "e" || input[i] === "E")) {
        const expStart = i;
        let j = i + 1;
        if (j < n && (input[j] === "+" || input[j] === "-")) {
          j += 1;
        }
        if (j < n && isDigit(input[j])) {
          i = j;
          while (i < n && isDigit(input[i])) {
            i += 1;
          }
        } else {
          i = expStart;
        }
      }

      if (i < n && input[i] === ".") {
        throw new ParseError(
          "数值格式错误或包含禁止的点号访问",
          "Invalid number format or disallowed attribute dot",
          i,
        );
      }

      const rawNum = input.slice(start, i);
      if (rawNum === "." || Number.isNaN(Number(rawNum))) {
        throw new ParseError(
          `无效的数值：${rawNum}`,
          `Invalid numeric literal: ${rawNum}`,
          start,
        );
      }

      tokens.push({ type: "NUMBER", value: rawNum, pos: start });
      continue;
    }

    if (isIdentStart(ch)) {
      const start = i;
      while (i < n && isIdentPart(input[i])) {
        i += 1;
      }
      const ident = input.slice(start, i);
      if (ident.includes("__")) {
        throw new ParseError(
          `禁止使用双下划线标识符：${ident}`,
          `Dunder identifiers are disallowed: ${ident}`,
          start,
        );
      }
      tokens.push({ type: "IDENT", value: ident, pos: start });
      continue;
    }

    if (ch === ".") {
      throw new ParseError(
        "禁止属性访问（不允许使用 '.'）",
        "Attribute access ('.') is not allowed",
        i,
      );
    }

    if (ch === "+") {
      tokens.push({ type: "PLUS", value: "+", pos: i });
      i += 1;
      continue;
    }

    if (ch === "-") {
      tokens.push({ type: "MINUS", value: "-", pos: i });
      i += 1;
      continue;
    }

    if (ch === "*") {
      if (i + 1 < n && input[i + 1] === "*") {
        tokens.push({ type: "POWER", value: "**", pos: i });
        i += 2;
      } else {
        tokens.push({ type: "STAR", value: "*", pos: i });
        i += 1;
      }
      continue;
    }

    if (ch === "^") {
      tokens.push({ type: "POWER", value: "^", pos: i });
      i += 1;
      continue;
    }

    if (ch === "/") {
      tokens.push({ type: "SLASH", value: "/", pos: i });
      i += 1;
      continue;
    }

    if (ch === "(") {
      tokens.push({ type: "LPAREN", value: "(", pos: i });
      i += 1;
      continue;
    }

    if (ch === ")") {
      tokens.push({ type: "RPAREN", value: ")", pos: i });
      i += 1;
      continue;
    }

    if (ch === ",") {
      tokens.push({ type: "COMMA", value: ",", pos: i });
      i += 1;
      continue;
    }

    if (ch === "[" || ch === "]") {
      throw new ParseError(
        "禁止索引或列表语法（不允许使用方括号）",
        "Indexing and list brackets ('[' / ']') are not allowed",
        i,
      );
    }

    if (ch === '"' || ch === "'") {
      throw new ParseError(
        "数学表达式中不允许包含字符串字面量",
        "String literals are not allowed in math expressions",
        i,
      );
    }

    throw new ParseError(
      `不支持的字符："${ch}"`,
      `Unsupported character: "${ch}"`,
      i,
    );
  }

  tokens.push({ type: "EOF", value: "", pos: n });
  return tokens;
}

class ExprParser {
  private readonly tokens: Token[];
  private pos = 0;
  private depth = 0;
  usesNumpy = false;

  constructor(tokens: Token[]) {
    this.tokens = tokens;
  }

  private peek(): Token {
    return this.tokens[this.pos];
  }

  private previous(): Token | undefined {
    return this.pos > 0 ? this.tokens[this.pos - 1] : undefined;
  }

  private consume(): Token {
    const tok = this.tokens[this.pos];
    this.pos += 1;
    return tok;
  }

  private enterDepth(pos: number): void {
    this.depth += 1;
    if (this.depth > MAX_AST_DEPTH) {
      throw new ParseError(
        "表达式嵌套层级过深",
        "Expression nesting depth exceeds maximum limit",
        pos,
      );
    }
  }

  private leaveDepth(): void {
    this.depth -= 1;
  }

  parse(): ExprNode {
    const expr = this.parseAdd();
    const next = this.peek();
    if (next.type !== "EOF") {
      throw new ParseError(
        `意外的符号："${next.value}"`,
        `Unexpected token: "${next.value}"`,
        next.pos,
      );
    }
    return expr;
  }

  private parseAdd(): ExprNode {
    let left = this.parseMul();
    while (this.peek().type === "PLUS" || this.peek().type === "MINUS") {
      const opTok = this.consume();
      const right = this.parseMul();
      left = {
        kind: "binary",
        op: opTok.type === "PLUS" ? "+" : "-",
        left,
        right,
      };
    }
    return left;
  }

  private parseMul(): ExprNode {
    let left = this.parseUnary();
    while (this.peek().type === "STAR" || this.peek().type === "SLASH") {
      const opTok = this.consume();
      const right = this.parseUnary();
      left = {
        kind: "binary",
        op: opTok.type === "STAR" ? "*" : "/",
        left,
        right,
      };
    }
    return left;
  }

  private parseUnary(): ExprNode {
    const tok = this.peek();
    if (tok.type === "PLUS" || tok.type === "MINUS") {
      this.enterDepth(tok.pos);
      this.consume();
      const operand = this.parseUnary();
      this.leaveDepth();
      return {
        kind: "unary",
        op: tok.type === "PLUS" ? "+" : "-",
        operand,
      };
    }
    return this.parseImplicitMul();
  }

  private parseImplicitMul(): ExprNode {
    let left = this.parsePower();

    while (true) {
      const prev = this.previous();
      const next = this.peek();
      const prevAllowsImplicit =
        prev !== undefined && (prev.type === "NUMBER" || prev.type === "RPAREN");
      const nextStartsImplicit = next.type === "IDENT" || next.type === "LPAREN";

      if (prevAllowsImplicit && nextStartsImplicit) {
        const right = this.parsePower();
        left = {
          kind: "binary",
          op: "*",
          left,
          right,
        };
      } else {
        break;
      }
    }

    return left;
  }

  private parsePower(): ExprNode {
    const base = this.parsePrimary();
    if (this.peek().type === "POWER") {
      const opTok = this.consume();
      this.enterDepth(opTok.pos);
      const exponent = this.parseUnary();
      this.leaveDepth();
      return {
        kind: "binary",
        op: "**",
        left: base,
        right: exponent,
      };
    }
    return base;
  }

  private parsePrimary(): ExprNode {
    const tok = this.peek();

    if (tok.type === "NUMBER") {
      this.consume();
      return { kind: "number", raw: tok.value };
    }

    if (tok.type === "IDENT") {
      this.consume();
      const name = tok.value;

      if (this.peek().type === "LPAREN") {
        if (name === "x" || Object.prototype.hasOwnProperty.call(ALLOWED_CONSTANTS, name)) {
          throw new ParseError(
            `"${name}" 不是函数；如需相乘请使用 "*"（例如 ${name} * (...)）`,
            `"${name}" is not callable; use explicit "*" for multiplication (e.g., ${name} * (...))`,
            tok.pos,
          );
        }
        if (!ALLOWED_MATH_FUNCTIONS.has(name)) {
          const fnList = Array.from(ALLOWED_MATH_FUNCTIONS).join(", ");
          throw new ParseError(
            `不支持的函数："${name}"。允许的函数：${fnList}`,
            `Unsupported function "${name}". Allowed functions: ${fnList}`,
            tok.pos,
          );
        }

        this.enterDepth(tok.pos);
        this.consume(); // '('
        const args: ExprNode[] = [];
        if (this.peek().type !== "RPAREN") {
          args.push(this.parseAdd());
          while (this.peek().type === "COMMA") {
            this.consume();
            args.push(this.parseAdd());
          }
        }
        if (this.peek().type !== "RPAREN") {
          throw new ParseError(
            `函数 ${name}(...) 缺少右括号 ")"`,
            `Missing closing parenthesis ")" for ${name}(...)`,
            this.peek().pos,
          );
        }
        this.consume(); // ')'
        this.leaveDepth();

        if (args.length !== 1) {
          throw new ParseError(
            `函数 ${name} 需要 1 个参数，但收到了 ${args.length} 个`,
            `Function ${name}() expects 1 argument, received ${args.length}`,
            tok.pos,
          );
        }

        this.usesNumpy = true;
        return { kind: "call", fn: name, args };
      }

      if (name === "x") {
        return { kind: "var", name: "x" };
      }

      if (Object.prototype.hasOwnProperty.call(ALLOWED_CONSTANTS, name)) {
        this.usesNumpy = true;
        return { kind: "const", name, py: ALLOWED_CONSTANTS[name] };
      }

      if (ALLOWED_MATH_FUNCTIONS.has(name)) {
        throw new ParseError(
          `函数 "${name}" 后面需要括号参数，例如 ${name}(x)`,
          `Function "${name}" requires parentheses, e.g., ${name}(x)`,
          tok.pos,
        );
      }

      throw new ParseError(
        `不允许的标识符："${name}"。仅支持自变量 x、常数 pi/e/tau 以及白名单数学函数`,
        `Disallowed identifier "${name}". Only variable x, constants pi/e/tau, and whitelisted math functions are supported`,
        tok.pos,
      );
    }

    if (tok.type === "LPAREN") {
      this.enterDepth(tok.pos);
      this.consume(); // '('
      if (this.peek().type === "RPAREN") {
        throw new ParseError(
          "空括号 () 不是有效的数学表达式",
          "Empty parentheses () are not a valid math expression",
          tok.pos,
        );
      }
      const inner = this.parseAdd();
      if (this.peek().type !== "RPAREN") {
        throw new ParseError(
          '缺少右括号 ")"',
          'Missing closing parenthesis ")"',
          this.peek().pos,
        );
      }
      this.consume(); // ')'
      this.leaveDepth();
      return inner;
    }

    if (tok.type === "EOF") {
      throw new ParseError(
        "表达式不完整，缺少操作数",
        "Incomplete expression: missing operand",
        tok.pos,
      );
    }

    throw new ParseError(
      `此处不应出现 "${tok.value}"`,
      `Unexpected token "${tok.value}"`,
      tok.pos,
    );
  }
}

function precedence(node: ExprNode): number {
  switch (node.kind) {
    case "number":
    case "var":
    case "const":
    case "call":
      return 5;
    case "binary":
      if (node.op === "**") return 4;
      if (node.op === "*" || node.op === "/") return 2;
      return 1;
    case "unary":
      return 3;
  }
}

function emitPythonExpr(node: ExprNode): string {
  switch (node.kind) {
    case "number":
      return node.raw.startsWith(".") ? `0${node.raw}` : node.raw;
    case "var":
      return "x";
    case "const":
      return node.py;
    case "call":
      return `np.${node.fn}(${node.args.map(emitPythonExpr).join(", ")})`;
    case "unary": {
      const inner = emitPythonExpr(node.operand);
      const needsParens =
        (node.operand.kind === "binary" && node.operand.op !== "**") ||
        node.operand.kind === "unary";
      if (node.op === "+") {
        return needsParens ? `(${inner})` : inner;
      }
      return needsParens ? `-(${inner})` : `-${inner}`;
    }
    case "binary": {
      const myPrec = precedence(node);
      const leftStr = emitPythonExpr(node.left);
      const rightStr = emitPythonExpr(node.right);

      if (node.op === "**") {
        const wrapLeft = node.left.kind === "unary" || node.left.kind === "binary";
        const wrapRight =
          node.right.kind === "unary" ||
          (node.right.kind === "binary" && node.right.op !== "**");
        return `${wrapLeft ? `(${leftStr})` : leftStr} ** ${wrapRight ? `(${rightStr})` : rightStr}`;
      }

      const leftPrec = precedence(node.left);
      const rightPrec = precedence(node.right);

      const wrapLeft = leftPrec < myPrec;
      const wrapRight =
        rightPrec < myPrec ||
        ((node.op === "-" || node.op === "/") && rightPrec === myPrec);

      return `${wrapLeft ? `(${leftStr})` : leftStr} ${node.op} ${wrapRight ? `(${rightStr})` : rightStr}`;
    }
  }
}

/**
 * Safely parses, validates, and compiles a user mathematical expression in variable `x`
 * into a clean Python/NumPy expression string.
 */
export function sanitizeMathExpression(
  input: string,
  lang: Language = "zh",
): SanitizeExpressionResult {
  const trimmed = input.trim();
  if (!trimmed) {
    const zh = "数学表达式不能为空，请输入如 sin(x) 或 x**2 - 1";
    const en = "Math expression cannot be empty (e.g., sin(x) or x**2 - 1)";
    return {
      ok: false,
      error: lang === "en" ? en : zh,
      errorEn: en,
      position: 0,
    };
  }

  if (trimmed.length > MAX_EXPR_LENGTH) {
    const zh = `数学表达式过长（最多 ${MAX_EXPR_LENGTH} 个字符）`;
    const en = `Math expression is too long (max ${MAX_EXPR_LENGTH} characters)`;
    return {
      ok: false,
      error: lang === "en" ? en : zh,
      errorEn: en,
      position: MAX_EXPR_LENGTH,
    };
  }

  try {
    const tokens = tokenize(trimmed);
    const parser = new ExprParser(tokens);
    const ast = parser.parse();
    const pythonExpr = emitPythonExpr(ast);

    return {
      ok: true,
      pythonExpr,
      normalizedExpr: pythonExpr,
      usesNumpy: parser.usesNumpy,
    };
  } catch (err) {
    if (err instanceof ParseError) {
      return {
        ok: false,
        error: lang === "en" ? err.messageEn : err.message,
        errorEn: err.messageEn,
        position: err.position,
      };
    }
    const fallbackEn = err instanceof Error ? err.message : "Failed to parse expression";
    const fallbackZh = err instanceof Error ? err.message : "表达式解析失败";
    return {
      ok: false,
      error: lang === "en" ? fallbackEn : fallbackZh,
      errorEn: fallbackEn,
    };
  }
}
