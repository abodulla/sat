import type { SatSkill } from "../domain/sat-skills.ts";
export const workshops: {skill:SatSkill; title:string; cards:string[][]}[] = [
  {
    "skill": "linear-functions",
    "title": "Read a slope in context",
    "cards": [
      [
        "The question",
        "A reservoir holds 900 liters. After 6 minutes it holds 750. Water drains at a constant rate."
      ],
      [
        "Change in volume",
        "750 − 900 = −150 liters. Keep the minus sign because the volume fell."
      ],
      [
        "Change per minute",
        "Divide by elapsed time. The slope is −150 ÷ 6 = −25 liters per minute."
      ],
      [
        "Use the starting value",
        "V(t) = 900 − 25t. After ten minutes, 900 − 250 = 650 liters."
      ],
      [
        "Predict before calculating",
        "At what time will 400 liters remain? Pause to solve. Then check that your slope has the right sign."
      ],
      [
        "Check",
        "900 − 25t = 400 gives t = 20. Substituting 20 removes 500 liters, just as expected."
      ]
    ]
  },
  {
    "skill": "percentages",
    "title": "Undo a price change",
    "cards": [
      [
        "The question",
        "A camera sells for $144 after a 20% discount. What price did the store list originally?"
      ],
      [
        "Choose the base",
        "The shop took 20% of the original price. Call that price p."
      ],
      [
        "Build a multiplier",
        "The buyer pays 100% − 20% = 80%. In decimals, 0.80p = 144."
      ],
      [
        "Reverse the operation",
        "Divide by 0.80. The original price was $180. Check that 20% of $180 equals $36."
      ],
      [
        "Try the reverse",
        "A bag costs $66 after a 10% increase. What did it cost before? Pause and choose a multiplier."
      ],
      [
        "Check",
        "The multiplier is 1.10. Dividing 66 by 1.10 gives $60. The increase was $6."
      ]
    ]
  },
  {
    "skill": "linear-systems",
    "title": "Eliminate a variable",
    "cards": [
      [
        "The question",
        "Two small and three large boxes weigh 27 kg. Two small and one large weigh 17 kg. Find both weights."
      ],
      [
        "Label the unknowns",
        "Let s and L be weights in kg. The equations are 2s + 3L = 27 and 2s + L = 17."
      ],
      [
        "Subtract equal quantities",
        "Subtract the second equation from the first. Both 2s terms disappear, leaving 2L = 10."
      ],
      [
        "Substitute",
        "L = 5. Return to 2s + 5 = 17. Subtract five and divide by two to get s = 6."
      ],
      [
        "Test both conditions",
        "Pause. Could a large box weigh 6 kg instead? Find the small weight using the second equation."
      ],
      [
        "Check",
        "With L = 6, s = 5.5. The first total becomes 29, so this pair fails. Only s = 6 and L = 5 meet both conditions."
      ]
    ]
  },
  {
    "skill": "nonlinear-functions",
    "title": "Locate a turning point",
    "cards": [
      [
        "The question",
        "A ball’s height in meters is h(t) = 18 − 2(t − 3)² for 0 ≤ t ≤ 6 seconds. When is it highest?"
      ],
      [
        "Read the sign",
        "A square cannot be negative. Subtracting twice the square keeps the height at or below 18."
      ],
      [
        "Make the square zero",
        "At t = 3, the term (t − 3)² vanishes. The maximum is 18 meters at three seconds."
      ],
      [
        "Compare nearby times",
        "At t = 2 and t = 4 the square is 1. Both heights are 16 meters. The graph is symmetric about t = 3."
      ],
      [
        "Try a minimum",
        "For g(x) = 4(x + 2)² − 9, which input gives the lowest output? Pause and set the square to zero."
      ],
      [
        "Check",
        "x + 2 = 0 gives x = −2. The positive coefficient makes the turning point a minimum of −9."
      ]
    ]
  },
  {
    "skill": "probability",
    "title": "Narrow the sample space",
    "cards": [
      [
        "The question",
        "A choir has 50 singers. Of its 20 seniors, 8 play piano. A senior is picked at random. What is the chance of a pianist?"
      ],
      [
        "Find the condition",
        "Only seniors can be picked. Cover the other 30 singers in your mental table."
      ],
      [
        "Count the intersection",
        "Eight singers are both seniors and pianists. Those eight are the favorable outcomes."
      ],
      [
        "Divide within the group",
        "8 ÷ 20 = 0.4. The chance is 40%. Using 50 below the line would answer a different question."
      ],
      [
        "Change the question",
        "What is the chance a randomly selected choir member is both a senior and a pianist? Pause first."
      ],
      [
        "Check",
        "Now all 50 singers are eligible. Eight out of 50 gives 16%. The numerator stayed the same."
      ]
    ]
  },
  {
    "skill": "boundaries",
    "title": "Join complete thoughts",
    "cards": [
      [
        "The question",
        "The lamps dimmed, the audience fell silent. What should change at the comma?"
      ],
      [
        "Test the left side",
        "The lamps dimmed. A subject and a verb express a complete thought."
      ],
      [
        "Test the right side",
        "The audience fell silent. This also works alone. A comma by itself cannot connect these clauses."
      ],
      [
        "Choose a join",
        "Use a period or a semicolon. Another option is a comma with a conjunction. The lamps dimmed, and the audience fell silent."
      ],
      [
        "Change one word",
        "When the lamps dimmed, the audience fell silent. Pause. Does the comma now work?"
      ],
      [
        "Check",
        "Yes. When makes the first clause dependent. Its comma marks the end of an introductory clause."
      ]
    ]
  },
  {
    "skill": "form-structure-sense",
    "title": "Find the real subject",
    "cards": [
      [
        "The question",
        "The display of vintage cameras attracts visitors. Why does the verb end in s when cameras is plural?"
      ],
      [
        "Identify the action",
        "Ask what attracts visitors. The sentence describes the display as the attraction."
      ],
      [
        "Set aside extra detail",
        "Remove the phrase of vintage cameras. The display attracts visitors. The subject is singular."
      ],
      [
        "Change the head noun",
        "The displays of one camera attract visitors. The plural head noun displays now needs attract."
      ],
      [
        "Try it",
        "Each of the boats ___ a flag. Should the blank contain carry or carries? Pause before checking."
      ],
      [
        "Check",
        "Each is singular. Of the boats adds detail. Each of the boats carries a flag."
      ]
    ]
  },
  {
    "skill": "transitions",
    "title": "Recognize a contrast",
    "cards": [
      [
        "The question",
        "The first prototype was light. ___ it was too fragile for travel. Which relationship connects the ideas?"
      ],
      [
        "Predict the logic",
        "Being light is an advantage for travel. Being fragile is a drawback. Expect a change in direction."
      ],
      [
        "Test a connector",
        "However signals the shift from a benefit to a drawback. Read the two sentences together with that word."
      ],
      [
        "Reject a false cause",
        "Therefore would claim that low weight caused fragility. The text gives no evidence for that link."
      ],
      [
        "Try a new relationship",
        "The casing cracked in transit. ___ the team added padding. Choose between Consequently and Similarly."
      ],
      [
        "Check",
        "Consequently introduces a response to the damage. Similarly would introduce a parallel example."
      ]
    ]
  },
  {
    "skill": "inferences",
    "title": "Respect the evidence",
    "cards": [
      [
        "The question",
        "In one trial, 14 of 20 shaded seedlings survived. Just 8 of 20 unshaded seedlings survived. What can we infer?"
      ],
      [
        "Compare like quantities",
        "Both groups began with 20 plants. Survival was 70% in shade and 40% outside it."
      ],
      [
        "Limit the claim",
        "Survival was higher in the shaded group in this trial. The wording keeps the conclusion tied to the evidence."
      ],
      [
        "Check for overreach",
        "Shade always improves survival goes beyond these plants. We do not know whether water or soil differed."
      ],
      [
        "Try a follow-up",
        "Would recording soil moisture in both groups help assess another explanation? Pause to explain why."
      ],
      [
        "Check",
        "Yes. If the shaded soil was wetter, moisture could matter. A controlled trial can help isolate the effect."
      ]
    ]
  },
  {
    "skill": "words-context",
    "title": "Use a context clue",
    "cards": [
      [
        "The question",
        "The minutes gave a spare account of the debate, recording only the final vote. What does spare mean here?"
      ],
      [
        "Locate the clue",
        "Only the final vote tells us how much information the writer included. The debate itself is missing."
      ],
      [
        "Predict a meaning",
        "A brief account with very little detail fits the clue. Predict the sense before reading the choices."
      ],
      [
        "Check a familiar meaning",
        "A spare key is an extra key. The passage never mentions a second account. Extra has no support here."
      ],
      [
        "Transfer",
        "A spare room held a cot and nothing else. Does spare describe an extra room or sparse furnishings? Which clue favors one reading?"
      ],
      [
        "Check",
        "Nothing else points to sparse furnishings. Use the surrounding evidence to choose the best supported meaning."
      ]
    ]
  }
];

