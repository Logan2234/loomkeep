import type {
  AccountDataOverviewDto,
  AccountDeletionScheduleDto,
  AccountDeletionSummaryDto,
  ChangeEmailDto,
  ChangePasswordDto,
  ConfirmEmailChangeDto,
  CreateApiKeyRequestDto,
  HomeLayoutBody,
  HomePhoneLayoutBody,
  LoginDto,
  LoginMfaChallengeDto,
  LoginSuccessDto,
  MfaVerifyDto,
  ReauthDto,
  RegisterDto,
  ScheduleAccountDeletionDto,
  SetAcquisitionSourceDto,
  UpdateUserDto,
  UpdateUsernameDto,
  UploadAvatarDto,
  UserDto,
  WidgetTokenDto,
} from "#lib/api/generated/contracts.js";
import { goto } from "$app/navigation";
import { disablePush } from "../notifications/push";

import { LEGACY_STORAGE_KEYS } from "#lib/constants/storage-keys.js";
import { browser } from "$app/env";
import type { Domain } from "@loomkeep/shared/enums";
import {
  startAuthentication,
  type PublicKeyCredentialRequestOptionsJSON,
} from "@simplewebauthn/browser";
import { auth } from "../auth/auth.svelte";
import { getLocale, isLocale, setLocale } from "../paraglide/runtime.js";
import { applyUiVersion } from "../shell/ui-version";
import { removeStorage } from "../ui/local-storage";
import { ApiError, LONG_REQUEST_TIMEOUT_MS } from "./core";
import { openJson, typedRequest } from "./generated/typed-request";
import { pageParam } from "./query-params";

/**
 * Restores the session, and reports whether the answer is trustworthy.
 *
 * Returns false when the API never answered (offline, VPS down, 5xx): the
 * session is unknown, not invalid. Only an explicit rejection (401/403)
 * ends the session.
 */
export async function initAuth(): Promise<boolean> {
  if (browser) {
    // Tokens written by previous releases are no longer used after the
    // HttpOnly-cookie migration, so remove the durable XSS-readable copy.
    removeStorage(LEGACY_STORAGE_KEYS.tokens);
  }

  try {
    auth.user = await typedRequest("/users/me");

    // Keep the locale selected on another device. isLocale guards against a
    // stale or foreign value; no reload is needed during startup.
    if (isLocale(auth.user.locale) && auth.user.locale !== getLocale()) {
      setLocale(auth.user.locale, { reload: false });
    }
  } catch (error) {
    const rejected =
      error instanceof ApiError &&
      (error.status === 401 || error.status === 403);

    if (!rejected) return false;

    auth.expire();
    return true;
  }

  await loadAccess();
  return true;
}

/** What this account can see, awaited before a screen renders. */
async function loadAccess(): Promise<void> {
  await Promise.all([loadEntitlement(), loadUiVersion()]);
}

/** Best-effort: on failure the device keeps the version it last showed. */
async function loadUiVersion(): Promise<void> {
  try {
    applyUiVersion((await typedRequest("/feature-flags/mine")).uiV2);
  } catch {
    // See above.
  }
}

/** Best-effort: on failure `isPremium` stays false, the safe default. */
async function loadEntitlement(): Promise<void> {
  try {
    auth.isPremium = (await typedRequest("/users/me/entitlement")).isPremium;
  } catch {
    auth.isPremium = false;
  }
}

export async function register(body: RegisterDto): Promise<void> {
  const result = await typedRequest("/auth/register", {
    method: "POST",
    body: { ...body, locale: getLocale() },
    withAuth: false,
  });
  auth.user = result.user;
  await loadAccess();
}

export const forgotPassword = (email: string): Promise<void> =>
  typedRequest("/auth/forgot-password", {
    method: "POST",
    body: { email },
    withAuth: false,
  });

export const resetPassword = (
  token: string,
  newPassword: string,
): Promise<void> =>
  typedRequest("/auth/reset-password", {
    method: "POST",
    body: { token, newPassword },
    withAuth: false,
  });

export const verifyEmail = (token: string): Promise<void> =>
  typedRequest("/auth/verify-email", {
    method: "POST",
    body: { token },
    withAuth: false,
  });

/** What the sign-up page shows about an invitation link — throws when it can't be redeemed. */
export const previewInvitation = (token: string) =>
  typedRequest("/auth/invitations/preview", {
    method: "POST",
    body: { token },
    withAuth: false,
  });

export const resendVerificationEmail = (): Promise<void> =>
  typedRequest("/auth/verification/resend", {
    method: "POST",
  });

export const unsubscribeNewsletter = (token: string): Promise<void> =>
  typedRequest("/newsletter/unsubscribe", {
    method: "POST",
    body: { token },
    withAuth: false,
  });

