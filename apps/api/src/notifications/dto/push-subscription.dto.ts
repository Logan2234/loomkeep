import { Type } from "class-transformer";
import { IsString, MaxLength, ValidateNested } from "class-validator";
import { IsPushEndpoint } from "../push-endpoint.validator";

class PushKeysDto {
  @IsString()
  p256dh!: string;

  @IsString()
  auth!: string;
}

/** Web Push subscription payload, as returned by PushManager.subscribe(). */
export class PushSubscriptionDto {
  // Restricted to known browser push service hosts (see IsPushEndpoint) —
  // otherwise this string reaches webpush.sendNotification() as-is
  // (PushService.sendToUserDetailed), letting an authenticated user make the
  // API server POST to an arbitrary URL.
  @IsPushEndpoint()
  @MaxLength(2048)
  endpoint!: string;

  @ValidateNested()
  @Type(() => PushKeysDto)
  keys!: PushKeysDto;
}
