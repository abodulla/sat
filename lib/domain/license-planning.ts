export type FamilyOffer = {
  tier: "Plus" | "Pro";
  days: number;
  firstCents: number;
  additionalCents: number;
};
export type ExistingCoverage = {
  personalUntil?: string;
  sponsoredUntil?: string;
};
export type FamilyScenario = {
  start: string;
  members: ExistingCoverage[];
  offers: FamilyOffer[];
};
export type CenterDemand = { period: string; centerId: string; seats: number };
export type PlanningRecord = {
  revision: number;
  scenario?: FamilyScenario;
  estimates: CenterDemand[];
  audit: { at: string; actor: string; change: string; reason: string }[];
};
export type PlanningView = PlanningRecord & {
  comparisons: ReturnType<typeof compareOffers>;
  periods: { period: string; centers: number; seats: number }[];
};

// Dates are UTC and all coverage ends are exclusive. Each member's existing
// passes are already active on the start date, so their union ends at the later expiry.
export function compareOffers(scenario: FamilyScenario) {
  const start = Date.parse(scenario.start);
  const day = 86400000;
  return scenario.offers.map((offer) => {
    const endsAt = new Date(start + offer.days * day)
      .toISOString()
      .slice(0, 10);
    const overlaps = scenario.members.map((member) => {
      const through = Math.max(
        start,
        Date.parse(member.personalUntil ?? scenario.start),
        Date.parse(member.sponsoredUntil ?? scenario.start),
      );
      return Math.min(offer.days, (through - start) / day);
    });
    const overlapDays = overlaps.reduce((total, value) => total + value, 0);
    return {
      ...offer,
      endsAt,
      totalCents:
        offer.firstCents +
        (scenario.members.length - 1) * offer.additionalCents,
      overlapDays,
      newDays: offer.days * scenario.members.length - overlapDays,
      fullyCovered: overlaps.filter((days) => days === offer.days).length,
    };
  });
}

export function planningView(record: PlanningRecord): PlanningView {
  const groups = new Map<string, Map<string, number>>();
  for (const { period, centerId, seats } of record.estimates) {
    const group = groups.get(period) ?? new Map<string, number>();
    group.set(centerId, seats);
    groups.set(period, group);
  }
  return {
    ...record,
    comparisons: record.scenario ? compareOffers(record.scenario) : [],
    periods: [...groups.keys()].sort().map((period) => {
      const group = groups.get(period)!;
      return {
        period,
        centers: group.size,
        seats: [...group.values()].reduce((a, b) => a + b, 0),
      };
    }),
  };
}
