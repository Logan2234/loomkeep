export class PushPublicKeyResponseDto {
  /** VAPID public key; empty when Web Push is off on this instance. */
  publicKey!: string;

  /** Whether this instance can push to the Android app (FCM configured). */
  nativeEnabled!: boolean;
}
