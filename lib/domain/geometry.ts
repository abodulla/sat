export const shapes = {
  triangle: "Right triangle",
  square: "Square",
  rectangle: "Rectangle",
  circle: "Circle",
  cube: "Cube",
  cylinder: "Cylinder",
  cone: "Cone",
  sphere: "Sphere",
} as const;
export type Shape = keyof typeof shapes;
export type Part =
  | "base"
  | "height"
  | "diagonal"
  | "angle"
  | "area"
  | "radius"
  | "diameter"
  | "circumference"
  | "volume"
  | "slant"
  | "face";
export const parts: Record<Shape, Partial<Record<Part, string>>> = {
  triangle: {
    base: "Base",
    height: "Height",
    diagonal: "Hypotenuse",
    angle: "Angle",
    area: "Area",
  },
  square: {
    base: "Base",
    height: "Height",
    diagonal: "Diagonal",
    angle: "Angle",
    area: "Area",
  },
  rectangle: {
    base: "Base",
    height: "Height",
    diagonal: "Diagonal",
    angle: "Angle",
    area: "Area",
  },
  circle: {
    radius: "Radius",
    diameter: "Diameter",
    circumference: "Circumference",
    area: "Area",
  },
  cube: {
    base: "Edge",
    face: "Face diagonal",
    diagonal: "Space diagonal",
    area: "Surface area",
    volume: "Volume",
  },
  cylinder: {
    radius: "Radius",
    height: "Height",
    area: "Surface area",
    volume: "Volume",
  },
  cone: {
    radius: "Radius",
    height: "Height",
    slant: "Slant height",
    angle: "Half-angle",
    area: "Surface area",
    volume: "Volume",
  },
  sphere: {
    radius: "Radius",
    diameter: "Diameter",
    area: "Surface area",
    volume: "Volume",
  },
};
export type Camera = { yaw: number; pitch: number; zoom: number };
export const defaultCamera: Camera = { yaw: 32, pitch: 22, zoom: 100 };
export type GeometryState = {
  shape: Shape;
  base: number;
  height: number;
  part: Part;
  step: number;
  explored: Shape[];
  camera?: Camera;
};
export const startGeometry: GeometryState = {
  shape: "triangle",
  base: 4,
  height: 3,
  part: "diagonal",
  step: 0,
  explored: [],
};
const validShape = (s: Shape) =>
  typeof s === "string" && Object.hasOwn(shapes, s);
const bounded = (n: number, min: number, max: number) =>
  Number.isInteger(n) && n >= min && n <= max;
export function geometryState(input: unknown): GeometryState | undefined {
  if (!input || typeof input !== "object") return;
  const { shape, base, height, part, step, explored, camera } =
    input as GeometryState;
  if (
    !validShape(shape) ||
    typeof part !== "string" ||
    !Object.hasOwn(parts[shape], part) ||
    ![base, height].every((v) => bounded(v, 1, 12)) ||
    !bounded(step, 0, 2) ||
    !Array.isArray(explored) ||
    explored.length > Object.keys(shapes).length ||
    !explored.every(validShape)
  )
    return;
  return {
    shape,
    base,
    height,
    part,
    step,
    explored: [...new Set(explored)],
    ...(camera &&
    bounded(camera.yaw, -180, 180) &&
    bounded(camera.pitch, -90, 90) &&
    bounded(camera.zoom, 60, 160)
      ? { camera: { yaw: camera.yaw, pitch: camera.pitch, zoom: camera.zoom } }
      : {}),
  };
}

