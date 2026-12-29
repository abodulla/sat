// Only pass search criteria. The calendar resolves the branch from fresh data.
let intent:
  | {
      account: string;
      branch: string;
      start?: number;
      room?: string;
      until: number;
    }
  | undefined;
export function inspectRooms(
  account: string,
  branch: string,
  start?: number,
  room?: string,
) {
  intent = { account, branch, start, room, until: Date.now() + 15_000 };
}
export function takeRoomIntent(account: string) {
  const target = intent;
  intent = undefined;
  return target && target.account === account && target.until > Date.now()
    ? target
    : undefined;
}
