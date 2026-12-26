import "server-only";
import type { Ledger } from "../domain/academic-review";
import { kvGet } from "./storage";

export const ledgerKey = (id: string) => "academic-ledger:v1:" + id;
export async function personalChanges(id: string) {
  return (await kvGet<Ledger>(ledgerKey(id)))?.corrections ?? [];
}
