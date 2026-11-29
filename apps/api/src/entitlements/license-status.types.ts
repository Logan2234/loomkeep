/**
 * A verified license key, as the licensing module reports it: what
 * EntitlementService reads and Admin › Services shows (LicenseStatusResponseDto).
 */
export interface LicenseStatus {
  /** Who the key was issued to (LicensePayload#licensee). */
  licensee: string;
  /** ISO datetime. */
  expiresAt: string;
  /** Self-host key: every account of the instance is premium. */
  instanceWide: boolean;
  /** Still before `expiresAt`, or within its grace period. */
  current: boolean;
}
