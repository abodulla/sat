const aiOrder = [
  "heading",
  "focus",
  "studyPlan",
  "score",
  "progress",
  "quickActions",
  "activity",
  "performance",
  "classrooms",
  "classroomResults",
  "recentResults",
] as const;
type Section = (typeof aiOrder)[number];
const dynamicOrder: Section[] = [
  "focus",
  "score",
  "studyPlan",
  "quickActions",
  "progress",
  "activity",
  "performance",
  "classrooms",
  "classroomResults",
  "recentResults",
];

export const sectionId = (key: Section) =>
  key.replace(/[A-Z]/g, (letter) => "-" + letter.toLowerCase());

export function overviewOrder(
  dynamic: boolean,
  layout: "study" | "progress" | "default",
  saved?: string[],
) {
  const standard = dynamic ? dynamicOrder : aiOrder;
  const priority: Section[] =
    layout === "study"
      ? ["studyPlan", "focus", "quickActions"]
      : layout === "progress"
        ? ["score", "progress", "performance"]
        : [];
  const order = [
    ...priority,
    ...standard.filter((key) => !priority.includes(key) && key !== "heading"),
  ];
  const byId = new Map(order.map((key) => [sectionId(key), key]));
  const hidden = new Set(
    saved?.flatMap((id) =>
      id.startsWith("hide-") ? [byId.get(id.slice(5))] : [],
    ),
  );
  const custom = new Set(
    saved?.flatMap((id) => {
      const key = byId.get(id);
      return key ? [key] : [];
    }),
  );
  const cards = [...new Set([...custom, ...order])].filter(
    (key) => !hidden.has(key),
  );
  const visible = cards.length ? cards : order;
  if (!dynamic) visible.unshift("heading");
  return { sections: visible, customized: custom.size > 0 || hidden.size > 0 };
}

// A constrained local lookup for roles without a conversational provider.
// No free text is sent to a service or interpreted as an operation.
export function matchOverviewPrompt(
  text: string,
  prompts: readonly { label: string }[],
) {
  const words = (s: string) => s.toLowerCase().match(/[a-z0-9]+/g) ?? [];
  const query = new Set(words(text));
  let best = -1,
    count = 0;
  prompts.forEach(({ label }, i) => {
    const hits = words(label).filter(
      (word) =>
        word.length > 2 &&
        !/^(how|why|the|what|which|who|for|can|are|and|with|should|does|this)$/.test(
          word,
        ) &&
        (query.has(word) ||
          query.has(word.replace(/s$/, "")) ||
          query.has(word + "s")),
    ).length;
    if (hits > count) {
      count = hits;
      best = i;
    }
  });
  return best;
}
