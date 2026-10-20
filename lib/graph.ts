// A restricted math-expression parser: no eval, JavaScript execution, or network calls.
type Token = { type: "num" | "id" | "op" | "paren"; value: string };
export function graphEvaluate(expression: string, x: number): number {
  const expr = expression
    .replace(/^\s*y\s*=/i, "")
    .replace(/\s+/g, "")
    .toLowerCase();
  if (!expr || expr.length > 120 || /[^\dx()+*/^.,a-z-]/.test(expr))
    throw Error("Enter an equation such as x^2 - 3*x + 2.");
  const tokens: Token[] = [];
  const re = /(?:\d+(?:\.\d+)?|\.\d+)|[a-z]+|[()+*\/^,-]/g;
  let match: RegExpExecArray | null,
    offset = 0;
  while ((match = re.exec(expr))) {
    if (match.index !== offset) throw Error("Invalid expression.");
    const v = match[0];
    tokens.push({
      type: /^[\d.]/.test(v)
        ? "num"
        : /^[a-z]+$/.test(v)
          ? "id"
          : /[()]/.test(v)
            ? "paren"
            : "op",
      value: v,
    });
    offset = re.lastIndex;
  }
  if (offset !== expr.length) throw Error("Invalid formula.");
  let i = 0;
  function primary(): number {
    const t = tokens[i++];
    if (!t) throw Error("Incomplete formula.");
    if (t.value === "-") return -factor();
    if (t.value === "+") return factor();
    if (t.value === "(") {
      const v = add();
      if (tokens[i++]?.value !== ")")
        throw Error("Missing closing parenthesis.");
      return v;
    }
    if (t.type === "num") return Number(t.value);
    if (t.type === "id") {
      if (t.value === "x") return x;
      if (t.value === "pi") return Math.PI;
      if (t.value === "e") return Math.E;
      if (!["sin", "cos", "tan", "sqrt", "abs", "log"].includes(t.value))
        throw Error("Unknown function.");
      if (tokens[i++]?.value !== "(")
        throw Error("Function needs parentheses.");
      const z = add();
      if (tokens[i++]?.value !== ")")
        throw Error("Missing closing parenthesis.");
      return (
        {
          sin: Math.sin,
          cos: Math.cos,
          tan: Math.tan,
          sqrt: Math.sqrt,
          abs: Math.abs,
          log: Math.log10,
        } as Record<string, (n: number) => number>
      )[t.value](z);
    }
    throw Error("Invalid formula.");
  }
  function factor(): number {
    let n = primary();
    if (tokens[i]?.value === "^") {
      i++;
      n = Math.pow(n, factor());
    }
    return n;
  }
  function mul(): number {
    let n = factor();
    while (["*", "/"].includes(tokens[i]?.value)) {
      const op = tokens[i++].value,
        z = factor();
      n = op === "*" ? n * z : n / z;
    }
    return n;
  }
  function add(): number {
    let n = mul();
    while (["+", "-"].includes(tokens[i]?.value)) {
      const op = tokens[i++].value,
        z = mul();
      n = op === "+" ? n + z : n - z;
    }
    return n;
  }
  const result = add();
  if (i !== tokens.length) throw Error("Check the equation syntax.");
  return result;
}
