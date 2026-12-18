// Compare solution sets exactly. No evaluation of browser-supplied expressions.
function side(s: string) {
  if (!/^[+-]?(?:\d{1,12}x?|x)(?:[+-](?:\d{1,12}x?|x))*$/.test(s)) return;
  let x = BigInt(0),
    constant = BigInt(0);
  for (const term of s.match(/[+-]?[^+-]+/g) ?? []) {
    if (term.endsWith("x"))
      x += BigInt(term.replace(/^([+-]?)x$/, "$11").replace("x", ""));
    else constant += BigInt(term);
  }
  return { x, constant };
}
function equation(line: string) {
  const clean = line
    .replace(/[٠-٩]/g, (n) => String(n.charCodeAt(0) - 1632))
    .replace(/س/g, "x")
    .replace(/−/g, "-")
    .toLowerCase();
  if (/\d\s+\d/.test(clean)) return;
  const parts = clean.replace(/[ \t]/g, "").split("=");
  if (parts.length !== 2) return;
  const left = side(parts[0]),
    right = side(parts[1]);
  if (!left || !right) return;
  const a = left.x - right.x,
    b = right.constant - left.constant;
  return {
    a,
    b,
    kind: a !== BigInt(0) ? "one" : b === BigInt(0) ? "all" : "none",
  };
}
export function firstMistake(work: string) {
  const lines = work.trim().split(/\r?\n/);
  if (work.length > 1200 || lines.length < 2 || lines.length > 16)
    return { status: "format" } as const;
  let previous;
  for (const [i, line] of lines.entries()) {
    const next = equation(line);
    if (!next) return { status: "unsupported", line: i + 1 } as const;
    if (
      previous &&
      (previous.kind !== next.kind ||
        previous.a * next.b !== next.a * previous.b)
    )
      return { status: "changed", line: i + 1 } as const;
    previous = next;
  }
  return { status: "equivalent" } as const;
}
export function explainSteps(work: string, arabic = false) {
  const result = firstMistake(work);
  switch (result.status) {
    case "format":
      return arabic
        ? "اكتب معادلتين إلى ١٦ معادلة، كل واحدة في سطر مستقل."
        : "Enter 2–16 equations, one per line.";
    case "unsupported":
      return arabic
        ? `لم أستطع التحقق من السطر ${result.line}. استخدم س وأعدادًا صحيحة والجمع والطرح فقط.`
        : `I cannot check line ${result.line}. Use integer terms with x, plus and minus only.`;
    case "equivalent":
      return arabic
        ? "جميع الخطوات تحافظ على مجموعة الحلول. تأكد أن المعادلة الأولى تصف المسألة."
        : "Each step preserves the solution set. Check that the first equation models the original problem.";
    case "changed":
      return arabic
        ? `أول تغير في مجموعة الحلول في السطر ${result.line}. قارن بالسطر السابق. هل أجريت العملية نفسها على الطرفين؟ راجع الإشارات.`
        : `Line ${result.line} is the first step that changes the solution set. Compare it with line ${result.line - 1}. Did you apply the same operation to both sides? Check each sign.`;
  }
}
