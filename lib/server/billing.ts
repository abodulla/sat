import "server-only";
import { loggedInAccount } from "./auth/sessions";
import { storage } from "./storage";
import { resolvedAccountRole, type Account } from "./auth/accounts";
import {
  hasApprovedParentConsent,
  listApprovedParentRecipients,
} from "./consent-links";
import { createBillingService } from "./billing/engine";
import { paymobConfiguration } from "./billing/paymob";

/** Provider adapters and existing account/consent rules are composed only on the server. */
export const billing = createBillingService({
  store: storage,
  async currentAdmin(id) {
    const current = await loggedInAccount();
    return current?.id === id && current.role === "admin";
  },
  configuration: () => {
    const configuration = paymobConfiguration(process.env);
    // Allow loopback provider fixtures to verify the legacy payment adapter.
    const approved =
      process.env.SAT_PREPAID_CHECKOUT_APPROVED === "1" ||
      Boolean(configuration.config?.fixtureOrigin);
    return {
      ...configuration,
      checkoutAvailable: approved && configuration.checkoutAvailable,
    };
  },
  async account(id) {
    const account = await storage.get<Account>("user:" + id);
    return account
      ? {
          id: account.id,
          name: account.name,
          email: account.email,
          role: await resolvedAccountRole(account),
        }
      : null;
  },
  approvedGift: hasApprovedParentConsent,
  recipients: listApprovedParentRecipients,
});
