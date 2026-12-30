/** GET /api/auth/google/status: what the login and settings screens need */
import { defineEventHandler } from "h3";
import {
  getGoogleAccount,
  getGoogleConfig,
  hasPassword,
  readPending,
  suggestUsername,
} from "~/server/utils/googleAuth";

export default defineEventHandler(async (event) => {
  const config = getGoogleConfig();
  const user = event.context.user;
  const pending = config && !user ? await readPending(event) : null;
  const account = user ? await getGoogleAccount(user.id) : null;

  return {
    enabled: !!config,
    clientId: config?.clientId ?? null, // public: the Android app needs it
    pending: pending
      ? {
          email: pending.email,
          suggestedUsername: await suggestUsername(pending),
        }
      : null,
    connected: !!account,
    connectedEmail: account?.email ?? null,
    hasPassword: user ? await hasPassword(user.id) : false,
  };
});
