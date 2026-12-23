import { retryAtomicUpdate } from "../domain/atomic-update.ts";
import type { KeyValueStore } from "./storage/types.ts";

// Mini exams borrow regular practice items. Their answer keys must remain
// unavailable through the owner's other study tools while the clock can run.
// The workspace can lag a start, be restored, or reference another attempt,
// so the server maintains its own short-lived list, without answers or tokens.
type Reservation = { attempt: string; ids: string[]; until: number };
const key = (owner: string) => "mini-exam-holds:" + owner;

export class MiniExamHolds {
  private readonly store: KeyValueStore;
  constructor(store: KeyValueStore) {
    this.store = store;
  }

  async questions(owner: string) {
    const list = await this.store.get<Reservation[]>(key(owner));
    return new Set(
      (list ?? [])
        .filter((item) => item.until > Date.now())
        .flatMap((item) => item.ids),
    );
  }

  async update(
    owner: string,
    attempt: string,
    reserve?: Omit<Reservation, "attempt">,
  ) {
    const storageKey = key(owner);
    return retryAtomicUpdate<Reservation[], void>(
      () => this.store.get<Reservation[]>(storageKey),
      (previous) => {
        const next = (previous ?? []).filter(
          (item) => item.attempt !== attempt && item.until > Date.now(),
        );
        if (reserve) {
          if (
            next.some((item) => item.ids.some((id) => reserve.ids.includes(id)))
          )
            throw Error(
              "Your mini exam selection changed. Reopen the catalog.",
            );
          next.push({ attempt, ...reserve });
        } else if (!previous || next.length === previous.length) {
          return { result: undefined };
        }
        return { next, result: undefined };
      },
      (previous, next) => {
        const ttl = Math.max(
          1,
          ...next.map((item) => Math.ceil((item.until - Date.now()) / 1000)),
        );
        return previous === null
          ? this.store.setIfAbsent(storageKey, next, ttl)
          : this.store.compareAndSet(storageKey, previous, next, ttl);
      },
    );
  }
}
