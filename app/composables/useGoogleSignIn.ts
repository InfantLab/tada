/**
 * Continue with Google.
 *
 * On the website the browser goes to Google and back. In the Android app
 * Google refuses to run inside the app's web view, so the phone's own account
 * picker supplies the proof and we send that to the server.
 */

import { Capacitor } from "@capacitor/core";

export interface GoogleStatus {
  enabled: boolean;
  clientId: string | null;
  pending: { email: string | null; suggestedUsername: string } | null;
  connected: boolean;
  connectedEmail: string | null;
  hasPassword: boolean;
}

export type GoogleResult =
  | "signed_in"
  | "new"
  | "connected"
  | "in_use"
  | "other_connected"
  | "cancelled"
  | "failed"
  | "leaving"; // the browser is on its way to Google

export const GOOGLE_MESSAGES: Record<string, string> = {
  failed: "Google sign-in didn't work. Please try again.",
  in_use: "That Google account is already connected to another Ta-Da! account.",
  other_connected: "A different Google account is already connected.",
};

export function useGoogleSignIn() {
  async function loadStatus(): Promise<GoogleStatus | null> {
    try {
      return await $fetch<GoogleStatus>("/api/auth/google/status");
    } catch {
      return null; // older server, or offline: carry on without the button
    }
  }

  async function continueWithGoogle(
    clientId: string,
    intent: "login" | "connect",
    redirect = "/",
  ): Promise<GoogleResult> {
    if (!Capacitor.isNativePlatform()) {
      const params = new URLSearchParams({ intent, redirect });
      window.location.assign(`/api/auth/google/start?${params}`);
      return "leaving";
    }

    let idToken: string | null = null;
    try {
      const { SocialLogin } = await import("@capgo/capacitor-social-login");
      await SocialLogin.initialize({
        google: {
          webClientId: clientId,
          // We only need to know who it is, not access to their Google data
          skipAuthOnlyAuthorizationAfterSignIn: true,
        },
      });
      const { result } = await SocialLogin.login({
        provider: "google",
        options: {},
      });
      idToken = "idToken" in result ? result.idToken : null;
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      if (/cancel/i.test(message)) return "cancelled";
      console.error("[TADA] Google sign-in failed on the phone:", message);
      return "failed";
    }
    if (!idToken) return "failed";

    try {
      const response = await $fetch<{ result: GoogleResult }>(
        "/api/auth/google/native",
        { method: "POST", body: { idToken, intent } },
      );
      return response.result;
    } catch {
      return "failed";
    }
  }

  return { loadStatus, continueWithGoogle };
}
