import type {
  ConfirmTotpRequestDto,
  RenameWebauthnCredentialRequestDto,
  RenameWebauthnCredentialResponseDto,
  SetEmailMfaRequestDto,
  SetPasswordlessRequestDto,
  WebauthnRegistrationVerifyResponseDto,
} from "@loomkeep/shared/contracts";
import {
  startRegistration,
  type PublicKeyCredentialCreationOptionsJSON,
} from "@simplewebauthn/browser";
import { auth } from "../auth/auth.svelte";
import { request } from "./core";
import { openJson, typedRequest } from "./generated/typed-request";

export const getMfaStatus = () => typedRequest("/users/me/mfa");

export const setupTotp = () =>
  typedRequest("/users/me/mfa/totp/setup", { method: "POST" });

export async function confirmTotp(body: ConfirmTotpRequestDto) {
  const result = await typedRequest("/users/me/mfa/totp/confirm", {
    method: "POST",
    body,
  });
  if (auth.user) auth.user = { ...auth.user, mfaTotpEnabled: true };
  return result;
}

export async function disableTotp(): Promise<void> {
  await typedRequest("/users/me/mfa/totp/disable", { method: "POST" });
  if (auth.user) auth.user = { ...auth.user, mfaTotpEnabled: false };
}

export async function setEmailMfa(body: SetEmailMfaRequestDto) {
  const result = await typedRequest("/users/me/mfa/email", {
    method: "PATCH",
    body,
  });
  if (auth.user) auth.user = { ...auth.user, mfaEmailEnabled: body.enabled };
  return result;
}

export const regenerateRecoveryCodes = () =>
  typedRequest("/users/me/mfa/recovery-codes/regenerate", { method: "POST" });

/** Runs the full "add a passkey" ceremony: fetch options, prompt the browser, verify. */
export async function registerWebauthnCredential(
  name: string,
): Promise<WebauthnRegistrationVerifyResponseDto> {
  const { webauthnChallengeId, options } = await typedRequest(
    "/users/me/mfa/webauthn/register-options",
    { method: "POST" },
  );
  const response = await startRegistration({
    // Swagger reflects this opaque field as `{}` — see auth.ts's identical cast.
    optionsJSON: options as unknown as PublicKeyCredentialCreationOptionsJSON,
  });
  return typedRequest("/users/me/mfa/webauthn/register-verify", {
    method: "POST",
    body: { webauthnChallengeId, response: openJson(response), name },
  });
}

export const removeWebauthnCredential = (credentialId: string) =>
  typedRequest("/users/me/mfa/webauthn/{credentialId}", {
    method: "DELETE",
    params: { credentialId },
  });

export const setPasswordless = (body: SetPasswordlessRequestDto) =>
  typedRequest("/users/me/mfa/passwordless", { method: "PATCH", body });

// Not through typedRequest: this PATCH is new on the shared route the
// generated client already knows as DELETE-only, and regenerating it needs a
// live API build. Same workaround as getImportHistory/getBlockedUsers.
export const renameWebauthnCredential = (
  credentialId: string,
  body: RenameWebauthnCredentialRequestDto,
) =>
  request<RenameWebauthnCredentialResponseDto>(
    `/users/me/mfa/webauthn/${credentialId}`,
    { method: "PATCH", body },
  );
