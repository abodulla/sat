import "server-only";
import { storage, cloudProvider } from "./storage";
import { RedisStore } from "./storage/redis";
import { familySignals, type FamilyListeners } from "./storage/family-signals";

// Next may bundle the subscription and consent handlers separately.
const worker = globalThis as typeof globalThis & {
  satFamilyListeners?: FamilyListeners;
};
const listeners = (worker.satFamilyListeners ??= new Map());
const url = process.env.SAT_FAMILY_EVENTS_REST_URL;
const token = process.env.SAT_FAMILY_EVENTS_REST_TOKEN;
const relay =
  cloudProvider === "private-blob" && url && token
    ? new RedisStore(url, token)
    : undefined;
export const { write: writeFamilyGrant, watch: watchFamily } = familySignals(
  storage,
  listeners,
  relay,
);