export async function login(
  body: LoginDto,
): Promise<LoginMfaChallengeDto | LoginSuccessDto> {
  const result = await typedRequest("/auth/login", {
    method: "POST",
    body,
    withAuth: false,
  });

  if (!result.mfaRequired) {
    auth.user = result.user;
    await loadAccess();
  }

  return result;
}

export async function verifyMfaLogin(body: MfaVerifyDto): Promise<void> {
  const result = await typedRequest("/auth/mfa/verify", {
    method: "POST",
    body,
    withAuth: false,
  });
  auth.user = result.user;
  await loadAccess();
}

export const resendMfaEmailCode = (challengeId: string): Promise<void> =>
  typedRequest("/auth/mfa/resend-email-code", {
    method: "POST",
    body: { challengeId },
    withAuth: false,
  });

export async function verifyWebauthnMfaLogin(
  challengeId: string,
): Promise<void> {
  const { webauthnChallengeId, options } = await typedRequest(
    "/auth/mfa/webauthn/options",
    { method: "POST", body: { challengeId }, withAuth: false },
  );
  const response = await startAuthentication({
    // The API's Swagger reflection can't describe this opaque third-party
    // JSON blob field-by-field, so openapi-typescript widens it to `{}` —
    // the runtime payload is exactly a PublicKeyCredentialRequestOptionsJSON.
    optionsJSON: options as unknown as PublicKeyCredentialRequestOptionsJSON,
  });
  const result = await typedRequest("/auth/mfa/webauthn/verify", {
    method: "POST",
    body: { webauthnChallengeId, response: openJson(response) },
    withAuth: false,
  });
  auth.user = result.user;
  await loadAccess();
}

export async function loginWithPasskey(identifier: string): Promise<void> {
  const { webauthnChallengeId, options } = await typedRequest(
    "/auth/webauthn/login-options",
    { method: "POST", body: { identifier }, withAuth: false },
  );
  const response = await startAuthentication({
    optionsJSON: options as unknown as PublicKeyCredentialRequestOptionsJSON,
  });
  const result = await typedRequest("/auth/webauthn/login-verify", {
    method: "POST",
    body: { webauthnChallengeId, response: openJson(response) },
    withAuth: false,
  });
  auth.user = result.user;
  await loadAccess();
}

export async function updateMe(body: UpdateUserDto): Promise<UserDto> {
  const user = await typedRequest("/users/me", { method: "PATCH", body });
  auth.user = user;
  return user;
}

export async function completeOnboarding(): Promise<UserDto> {
  const user = await typedRequest("/users/me/complete-onboarding", {
    method: "POST",
  });
  auth.user = user;
  return user;
}

export async function setAcquisitionSource(
  body: SetAcquisitionSourceDto,
): Promise<UserDto> {
  const user = await typedRequest("/users/me/acquisition-source", {
    method: "POST",
    body,
  });
  auth.user = user;
  return user;
}

export async function acceptTerms(): Promise<UserDto> {
  const user = await typedRequest("/users/me/accept-terms", {
    method: "POST",
  });
  auth.user = user;
  return user;
}

export async function uploadAvatar(body: UploadAvatarDto): Promise<UserDto> {
  const user = await typedRequest("/users/me/avatar", {
    method: "PATCH",
    body,
  });
  auth.user = user;
  return user;
}

export async function deleteAvatar(): Promise<UserDto> {
  const user = await typedRequest("/users/me/avatar", {
    method: "DELETE",
  });
  auth.user = user;
  return user;
}

export async function saveHomeLayout(body: HomeLayoutBody): Promise<UserDto> {
  const user = await typedRequest("/users/me/home-layout", {
    method: "PUT",
    body,
  });
  auth.user = user;
  return user;
}

/** Back to the default home page, which follows the enabled domains again. */
export async function resetHomeLayout(): Promise<UserDto> {
  const user = await typedRequest("/users/me/home-layout", {
    method: "DELETE",
  });
  auth.user = user;
  return user;
}

export async function saveHomePhoneLayout(
  body: HomePhoneLayoutBody,
): Promise<UserDto> {
  const user = await typedRequest("/users/me/home-layout/phone", {
    method: "PUT",
    body,
  });
  auth.user = user;
  return user;
}

/** Back to the phone's default home, built from the enabled domains. */
export async function resetHomePhoneLayout(): Promise<UserDto> {
  const user = await typedRequest("/users/me/home-layout/phone", {
    method: "DELETE",
  });
  auth.user = user;
  return user;
}

export const changeEmail = (body: ChangeEmailDto): Promise<void> =>
  typedRequest("/users/me/email", { method: "PATCH", body });

export async function confirmEmailChange(
  body: ConfirmEmailChangeDto,
): Promise<UserDto> {
  const user = await typedRequest("/users/me/email/confirm", {
    method: "PATCH",
    body,
  });
  auth.user = user;
  return user;
}

export const changePassword = (body: ChangePasswordDto): Promise<void> =>
  typedRequest("/users/me/password", { method: "PATCH", body });

