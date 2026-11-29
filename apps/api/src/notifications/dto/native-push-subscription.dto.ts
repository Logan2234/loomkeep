import { IsBoolean, IsOptional, Matches } from "class-validator";

/** The Android app's Firebase Cloud Messaging registration token. */
export class NativePushSubscriptionDto {
  // FCM registration tokens are opaque URL-safe strings; this only keeps
  // anything else out, the token never reaches a URL.
  @Matches(/^[\w:-]{20,4096}$/)
  token!: string;

  /** The installed APK draws its notifications itself, with buttons (MOB-17). */
  @IsOptional()
  @IsBoolean()
  actions?: boolean;
}
