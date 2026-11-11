/** Stable server facade. New implementations live under lib/server. */
import "server-only";
export {
  cloudEnabled,
  cloudProvider,
  kvGet,
  kvSet,
  kvSetNX,
  kvDel,
  rateLimited,
  checkStorage,
} from "./server/storage";
export {
  randomId,
  hashToken,
  makePasswordHash,
  checkPassword,
} from "./server/auth/credentials";
export {
  publicAccount,
  ensureAccountRole,
  type Account,
  type PublicAccount,
} from "./server/auth/accounts";
export {
  SESSION_AGE,
  establishSession,
  loggedInAccount,
  dropSession,
} from "./server/auth/sessions";
// Workspace mutations must use revision-checked saveWorkspaceVersioned internally.
export { getWorkspace } from "./server/workspaces";