const round = (x: number) => Number(x.toFixed(2));
function result(symbol: string, value: number, unit = "cm") {
  return (
    symbol +
    (Number.isInteger(value) ? " = " : " ≈ ") +
    round(value) +
    (unit === "°" ? "" : " ") +
    unit
  );
}
export function geometryProof({ shape, base: a, height, part }: GeometryState) {
  const b = shape === "square" || shape === "cube" ? a : height;
  const sum = a * a + b * b;
  const pi = Math.PI;
  const disk = pi * a * a;
  const angle =
    ((shape === "cone" ? Math.atan2(a, b) : Math.atan2(b, a)) * 180) / pi;
  const diagonal = shape === "cube" ? a * Math.sqrt(3) : Math.sqrt(sum);
  const slant = Math.sqrt(sum);
  const measures = {
    triangle: [(a * b) / 2, 0],
    square: [a * a, 0],
    rectangle: [a * b, 0],
    circle: [disk, 0],
    cube: [6 * a * a, a ** 3],
    cylinder: [2 * (disk + pi * a * b), disk * b],
    cone: [disk + pi * a * slant, (disk * b) / 3],
    sphere: [4 * disk, (4 * disk * a) / 3],
  };
  const [area, volume] = measures[shape];
  const areas: Record<Shape, string[]> = {
    triangle: [
      "Turn a second copy through a half-turn about the midpoint of the hypotenuse. The two triangles fill a rectangle.",
      "A = ab / 2",
      "A = " + a + " × " + b + " / 2",
    ],
    square: [
      "In a square grid the number of rows equals the number of unit squares per row.",
      "A = a²",
      "A = " + a + "²",
    ],
    rectangle: [
      "Each row has a unit squares. Stack b equal rows.",
      "A = ab",
      "A = " + a + " × " + b,
    ],
    circle: [
      "Cut the disk into equal sectors. Alternating their directions makes a shape approaching a rectangle of height r and width half the circumference.",
      "A = (2πr / 2) × r",
      "A = π × " + a + "²",
    ],
    cube: [
      "A cube unfolds into six matching squares. Count each face once.",
      "A = 6a²",
      "A = 6 × " + a + "²",
    ],
    cylinder: [
      "The side unrolls into a rectangle of width 2πr and height h. Add the two circular bases.",
      "A = 2πrh + 2πr²",
      "A = 2π × " + a + " × (" + b + " + " + a + ")",
    ],
    cone: [
      "The curved surface unfolds into a sector of radius ℓ and arc length 2πr. Its area is πrℓ. Add the base disk.",
      "A = πr² + πr√(r² + h²)",
      "A = π × " + a + " × (" + a + " + √" + sum + ")",
    ],
    sphere: [
      "Each thin horizontal band has the same limiting area as a band on the surrounding cylinder. Sum across the full diameter.",
      "A = 2πr × 2r",
      "A = 4π × " + a + "²",
    ],
  };
  const volumes: Partial<Record<Shape, string[]>> = {
    cube: ["Stack a layers of a² unit cubes.", "V = a² × a", "V = " + a + "³"],
    cylinder: [
      "Every horizontal slice has the same circular area. Multiply that area by the height.",
      "V = πr²h",
      "V = π × " + a + "² × " + b,
    ],
    cone: [
      "At a fraction t of the height from the tip, the slice radius is tr. Its area scales by t², whose average from 0 to 1 is ⅓.",
      "V = πr²h / 3",
      "V = π × " + a + "² × " + b + " / 3",
    ],
    sphere: [
      "At height y above the center the slice area is π(r² − y²). This equals a cylinder slice minus a cone slice. Double the hemisphere volume.",
      "V = 2(πr³ − πr³ / 3)",
      "V = 4π × " + a + "³ / 3",
    ],
  };
  const proofs: Record<Part, string[]> = {
    area: [...areas[shape], result("A", area, "cm²")],
    volume: [...(volumes[shape] ?? []), result("V", volume, "cm³")],
    base:
      shape === "cube"
        ? [
            "All twelve edges have the same length. Take the positive cube root of the volume.",
            "a = ∛V",
            "a = ∛" + volume,
            result("a", a),
          ]
        : [
            "Subtract the squared height from the squared diagonal or hypotenuse. Lengths are positive.",
            "a² = c² − b²",
            "a² = " + sum + " − " + b + "²",
            result("a", a),
          ],
    height:
      shape === "cone" || shape === "cylinder"
        ? [
            "Measure perpendicular to the base. Divide " +
              (shape === "cone" ? "three times " : "") +
              "the volume by the base area.",
            "h = " + (shape === "cone" ? "3" : "") + "V / (πr²)",
            "h = " + a * a * b + "π / (" + a * a + "π)",
            result("h", b),
          ]
        : [
            "Subtract the squared base and take the positive square root.",
            "b² = c² − a²",
            "b² = " + sum + " − " + a + "²",
            result("b", b),
          ],
    angle:
      shape === "cone"
        ? [
            "Bisect the apex angle. In the resulting right triangle the radius is opposite the half-angle.",
            "tan θ = r / h",
            "θ = arctan(" + a + " / " + b + ")",
            result("θ", angle, "°"),
          ]
        : [
            "Measure the angle from the base to the diagonal or hypotenuse. The opposite side is b and the adjacent side is a.",
            "tan θ = b / a",
            "θ = arctan(" + b + " / " + a + ")",
            result("θ", angle, "°"),
          ],
    face: [
      "Split a square face into two right triangles.",
      "f² = a² + a²",
      "f = √" + 2 * a * a,
      result("f", a * Math.SQRT2),
    ],
    diagonal:
      shape === "cube"
        ? [
            "A face diagonal and an edge perpendicular to that face form a right triangle through the cube.",
            "d² = (a√2)² + a²",
            "d = √" + 3 * a * a,
            result("d", diagonal),
          ]
        : [
            "Use the Pythagorean theorem on the two perpendicular sides.",
            "c² = a² + b²",
            "c² = " + a + "² + " + b + "² = " + sum,
            result("c", slant),
          ],
    slant: [
      "From tip to rim, the slant height is the hypotenuse of a right triangle.",
      "ℓ² = r² + h²",
      "ℓ = √" + sum,
      result("ℓ", slant),
    ],
    radius: [
      "The radius goes from the center to the rim. Two opposite radii span the diameter.",
      "r = d / 2",
      "r = " + 2 * a + " / 2",
      result("r", a),
    ],
    diameter: [
      "A diameter passes through the center and joins two opposite points.",
      "d = 2r",
      "d = 2 × " + a,
      result("d", 2 * a),
    ],
    circumference: [
      "The ratio of a circle’s circumference to its diameter is π.",
      "C = πd",
      "C = 2π × " + a,
      result("C", 2 * pi * a),
    ],
  };
  const skill =
    shape === "circle"
      ? "circles"
      : part === "area" ||
          part === "volume" ||
          (parts[shape].volume &&
            !["face", "diagonal", "angle", "slant"].includes(part))
        ? "area-volume"
        : "right-triangles-trig";
  return {
    a,
    b,
    c: round(diagonal),
    angle: round(angle),
    area: round(area),
    volume: round(volume),
    proof: proofs[part],
    skill,
  };
}
