import { validScore, validTarget } from "./scores.ts";
import type { AccountRole } from "../roles.ts";

export const methods = {
  practice: "Practice sets",
  lessons: "Short lessons",
  mixed: "Lessons and practice",
};
export const explanations = {
  steps: "Step by step",
  concise: "Key steps only",
  example: "A worked example",
};
export type StudentChoices = {
  sectionGoals?: { rw: number; math: number };
  method?: keyof typeof methods;
  explanation?: keyof typeof explanations;
};
export const schoolGrades = [
  "Grade 8 or below",
  "Grade 9",
  "Grade 10",
  "Grade 11",
  "Grade 12",
  "Graduated",
  "Other",
];
export const countryCodes =
  "AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS XK YE YT ZA ZM ZW".split(
    " ",
  );
export type Focus = "math" | "rw";
export type SignupProfile = {
  grade?: string;
  country?: string;
  focus?: Focus[];
  tutor?: boolean;
};

export type SetupInput = StudentChoices & {
  profile?: SignupProfile;
  organization?: string;
  specialty?: string;
  qualification?: string;
  coordinator?: string;
  documentation?: string;
  preference?: string;
};
export type AccountSetup = SetupInput & {
  role: Exclude<AccountRole, "admin">;
  stage: "ready" | "welcome" | "personalize" | "complete";
  revision: number;
};

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

export function validGoals(
  value: unknown,
  target: number,
): value is NonNullable<StudentChoices["sectionGoals"]> {
  return (
    record(value) &&
    Object.keys(value).length === 2 &&
    typeof value.rw === "number" &&
    typeof value.math === "number" &&
    validScore(value.rw) &&
    validScore(value.math) &&
    validTarget(target) &&
    value.rw + value.math === target
  );
}

// Discard the retired field on read without mutating saved accounts or drafts.
export function currentProfile({ language: _legacy, ...profile }: SignupProfile & { language?: unknown }): SignupProfile {
  return profile;
}

export function sessionSetup(setup: AccountSetup): AccountSetup {
  return setup.profile ? { ...setup, profile: currentProfile(setup.profile) } : setup;
}

export function validSignupProfile(
  value: unknown,
  role: AccountSetup["role"],
): value is SignupProfile {
  if (!record(value)) return false;
  const allowed =
    role === "student"
      ? ["grade", "focus", "country", "language"]
      : role === "instructor"
        ? ["tutor"]
        : [];
  if (Object.keys(value).some((k) => !allowed.includes(k))) return false;
  const { grade, country, focus, tutor } = value;
  return (
    (value.language === undefined || value.language === "en" || value.language === "ar") &&
    (grade === undefined ||
      (typeof grade === "string" && schoolGrades.includes(grade))) &&
    (country === undefined ||
      (typeof country === "string" && countryCodes.includes(country))) &&
    (tutor === undefined || typeof tutor === "boolean") &&
    (focus === undefined ||
      (Array.isArray(focus) &&
        focus.length > 0 &&
        focus.length <= 2 &&
        new Set(focus).size === focus.length &&
        focus.every((f) => f === "math" || f === "rw")))
  );
}

// Role and completion state always come from the server, never from a draft.
export function parseSetup(
  value: unknown,
  role: AccountSetup["role"],
  target?: number,
): AccountSetup | null {
  if (!record(value)) return null;
  const allowed =
    role === "student"
      ? ["sectionGoals", "method", "explanation"]
      : role === "instructor"
        ? ["organization", "specialty", "qualification", "preference"]
        : role === "center"
          ? ["organization", "coordinator", "documentation", "preference"]
          : ["preference"];
  if (Object.keys(value).some((k) => k !== "profile" && !allowed.includes(k)))
    return null;
  const setup: AccountSetup = { role, revision: 0, stage: "welcome" };
  // Clients using the five-step flow supply a profile. Older clients enter
  // the original roadmap directly. Neither flow can grant account access.
  if (value.profile !== undefined) {
    if (!validSignupProfile(value.profile, role)) return null;
    setup.profile = currentProfile(value.profile);
    setup.stage = "ready";
  }
  if (value.sectionGoals !== undefined) {
    if (!target || !validGoals(value.sectionGoals, target)) return null;
    setup.sectionGoals = value.sectionGoals;
  }
  if (value.method !== undefined) {
    if (
      typeof value.method !== "string" ||
      !Object.hasOwn(methods, value.method)
    )
      return null;
    setup.method = value.method as keyof typeof methods;
  }
  if (value.explanation !== undefined) {
    if (
      typeof value.explanation !== "string" ||
      !Object.hasOwn(explanations, value.explanation)
    )
      return null;
    setup.explanation = value.explanation as keyof typeof explanations;
  }
  for (const key of ["organization", "specialty", "qualification", "coordinator", "documentation", "preference"] as const) {
    const text = value[key];
    if (text === undefined) continue;
    if (
      typeof text !== "string" ||
      !text.trim() ||
      text.length > 100 ||
      /[\u0000-\u001f\u007f]/.test(text)
    )
      return null;
    setup[key] = text.trim();
  }
  return setup;
}

export function advanceSetup(
  setup: AccountSetup,
  input: Record<string, unknown>,
): AccountSetup | null {
  if (
    Object.keys(input).length !== 2 ||
    input.expectedRevision !== setup.revision ||
    setup.stage === "complete" ||
    (input.stage !== "complete" &&
      !(setup.stage === "ready" && input.stage === "welcome") &&
      !(
        setup.role === "student" &&
        ((setup.stage === "welcome" && input.stage === "personalize") ||
          (setup.stage === "personalize" && input.stage === "welcome"))
      ))
  )
    return null;
  return { ...setup, stage: input.stage, revision: setup.revision + 1 };
}
