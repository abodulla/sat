export type Shape = "triangle" | "square";
export type Part = "base" | "height" | "diagonal" | "angle" | "area";
export type GeometryState = {
  shape: Shape;
  base: number;
  height: number;
  part: Part;
  step: number;
  arabic: boolean;
  explored: Shape[];
};
export const startGeometry: GeometryState = {
  shape: "triangle",
  base: 4,
  height: 3,
  part: "diagonal",
  step: 0,
  arabic: false,
  explored: [],
};
export function geometryState(input: unknown): GeometryState | undefined {
  if (!input || typeof input !== "object") return;
  const { shape, base, height, part, step, arabic, explored } =
    input as GeometryState;
  if (
    !["triangle", "square"].includes(shape) ||
    !["base", "height", "diagonal", "angle", "area"].includes(part) ||
    ![base, height].every((v) => Number.isInteger(v) && v >= 1 && v <= 12) ||
    !Number.isInteger(step) ||
    step < 0 ||
    step > 2 ||
    typeof arabic !== "boolean" ||
    !Array.isArray(explored) ||
    explored.length > 2 ||
    !explored.every((s) => s === "square" || s === "triangle")
  )
    return;
  return {
    shape,
    base,
    height,
    part,
    step,
    arabic,
    explored: [...new Set(explored)],
  };
}
export function geometryProof({
  shape,
  base: a,
  height,
  part,
  arabic: ar,
}: GeometryState) {
  const square = shape === "square";
  const b = square ? a : height;
  const sum = a * a + b * b;
  const round = (v: number) => Number(v.toFixed(2));
  const c = round(Math.sqrt(sum)),
    angle = round((Math.atan2(b, a) * 180) / Math.PI);
  const area = (a * b) / (square ? 1 : 2);
  const t = (en: string, arabic: string) => (ar ? arabic : en);
  const proofs = {
    diagonal: [
      t(
        "The diagonal of a rectangle splits it into two congruent right triangles. Use the Pythagorean theorem on either one.",
        "يقسم القطر المستطيل إلى مثلثين قائمين متطابقين. نطبّق نظرية فيثاغورس على أحدهما.",
      ),
      "c² = a² + b²",
      "c² = " + a + "² + " + b + "² = " + sum,
      "c = √" + sum + (Number.isInteger(c) ? " = " : " ≈ ") + c + " cm",
    ],
    area: [
      square
        ? t(
            "In a square grid the number of rows equals the number of unit squares per row.",
            "في كل صف عدد من مربعات الوحدة يساوي طول الضلع، وعدد الصفوف يساوي طول الضلع.",
          )
        : t(
            "Copy the triangle, then turn the copy halfway around the midpoint of the hypotenuse. Together they form a rectangle.",
            "نُدير نسخة من المثلث نصف دورة حول منتصف الوتر. يتكوّن مستطيل من المثلثين.",
          ),
      square ? "A = a²" : "A = ab / 2",
      square ? "A = " + a + "²" : "A = " + a + " × " + b + " / 2",
      "A = " + area + " cm²",
    ],
    angle: [
      t(
        "At the lower right corner of the triangle, the opposite leg is b and the adjacent leg is a.",
        "بالنسبة للزاوية في أسفل يمين المثلث، الضلع المقابل هو b والمجاور هو a.",
      ),
      "tan θ = b / a",
      "θ = tan⁻¹(" + b + " / " + a + ")",
      "θ " + (a === b ? "=" : "≈") + " " + angle + "°",
    ],
    base: [
      t(
        "Subtract the square of the vertical leg. Lengths are positive, so take the positive square root.",
        "نطرح مربع الضلع الرأسي ونأخذ الجذر الموجب لأن الطول موجب.",
      ),
      "a² = c² − b²",
      "a² = " + sum + " − " + b + "²",
      "a = √" + a * a + " = " + a + " cm",
    ],
    height: [
      t(
        "Subtract the square of the base from the square of the hypotenuse.",
        "نطرح مربع القاعدة من مربع الوتر.",
      ),
      "b² = c² − a²",
      "b² = " + sum + " − " + a + "²",
      "b = √" + b * b + " = " + b + " cm",
    ],
  };
  return {
    a,
    b,
    c,
    angle,
    area,
    proof: proofs[part],
    skill: part === "area" ? "area-volume" : "right-triangles-trig",
  };
}
