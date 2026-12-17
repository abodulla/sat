import { hashToken } from "../auth/credentials.ts";
import type {
  ConsentIndexEntry,
  ConsentRecord,
} from "../../domain/consent-links.ts";
import type { KeyValueStore } from "./types.ts";
import { RedisStore } from "./redis.ts";

type Event = "ready" | "changed";
type Listener = () => void;
export type FamilyListeners = Map<string, Set<Listener>>;
const channelFor = (id: string) => "sat-family-v1-" + hashToken(id);

/** A worker can use an event-only Redis connection without migrating a Blob database. */
export function familySignals(
  storage: KeyValueStore,
  listeners: FamilyListeners,
  relay?: RedisStore,
) {
  async function write(
    key: string,
    previous: unknown[],
    next: unknown[],
    parentId: string,
  ) {
    const channel = channelFor(parentId);
    if (storage instanceof RedisStore)
      return storage.compareAndNotify(key, previous, next, channel);
    if (!(await storage.compareAndSet(key, previous, next))) return false;
    listeners.get(channel)?.forEach((notify) => notify());
    if (relay) {
      try {
        await relay.notify(channel);
      } catch {
        // The permission change has committed. Keep it revoked. The secondary
        // read on non-Redis backends also covers interrupted publications.
        console.warn("Family notification delivery failed.");
      }
    }
    return true;
  }

  // File and Blob stores lack atomic pub/sub. Detect changed grants even if
  // a different worker exited after writing. Never load workspace data here.
  async function permissionDigest(parentId: string) {
    const entries = await storage.get<ConsentIndexEntry[]>(
      "consent-requests:v1:parent:" + parentId,
    );
    const grants = await Promise.all(
      (entries ?? []).map(async ({ targetId }) => {
        if (!targetId) return null;
        const list = await storage.get<ConsentRecord[]>(
          "consent-links:v1:parent:" + targetId,
        );
        return list?.find((entry) => entry.actorId === parentId);
      }),
    );
    return hashToken(JSON.stringify(grants));
  }

  async function watch(
    parentId: string,
    signal: AbortSignal,
    send: (event: Event) => void,
  ) {
    if (signal.aborted) return;
    const channel = channelFor(parentId);
    if (storage instanceof RedisStore) {
      for await (const event of storage.subscribe(channel, signal)) {
        if (signal.aborted) return;
        send(event);
      }
      return;
    }
    const local = new AbortController();
    const life = AbortSignal.any([signal, local.signal]);
    const group = listeners.get(channel) ?? new Set<Listener>();
    listeners.set(channel, group);
    const notify = () => {
      if (!life.aborted) {
        send("changed");
      }
    };
    if (!relay) group.add(notify);
    let timer: ReturnType<typeof setTimeout> | undefined;
    let wake: Listener | undefined;
    const stop = () => {
      clearTimeout(timer);
      wake?.();
    };
    life.addEventListener("abort", stop, { once: true });
    const follow = async () => {
      if (!relay) return;
      for await (const event of relay.subscribe(channel, life)) {
        if (life.aborted) return;
        if (event === "ready") send(event);
        else notify();
      }
    };
    const repair = async () => {
      let last = await permissionDigest(parentId);
      if (!relay && !life.aborted) send("ready");
      while (!life.aborted) {
        await new Promise<void>((resolve) => {
          wake = resolve;
          timer = setTimeout(resolve, relay ? 5000 : 500);
        });
        if (life.aborted) break;
        const current = await permissionDigest(parentId);
        if (current !== last) notify();
        last = current;
      }
    };
    try {
      if (relay) await Promise.race([follow(), repair()]);
      else await repair();
    } finally {
      local.abort();
      life.removeEventListener("abort", stop);
      group.delete(notify);
      if (!group.size) listeners.delete(channel);
    }
  }
  return { write, watch };
}