export const guides = [
  {
    title: "Build a reading inference",
    steps: [
      "Underline the observation and circle any limit on time, place or sample. A result in two ponds describes those ponds.",
      "Write the smallest conclusion that explains the observations. If both ponds gained algae after rain, timing is supported. A chemical cause still needs evidence.",
      "Eliminate choices that change the population or turn a possibility into a certainty. Quote the phrase that supports your final choice.",
    ],
  },
  {
    title: "Edit a sentence in two passes",
    steps: [
      "Find each subject and finite verb before reading the answer choices. In “A stack of letters remains,” the stack controls the verb.",
      "Mark each complete clause. Between two complete clauses use a period, a semicolon, or a comma with a coordinating conjunction.",
      "Read the whole sentence again with your correction. If removing an interruption breaks the remaining sentence, check the punctuation in pairs.",
    ],
  },
  {
    title: "Turn a word problem into algebra",
    steps: [
      "Name the unknown and write its units. For a plan charging $8 plus $3 per visit, let v count visits.",
      "Separate the starting amount from the rate. For a $26 bill solve 8 + 3v = 26. Subtract 8 and divide by 3.",
      "Put the answer back into the story. Six visits cost $26. If the prompt asks for the variable charge alone, report $18.",
    ],
  },
  {
    title: "Compare data fairly",
    steps: [
      "Read the axis labels and group sizes. Distinguish totals from proportions before comparing groups.",
      "Convert 12 of 20 and 15 of 30 to 60% and 50%. The smaller count has the larger rate. Their difference is ten percentage points.",
      "Check how the sample was chosen. A voluntary poll can miss less engaged people. Reserve causal claims for a suitable controlled design.",
    ],
  },
  {
    title: "Use a timed module for targeted review",
    steps: [
      "At launch, divide available minutes by question count for a rough pace. A 35-minute Math module gives about 95 seconds per item.",
      "Mark uncertain answers and leave time to revisit them before submitting the module. Check signs, units and what the prompt asks for.",
      "After submission, explain one error without the choices. Practice the exact skill on unseen questions and return for an independent check after 48 hours.",
    ],
  },
];
