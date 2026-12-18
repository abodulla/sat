export type Shape = "triangle" | "square";
export type Part = "base" | "height" | "diagonal" | "angle" | "area";
export type GeometryState = {
  shape: Shape;
  base: number;
  height: number;
  part: Part;
  step: number;
  explored: Shape[];
};
export const startGeometry: GeometryState = {
  shape: "triangle",
  base: 4,
  height: 3,
  part: "diagonal",
  step: 0,
  explored: [],
};
export function geometryState(input: unknown): GeometryState | undefined {
  if (!input || typeof input !== "object") return;
  const { shape, base, height, part, step, explored } = input as GeometryState;
  if (
    !["triangle", "square"].includes(shape) ||
    !["base", "height", "diagonal", "angle", "area"].includes(part) ||
    ![base, height].every((v) => Number.isInteger(v) && v >= 1 && v <= 12) ||
    !Number.isInteger(step) ||
    step < 0 ||
    step > 2 ||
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
    explored: [...new Set(explored)],
  };
}
export function geometryProof({ shape, base: a, height, part }: GeometryState) {
  const square = shape === "square";
  const b = square ? a : height;
  const sum = a * a + b * b;
  const round = (v: number) => Number(v.toFixed(2));
  const c = round(Math.sqrt(sum)),
    angle = round((Math.atan2(b, a) * 180) / Math.PI);
  const area = (a * b) / (square ? 1 : 2);

  const proofs = {
    diagonal: [
      "The diagonal of a rectangle splits it into two congruent right triangles. Use the Pythagorean theorem on either one.",
      "c² = a² + b²",
      "c² = " + a + "² + " + b + "² = " + sum,
      "c = √" + sum + (Number.isInteger(c) ? " = " : " ≈ ") + c + " cm",
    ],
    area: [
      square
        ? "In a square grid the number of rows equals the number of unit squares per row."
        : "Copy the triangle, then turn the copy halfway around the midpoint of the hypotenuse. Together they form a rectangle.",
      square ? "A = a²" : "A = ab / 2",
      square ? "A = " + a + "²" : "A = " + a + " × " + b + " / 2",
      "A = " + area + " cm²",
    ],
    angle: [
      "At the lower right corner of the triangle, the opposite leg is b and the adjacent leg is a.",
      "tan θ = b / a",
      "θ = tan⁻¹(" + b + " / " + a + ")",
      "θ " + (a === b ? "=" : "≈") + " " + angle + "°",
    ],
    base: [
      "Subtract the square of the vertical leg. Lengths are positive, so take the positive square root.",
      "a² = c² − b²",
      "a² = " + sum + " − " + b + "²",
      "a = √" + a * a + " = " + a + " cm",
    ],
    height: [
      "Subtract the square of the base from the square of the hypotenuse.",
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
