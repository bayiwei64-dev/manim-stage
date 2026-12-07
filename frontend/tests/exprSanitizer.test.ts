import { describe, expect, it } from "vitest";
import { ALLOWED_MATH_FUNCTIONS, sanitizeMathExpression } from "../src/core";

describe("sanitizeMathExpression", () => {
  it("compiles basic polynomials without requiring numpy", () => {
    const res = sanitizeMathExpression("x**2 - 3*x + 1");
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.pythonExpr).toBe("x ** 2 - 3 * x + 1");
      expect(res.usesNumpy).toBe(false);
    }
  });

  it("converts caret ^ exponentiation and preserves right-associativity & unary precedence", () => {
    const negSquare = sanitizeMathExpression("-x^2");
    expect(negSquare.ok).toBe(true);
    if (negSquare.ok) {
      expect(negSquare.pythonExpr).toBe("-x ** 2");
    }

    const parenNegSquare = sanitizeMathExpression("(-x)^2");
    expect(parenNegSquare.ok).toBe(true);
    if (parenNegSquare.ok) {
      expect(parenNegSquare.pythonExpr).toBe("(-x) ** 2");
    }

    const negExp = sanitizeMathExpression("2^-x");
    expect(negExp.ok).toBe(true);
    if (negExp.ok) {
      expect(negExp.pythonExpr).toBe("2 ** (-x)");
    }

    const rightAssoc = sanitizeMathExpression("2^3^2");
    expect(rightAssoc.ok).toBe(true);
    if (rightAssoc.ok) {
      expect(rightAssoc.pythonExpr).toBe("2 ** 3 ** 2");
    }

    const nonAssocMinus = sanitizeMathExpression("x - (x - 1)");
    expect(nonAssocMinus.ok).toBe(true);
    if (nonAssocMinus.ok) {
      expect(nonAssocMinus.pythonExpr).toBe("x - (x - 1)");
    }

    const nonAssocDiv = sanitizeMathExpression("1 / (2 * x)");
    expect(nonAssocDiv.ok).toBe(true);
    if (nonAssocDiv.ok) {
      expect(nonAssocDiv.pythonExpr).toBe("1 / (2 * x)");
    }
  });

  it("supports safe implicit multiplication like 2x, 2sin(x), and (x+1)(x-1)", () => {
    const a = sanitizeMathExpression("2x^2 + 3x - 1");
    expect(a.ok).toBe(true);
    if (a.ok) {
      expect(a.pythonExpr).toBe("2 * x ** 2 + 3 * x - 1");
      expect(a.usesNumpy).toBe(false);
    }

    const b = sanitizeMathExpression("2sin(2x) + 0.5");
    expect(b.ok).toBe(true);
    if (b.ok) {
      expect(b.pythonExpr).toBe("2 * np.sin(2 * x) + 0.5");
      expect(b.usesNumpy).toBe(true);
    }

    const c = sanitizeMathExpression("(x + 1)(x - 1)");
    expect(c.ok).toBe(true);
    if (c.ok) {
      expect(c.pythonExpr).toBe("(x + 1) * (x - 1)");
    }

    const d = sanitizeMathExpression("2(x + 1)");
    expect(d.ok).toBe(true);
    if (d.ok) {
      expect(d.pythonExpr).toBe("2 * (x + 1)");
    }
  });

  it("maps every whitelisted math function and constants pi/e/tau cleanly to numpy", () => {
    for (const fn of ALLOWED_MATH_FUNCTIONS) {
      const res = sanitizeMathExpression(`${fn}(x)`);
      expect(res.ok).toBe(true);
      if (res.ok) {
        expect(res.pythonExpr).toBe(`np.${fn}(x)`);
        expect(res.usesNumpy).toBe(true);
      }
    }

    const composed = sanitizeMathExpression("exp(-x^2) * cos(pi * x) + sqrt(abs(x)) + e + tau");
    expect(composed.ok).toBe(true);
    if (composed.ok) {
      expect(composed.pythonExpr).toBe(
        "np.exp(-x ** 2) * np.cos(np.pi * x) + np.sqrt(np.abs(x)) + np.e + (2 * np.pi)",
      );
      expect(composed.usesNumpy).toBe(true);
    }
  });

  it("rejects arbitrary Python execution, attribute access, indexing, imports, and dunders", () => {
    const maliciousInputs = [
      "__import__('os').system('calc')",
      "open('secret.txt')",
      "eval('x')",
      "exec('import os')",
      "lambda x: x",
      "x.__class__.__mro__",
      "x.real",
      "1.real",
      "x[0]",
      "sin(x); import os",
      "[x for x in range(10)]",
      "os.system('ls')",
      'sin("x")',
      "sin(x, 2)",
      "sin()",
      "x(2)",
      "sin",
      "y + 1",
      "",
      "   ",
      "()",
      "sin(x",
      "x +",
    ];

    for (const bad of maliciousInputs) {
      const res = sanitizeMathExpression(bad);
      expect(res.ok, `Expected rejection for: ${bad}`).toBe(false);
      if (!res.ok) {
        expect(res.error.length).toBeGreaterThan(0);
      }
    }
  });

  it("rejects excessively nested or overly long expressions", () => {
    const deep = "(".repeat(80) + "x" + ")".repeat(80);
    const deepRes = sanitizeMathExpression(deep);
    expect(deepRes.ok).toBe(false);

    const huge = "x + ".repeat(200) + "1";
    const hugeRes = sanitizeMathExpression(huge);
    expect(hugeRes.ok).toBe(false);
  });
});
