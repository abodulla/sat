import type { ConceptLesson } from "../domain/concepts.ts";

/** Worked examples and formative checks authored for SAT Studio Phase 3. */
export const phase3Lessons = [
  {
    id: "sat-text-structure-purpose",
    section: "rw",
    category: "Craft & Structure",
    skill: "text-structure-purpose",
    title: "Function of a sentence",
    summary: "Identify the work a sentence does for the surrounding text.",
    rule: "Name the sentence's role using an action verb such as illustrates, qualifies, or contrasts. Then check that the role explains how it fits with the surrounding sentences.",
    example:
      "“A new walking path promised shorter trips. Flooding delayed its opening.” The second sentence qualifies the promised benefit by introducing a setback.",
    tips: ["Describe the relationship before reading the options."],
    checks: [
      {
        prompt:
          "A paragraph claims a pulley reduces effort, then describes a demonstration using a heavy bag. What is the demonstration's role?",
        options: [
          "It illustrates the claim.",
          "It changes the subject.",
          "It identifies an unrelated failure.",
          "It repeats the claim without detail.",
        ],
        correct: 0,
        explanation:
          "A specific case shows how the general claim applies to a practical task.",
      },
      {
        prompt:
          "A paragraph presents a theory, then lists a measurement the theory cannot explain. What does the measurement do?",
        options: [
          "It proves every part of the theory.",
          "It provides the theory's publication date.",
          "It states the theory in different words.",
          "It challenges the theory's completeness.",
        ],
        correct: 3,
        explanation:
          "The measurement is counterevidence. It narrows what the theory can account for.",
      },
    ],
  },
  {
    id: "sat-cross-text",
    section: "rw",
    category: "Craft & Structure",
    skill: "cross-text",
    title: "Comparing two texts",
    summary: "Compare the claims each author actually makes.",
    rule: "Write a brief claim for each text. Identify their common ground, then compare any difference in cause, scope, evidence, or emphasis.",
    example:
      "One writer praises market stalls for serving walkers; another praises them for renting cheaply. Both support stalls while citing different benefits.",
    tips: [
      "A difference in emphasis does not imply disagreement about every issue.",
    ],
    checks: [
      {
        prompt:
          "Text 1 favors two entrances to reduce queues. Text 2 favors two entrances to improve emergency access. What is shared?",
        options: [
          "Concern about the same risk",
          "Support for two entrances",
          "Support for one extra exit only",
          "A claim that queues are dangerous",
        ],
        correct: 1,
        explanation:
          "Both recommend the same design. Their reasons, queue reduction and safe access, differ.",
      },
      {
        prompt:
          "Text 1 concludes that a policy worked in all schools. Text 2 notes that the evaluation observed only schools in one city. How does Text 2 qualify the claim?",
        options: [
          "The evidence supports a narrower geographic scope.",
          "The policy necessarily failed.",
          "No school was observed.",
          "The policy was identical in all cities.",
        ],
        correct: 0,
        explanation:
          "The observed schools can support a local finding, but the sample does not show that the result holds everywhere.",
      },
    ],
  },
  {
    id: "sat-central-ideas",
    section: "rw",
    category: "Information & Ideas",
    skill: "central-ideas",
    title: "Finding the central idea",
    summary: "Summarize the passage at the right level of detail.",
    rule: "Identify the topic and the most important claim about it. Check whether your summary accounts for several sentences rather than one striking detail.",
    example:
      "A club collects surplus cloth, trains volunteers to mend clothes, and returns repaired garments. The central idea is that the club extends the useful life of clothes through volunteer repairs.",
    tips: [
      "Avoid a broad claim that the passage only supports in one context.",
    ],
    checks: [
      {
        prompt:
          "A paragraph explains how a town turns fallen branches into mulch for its gardens. What best states the main idea?",
        options: [
          "Gardens need sunlight.",
          "The town bans all branch collection.",
          "The town reuses branches as a garden resource.",
          "The town imports most garden supplies.",
        ],
        correct: 2,
        explanation:
          "The process described connects branches, mulch, and gardens. The other choices introduce claims the paragraph does not make.",
      },
      {
        prompt:
          "A text describes a shop using reusable crates to reduce packaging waste, then reports that customers return most of them. What is its main idea?",
        options: [
          "The shop's only goal is to sell crates.",
          "A crate-return system helps the shop reduce disposable packaging.",
          "Customers refuse to return boxes.",
          "The shop changes its opening hours.",
        ],
        correct: 1,
        explanation:
          "The descriptions of reuse and returns support the same system-level claim.",
      },
    ],
  },
  {
    id: "sat-inferences",
    section: "rw",
    category: "Information & Ideas",
    skill: "inferences",
    title: "Making supported inferences",
    summary: "Use evidence to reach a conclusion the text supports.",
    rule: "Separate what the passage states from what it leaves open. A sound inference follows from specific evidence and avoids unnecessary claims about motives or certainty.",
    example:
      "Identical lamps received different shades. The wider shade illuminated more of the table. The shade design can help explain the difference in coverage.",
    tips: ["Test whether the inference needs extra assumptions."],
    checks: [
      {
        prompt:
          "A reading room is busiest immediately after classes end. What is reasonable to infer?",
        options: [
          "Every visitor studies for an exam.",
          "The room is empty all morning.",
          "The room closes before classes end.",
          "Class schedules may affect room use.",
        ],
        correct: 3,
        explanation:
          "The timing supports the possibility that class schedules influence demand. It does not establish the purpose of each visit.",
      },
      {
        prompt:
          "A team predicted that a new cover would keep a bucket dry. Only the uncovered bucket collected rain. Which statement is supported?",
        options: [
          "The cover will resist every storm.",
          "Rain fell only on one side of a town.",
          "The cover prevented water from collecting under the recorded conditions.",
          "The buckets were designed for warm weather.",
        ],
        correct: 2,
        explanation:
          "The paired result supports the cover's effect in the trial. The evidence does not establish performance in all conditions.",
      },
    ],
  },
  {
    id: "sat-quantitative-evidence",
    section: "rw",
    category: "Information & Ideas",
    skill: "quantitative-evidence",
    title: "Using numbers as reading evidence",
    summary: "Choose data that directly support a claim.",
    rule: "Identify the relevant rows, periods, groups, and units. For rates, divide each count by its own base before comparing.",
    example:
      "18 of 30 visitors returned to Site A, and 20 of 50 returned to Site B. A has the higher rate because 60% exceeds 40%.",
    tips: ["Check the denominator before relying on a larger count."],
    checks: [
      {
        prompt:
          "Morning checkouts were 36, and afternoon checkouts were 54. Which claim is supported?",
        options: [
          "The afternoon had 18 more checkouts.",
          "The morning had twice the checkouts.",
          "The total was 54.",
          "The periods had equal counts.",
        ],
        correct: 0,
        explanation:
          "Subtract 36 from 54 to get the difference of 18. The combined count is 90.",
      },
      {
        prompt:
          "Lake A had 12 successes in 20 trials. Lake B had 15 in 30. Which statement compares the rates?",
        options: [
          "Lake B had the higher success rate.",
          "Both rates were 60%.",
          "The rates cannot be calculated.",
          "Lake A had the higher success rate.",
        ],
        correct: 3,
        explanation:
          "Lake A's rate is 12/20 = 60%. Lake B's is 15/30 = 50%. The larger raw count at Lake B uses a larger base.",
      },
    ],
  },
  {
    id: "sat-rhetorical-synthesis",
    section: "rw",
    category: "Expression of Ideas",
    skill: "rhetorical-synthesis",
    title: "Selecting notes for a writing goal",
    summary: "Choose the facts the writing goal requires.",
    rule: "Read the requested goal first. A comparison needs both subjects, a purpose statement explains what an action achieves, and an introduction supplies context a new reader needs.",
    example:
      "Notes say a frame clips together and uses no glue. To emphasize ease of assembly, explain that the pieces click into place without adhesive.",
    tips: ["An accurate fact can still be irrelevant to the requested goal."],
    checks: [
      {
        prompt:
          "Notes: Room A has 40 seats. Room B has 65. Both have a screen. Which statement compares capacity?",
        options: [
          "Both rooms have screens.",
          "Room B seats 25 more people than Room A.",
          "Room A has a screen.",
          "Room B can host events.",
        ],
        correct: 1,
        explanation:
          "Subtract 40 from 65. The correct choice compares the two capacities instead of focusing on equipment.",
      },
      {
        prompt:
          "Notes: A roof drain directs rain to a collection tank. The tank is blue. Which statement explains the purpose of the drain?",
        options: [
          "The drain channels rain into the tank for collection.",
          "The tank is blue.",
          "The tank has a drain nearby.",
          "The system includes a blue component.",
        ],
        correct: 0,
        explanation:
          "Purpose concerns what the drain does. Its role is to move rain to a place it can be collected.",
      },
    ],
  },
  {
    id: "sat-linear-functions",
    section: "math",
    category: "Algebra",
    skill: "linear-functions",
    title: "Interpreting linear functions",
    summary: "Connect slope and intercept to the situation.",
    rule: "In y = mx + b, m measures change in output per unit of input. The intercept b gives the output at x = 0 if that input has meaning in context.",
    example:
      "For C(h) = 14 + 6h, 14 is the starting fee and 6 is the cost for each additional hour.",
    tips: ["Name the units of the rate and the starting value."],
    checks: [
      {
        prompt:
          "A planter's water volume is V(t) = 42 − 3t liters after t minutes. How fast is the volume decreasing?",
        options: [
          "42 liters per minute",
          "3 minutes per liter",
          "3 liters per minute",
          "39 liters per minute",
        ],
        correct: 2,
        explanation:
          "The coefficient of t is −3 liters per minute, so the decrease is 3 liters each minute.",
      },
      {
        prompt: "A line has f(2) = 9 and f(4) = 15. What is f(0)?",
        options: ["6", "3", "9", "12"],
        correct: 1,
        explanation:
          "The slope is (15 − 9)/2 = 3. From x = 2, move back two units and subtract 6 from 9 to get 3.",
      },
    ],
  },
  {
    id: "sat-linear-inequalities",
    section: "math",
    category: "Algebra",
    skill: "linear-inequalities",
    title: "Solving and interpreting inequalities",
    summary:
      "Translate constraints and check which boundary values are allowed.",
    rule: "“At most” gives ≤, while “at least” gives ≥. Reverse the direction when dividing or multiplying by a negative number. For counts, test the neighboring whole values.",
    example:
      "A 25-dollar budget includes a 6-dollar fee and items costing 4 dollars. From 6 + 4x ≤ 25, x ≤ 4.75, so the maximum is four items.",
    tips: [
      "Test the proposed maximum and the next integer in the original constraint.",
    ],
    checks: [
      {
        prompt: "Which inequality is equivalent to −2x ≤ 10?",
        options: ["x ≤ −5", "x ≥ 5", "x ≤ 5", "x ≥ −5"],
        correct: 3,
        explanation:
          "Dividing both sides by −2 reverses the inequality and gives x ≥ −5.",
      },
      {
        prompt:
          "A bag can hold at most 34 kilograms. It already contains 10 kilograms. Each parcel weighs 7 kilograms. What is the most parcels it can hold?",
        options: ["4", "5", "3", "6"],
        correct: 2,
        explanation:
          "Three parcels bring the total to 31 kilograms. Four bring it to 38, which exceeds the limit.",
      },
    ],
  },
  {
    id: "sat-equivalent-expressions",
    section: "math",
    category: "Advanced Math",
    skill: "equivalent-expressions",
    title: "Rewriting equivalent expressions",
    summary: "Use factoring and identities while respecting restrictions.",
    rule: "Expand, factor, or cancel factors to expose structure. In rational expressions, record the values excluded by the original denominator and keep those exclusions after simplification.",
    example:
      "(r² − 25)/(r − 5) simplifies to r + 5 for r ≠ 5. The canceled factor does not make the original expression defined at 5.",
    tips: ["Cancel whole factors instead of individual terms in a sum."],
    checks: [
      {
        prompt: "For t ≠ −4, which expression equals (t² − 16)/(t + 4)?",
        options: ["t − 4", "t + 4", "t² + 4", "t − 16"],
        correct: 0,
        explanation:
          "Factor the numerator as (t − 4)(t + 4). Cancel the nonzero common factor t + 4.",
      },
      {
        prompt: "Which expression equals 12z² + 18z?",
        options: ["6(2z + 3)", "6z(2z − 3)", "3z(4z + 18)", "6z(2z + 3)"],
        correct: 3,
        explanation:
          "The common factor 6z leaves 2z and 3. Multiplying them back gives 12z² and 18z.",
      },
    ],
  },
  {
    id: "sat-ratios-rates",
    section: "math",
    category: "Problem Solving & Data Analysis",
    skill: "ratios-rates",
    title: "Ratios, rates, and conversions",
    summary: "Use consistent units when comparing quantities.",
    rule: "Set up a ratio with its units or labels. For a unit rate, divide by the base quantity. Convert units by multiplying by a fraction equal to one.",
    example:
      "Five pages use 15 milliliters of ink, or 3 milliliters per page. At the same rate, 12 pages use 36 milliliters.",
    tips: ["Write units at each step so inversions are visible."],
    checks: [
      {
        prompt:
          "A cyclist rides 42 kilometers in 3 hours at a constant speed. What is the speed?",
        options: [
          "39 kilometers per hour",
          "14 kilometers per hour",
          "126 kilometers per hour",
          "1/14 kilometer per hour",
        ],
        correct: 1,
        explanation:
          "Distance divided by time gives 42/3 = 14 kilometers per hour.",
      },
      {
        prompt:
          "A workbench is 1.8 meters long. How long is it in centimeters?",
        options: ["180", "18", "0.018", "1,800"],
        correct: 0,
        explanation:
          "Multiply by 100 centimeters per meter. The meters cancel and 1.8 × 100 = 180.",
      },
    ],
  },
  {
    id: "sat-one-variable-data",
    section: "math",
    category: "Problem Solving & Data Analysis",
    skill: "one-variable-data",
    title: "Center and spread",
    summary:
      "Identify which statistic answers the question about a distribution.",
    rule: "The mean balances the sum, the median uses ordered position, and the range is largest minus smallest. A single extreme value can move the mean more than the median.",
    example:
      "For 2, 3, 4, 5, 21, the median is 4 and the mean is 7. The large value 21 pulls the mean upward.",
    tips: ["Sort the data before finding the median."],
    checks: [
      {
        prompt: "What is the median of 4, 11, 7, and 6?",
        options: ["7", "8.5", "6.5", "7.5"],
        correct: 2,
        explanation:
          "Sort to obtain 4, 6, 7, 11. The median is the average of the two middle values, (6 + 7)/2 = 6.5.",
      },
      {
        prompt:
          "The values in a data set run from 12 through 31. What is the range?",
        options: ["12", "19", "31", "43"],
        correct: 1,
        explanation:
          "Range compares the endpoints. Subtract 12 from 31 to get 19.",
      },
    ],
  },
  {
    id: "sat-two-variable-data",
    section: "math",
    category: "Problem Solving & Data Analysis",
    skill: "two-variable-data",
    title: "Models and residuals",
    summary: "Interpret predictions and differences in data.",
    rule: "A model predicts an output at each input. A residual is observed minus predicted. A constant additive step supports a linear model; a constant factor supports an exponential one.",
    example:
      "If a model predicts 35 orders and the actual count is 31, the residual is −4. The negative sign shows the model overpredicted.",
    tips: ["Keep the residual sign connected to the original context."],
    checks: [
      {
        prompt:
          "A model predicts y = 4x + 3. At x = 5, the observed value is 29. What is the residual?",
        options: ["−6", "23", "29", "6"],
        correct: 3,
        explanation:
          "The model predicts 23. Observed minus predicted is 29 − 23 = 6.",
      },
      {
        prompt:
          "The counts are 50, 75, and 112.5 at equal time intervals. What pattern fits these values?",
        options: [
          "Add 25 each time.",
          "Add 37.5 each time.",
          "Multiply by 1.5 each time.",
          "Multiply by 2 each time.",
        ],
        correct: 2,
        explanation:
          "Both successive ratios equal 1.5. The differences are 25 and 37.5, so they are not constant.",
      },
    ],
  },
  {
    id: "sat-probability",
    section: "math",
    category: "Problem Solving & Data Analysis",
    skill: "probability",
    title: "Conditional probability",
    summary: "Restrict the sample space to the condition.",
    rule: "For P(A given B), count outcomes in both A and B, then divide by all outcomes in B. For equal-likelihood selection, those counts give the desired probability.",
    example:
      "If 8 of 20 art-club members own a camera, the probability of selecting a camera owner among members is 8/20 = 2/5.",
    tips: [
      "Read what the selection is limited to before choosing a denominator.",
    ],
    checks: [
      {
        prompt:
          "Of 30 bus riders, 12 use a pass. If a bus rider is selected at random, what is the probability of selecting a pass holder?",
        options: ["2/5", "3/5", "1/3", "5/2"],
        correct: 0,
        explanation:
          "Divide the 12 pass holders by the 30 bus riders and reduce 12/30 to 2/5.",
      },
      {
        prompt:
          "A bag holds 2 green and 3 brown beads. Two beads are drawn without replacement. What is the probability both are green?",
        options: ["4/25", "2/5", "1/5", "1/10"],
        correct: 3,
        explanation:
          "The first probability is 2/5. After drawing one green bead, only one of four remains green. The product is 2/5 × 1/4 = 1/10.",
      },
    ],
  },
  {
    id: "sat-inference-margin",
    section: "math",
    category: "Problem Solving & Data Analysis",
    skill: "inference-margin",
    title: "Interpreting sample estimates",
    summary: "Use the margin of error to state what a sample supports.",
    rule: "Write the interval as estimate minus and plus the margin, using percentage points for percentages. Compare claims with the whole interval rather than only the point estimate.",
    example:
      "An estimate of 56% with a margin of 7 percentage points gives 49%–63%. The interval includes values below and above 50%.",
    tips: [
      "Keep percentage points distinct from a percentage of the estimate.",
    ],
    checks: [
      {
        prompt:
          "A survey estimates 34% with a margin of error of 3 percentage points. What is the upper endpoint?",
        options: ["31%", "37%", "34.03%", "35.02%"],
        correct: 1,
        explanation:
          "Add three percentage points directly to 34%, obtaining 37%.",
      },
      {
        prompt:
          "An estimate of 64% has a margin of 4 percentage points. Which value lies outside the reported interval?",
        options: ["69%", "60%", "63%", "68%"],
        correct: 0,
        explanation:
          "The reported interval is 60% through 68%. Of the choices, only 69% is outside.",
      },
    ],
  },
  {
    id: "sat-statistical-claims",
    section: "math",
    category: "Problem Solving & Data Analysis",
    skill: "statistical-claims",
    title: "Sampling, assignment, and causal claims",
    summary: "Match conclusions to the way the study was designed.",
    rule: "A representative sample can support a conclusion about its population. Random assignment helps isolate the effect of a treatment. Observing existing groups alone cannot rule out other explanations.",
    example:
      "Randomly choosing residents for a sleep survey can support population inference. It does not isolate a causal effect of sleep habits if researchers never assigned them.",
    tips: ["Ask separately who was sampled and what was assigned."],
    checks: [
      {
        prompt:
          "Researchers compare scores of students who freely chose whether to study with a group. What does the design support?",
        options: [
          "A proven causal effect of group study.",
          "A guarantee for each student.",
          "An association, without establishing a causal effect.",
          "A causal result because the scores were measured.",
        ],
        correct: 2,
        explanation:
          "Students chose the condition, so differences such as motivation may contribute to the observed association.",
      },
      {
        prompt:
          "A trial randomly assigns volunteers to two training plans. Which is most directly supported by the design?",
        options: [
          "Generalizing to every person without further evidence.",
          "Comparing the plans' effects for the trial participants.",
          "Assuming all volunteers had identical backgrounds.",
          "Predicting the exact effect for each volunteer.",
        ],
        correct: 1,
        explanation:
          "Random assignment supports a causal comparison within the experiment. Volunteers do not automatically represent the wider population.",
      },
    ],
  },
  {
    id: "sat-area-volume",
    section: "math",
    category: "Geometry & Trigonometry",
    skill: "area-volume",
    title: "Area, volume, and scale",
    summary: "Choose the right dimensions and scaling exponent.",
    rule: "Area measures square units and scales with length squared for similar shapes. Volume measures cubic units and scales with length cubed. For prisms and cylinders, use base area times perpendicular height.",
    example:
      "Doubling every dimension of a box multiplies each of the three factors in length × width × height by 2, yielding eight times the volume.",
    tips: ["Track the exponent in both the formula and the units."],
    checks: [
      {
        prompt:
          "A cylinder has base area 20 square centimeters and height 7 centimeters. What is its volume?",
        options: [
          "27 cubic centimeters",
          "20 cubic centimeters",
          "70 cubic centimeters",
          "140 cubic centimeters",
        ],
        correct: 3,
        explanation:
          "Volume is base area times perpendicular height: 20 × 7 = 140 cubic centimeters.",
      },
      {
        prompt:
          "A small triangle and a similar large triangle have side lengths in a 1:3 ratio. The small area is 8. What is the large area?",
        options: ["24", "216", "72", "48"],
        correct: 2,
        explanation:
          "The linear scale factor is 3, so the area scale factor is 3² = 9. Multiply 8 by 9 to get 72.",
      },
    ],
  },
  {
    id: "sat-lines-angles-triangles",
    section: "math",
    category: "Geometry & Trigonometry",
    skill: "lines-angles-triangles",
    title: "Angle relationships and similarity",
    summary: "Use angle totals and match the correct sides.",
    rule: "Interior angles in a triangle sum to 180°. For similar triangles, match vertices before forming ratios. Corresponding sides share one scale factor.",
    example:
      "If sides AB and PQ correspond and PQ/AB = 2, then a side BC of length 7 corresponds to QR of length 14.",
    tips: ["Mark corresponding vertices in the same order."],
    checks: [
      {
        prompt:
          "A triangle has angles of 48° and 74°. What is the third angle?",
        options: ["58°", "62°", "106°", "122°"],
        correct: 0,
        explanation:
          "Subtract the two given angles from 180°: 180 − 48 − 74 = 58°.",
      },
      {
        prompt:
          "Triangles ABC and EFG are similar with vertices in the given order. AB = 9, EF = 15, and BC = 12. What is FG?",
        options: ["18", "16", "27", "20"],
        correct: 3,
        explanation:
          "Side FG corresponds to BC. The scale factor is EF/AB = 15/9 = 5/3, so FG = 12 × 5/3 = 20.",
      },
    ],
  },
  {
    id: "sat-right-triangles-trig",
    section: "math",
    category: "Geometry & Trigonometry",
    skill: "right-triangles-trig",
    title: "Trigonometric ratios",
    summary: "Label sides relative to the angle before choosing a ratio.",
    rule: "For an acute angle in a right triangle, sine uses opposite over hypotenuse, cosine uses adjacent over hypotenuse, and tangent uses opposite over adjacent.",
    example:
      "For a 5–12–13 triangle and the angle opposite the leg of length 5, sin θ = 5/13 and tan θ = 5/12.",
    tips: [
      "The hypotenuse never changes, but the opposite and adjacent legs depend on the angle.",
    ],
    checks: [
      {
        prompt:
          "For an acute angle θ, the opposite leg is 7 and the adjacent leg is 24. What is tan θ?",
        options: ["24/7", "7/24", "7/25", "24/25"],
        correct: 1,
        explanation:
          "Tangent divides the opposite leg by the adjacent leg, so the correct ratio is 7/24.",
      },
      {
        prompt:
          "A ramp has vertical rise 12 and horizontal run 16. What is the sine of the angle it makes with the ground?",
        options: ["3/5", "3/4", "4/5", "4/3"],
        correct: 0,
        explanation:
          "The ramp length is √(12² + 16²) = 20. The vertical rise is opposite the angle, so sine is 12/20 = 3/5.",
      },
    ],
  },
] as const satisfies readonly ConceptLesson[];