export const checkUsernameAvailable = (value: string) =>
  typedRequest("/users/me/username-availability", { query: { value } });

export async function updateUsername(
  body: UpdateUsernameDto,
): Promise<UserDto> {
  const user = await typedRequest("/users/me/username", {
    method: "PATCH",
    body,
  });
  auth.user = user;
  return user;
}

export const exportMyData = () =>
  typedRequest("/users/me/export", { timeoutMs: LONG_REQUEST_TIMEOUT_MS });

// Not gated by `enabledDomains` — a hidden domain is still exportable.
export const exportMyDataCsv = (domain: Domain) =>
  typedRequest("/users/me/export.csv", {
    query: { domain },
    timeoutMs: LONG_REQUEST_TIMEOUT_MS,
  });

export const exportForLetterboxd = (withReviews: boolean) =>
  typedRequest("/users/me/export/letterboxd", {
    query: { reviews: String(withReviews) },
    timeoutMs: LONG_REQUEST_TIMEOUT_MS,
  });

export const exportForGoodreads = (withReviews: boolean) =>
  typedRequest("/users/me/export/goodreads", {
    query: { reviews: String(withReviews) },
    timeoutMs: LONG_REQUEST_TIMEOUT_MS,
  });

const _getWidgetToken = (): Promise<WidgetTokenDto> =>
  typedRequest("/users/me/widget-token");

export const getAccountDataOverview = (): Promise<AccountDataOverviewDto> =>
  typedRequest("/users/me/data-overview");

export const getAccountDeletionSummary =
  (): Promise<AccountDeletionSummaryDto> =>
    typedRequest("/users/me/deletion-summary");

export const scheduleAccountDeletion = (
  body: ScheduleAccountDeletionDto,
): Promise<AccountDeletionScheduleDto> =>
  typedRequest("/users/me/deletion", { method: "POST", body });

export const cancelAccountDeletion = (): Promise<void> =>
  typedRequest("/users/me/deletion", { method: "DELETE" });

/** The emailed cancel link: works signed out. */
export const cancelAccountDeletionWithToken = (token: string): Promise<void> =>
  typedRequest("/users/deletion/cancel", {
    method: "POST",
    body: { token },
    withAuth: false,
  });

/** The methods to confirm it's you with, and this session's confirmation. */
export const getReauthStatus = () => typedRequest("/auth/reauth");

export const confirmReauth = (body: ReauthDto) =>
  typedRequest("/auth/reauth", { method: "POST", body });

/** Confirming with a passkey: a challenge, the browser's signature, the check. */
export async function confirmReauthWithPasskey() {
  const { webauthnChallengeId, options } = await typedRequest(
    "/auth/reauth/webauthn-options",
    { method: "POST" },
  );
  const response = await startAuthentication({
    // Same opaque-JSON cast as verifyWebauthnMfaLogin above.
    optionsJSON: options as unknown as PublicKeyCredentialRequestOptionsJSON,
  });
  return confirmReauth({
    method: "webauthn",
    webauthnChallengeId,
    response: openJson(response),
  });
}

export const getSessions = () => typedRequest("/auth/sessions");

export const revokeSession = (id: string): Promise<void> =>
  typedRequest("/auth/sessions/{id}", { method: "DELETE", params: { id } });

export const revokeOtherSessions = (): Promise<void> =>
  typedRequest("/auth/sessions", { method: "DELETE" });

export const getApiKeys = () => typedRequest("/api-keys");

export const getApiKeyQuota = () => typedRequest("/api-keys/quota");

export const createApiKey = (body: CreateApiKeyRequestDto) =>
  typedRequest("/api-keys", { method: "POST", body });

export const revokeAllApiKeys = (): Promise<void> =>
  typedRequest("/api-keys", { method: "DELETE" });

export const revokeApiKey = (id: string): Promise<void> =>
  typedRequest("/api-keys/{id}", { method: "DELETE", params: { id } });

export const getAccountSecurityEvents = (page: number) =>
  typedRequest("/auth/security-events", {
    query: { page: pageParam(page) },
  });

// Long enough for a push service that answers, short enough that a hung one
// never holds the sign-out.
const PUSH_UNSUBSCRIBE_TIMEOUT_MS = 3_000;

async function logout(): Promise<void> {
  // First, while the session still authenticates the API call: a browser
  // left subscribed kept showing this account's notifications to whoever
  // signed in next, and that account couldn't subscribe the same endpoint.
  await Promise.race([
    disablePush().catch(() => undefined),
    new Promise((resolve) => setTimeout(resolve, PUSH_UNSUBSCRIBE_TIMEOUT_MS)),
  ]);
  await typedRequest("/auth/logout", { method: "POST", withAuth: false }).catch(
    () => undefined,
  );

  auth.clear();
}

export async function signOutAndRedirect(): Promise<void> {
  await logout();
  await goto("/login");
}
