import "server-only";
import {
  appearanceFromPreferences,
  appearancePreferencePatch,
} from "../domain/appearance-preferences";
import {
  defaultWorkspaceAppearance,
  parseWorkspaceAppearance,
} from "../domain/workspace-appearance";
import type { EntitlementSnapshot } from "../domain/entitlements";
import type { Account } from "./auth/accounts";
import { entitlements, entitlementActor } from "./entitlements";
import { conflict, invalid } from "./entitlements/policy";

function toAppearance({
  values,
  revision,
}: EntitlementSnapshot["preferences"]) {
  return {
    appearance: appearanceFromPreferences(values, defaultWorkspaceAppearance),
    revision,
  };
}

// Compatibility endpoint for existing student clients. Both API shapes use
// the same filtered record, conditional write and entitlement policy.
export async function workspaceAppearance(account: Account) {
  return toAppearance(
    (await entitlements.snapshot(entitlementActor(account))).preferences,
  );
}

export async function saveWorkspaceAppearance(
  account: Account,
  input: Record<string, unknown>,
) {
  const { expectedRevision } = input;
  if (
    Object.keys(input).length !== 2 ||
    typeof expectedRevision !== "number" ||
    !Number.isSafeInteger(expectedRevision) ||
    expectedRevision < 0
  )
    return invalid("Enter a valid appearance revision.");
  let draft;
  try {
    draft = parseWorkspaceAppearance(input.appearance);
  } catch {
    return invalid("Choose valid workspace appearance settings.");
  }
  const saved = await workspaceAppearance(account);
  const preferences = appearancePreferencePatch(saved.appearance, draft);
  if (!Object.keys(preferences).length) return saved;
  if (expectedRevision !== saved.revision)
    return conflict(
      "Your appearance changed in another tab. Load the saved settings before trying again.",
    );
  return toAppearance(
    await entitlements.savePreferences(entitlementActor(account), {
      expectedRevision,
      preferences,
    }),
  );
}
