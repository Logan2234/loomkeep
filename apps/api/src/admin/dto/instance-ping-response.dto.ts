/**
 * A self-hosted instance's daily telemetry ping, sent with its update check
 * to the hosted instance: nothing else is ever sent.
 */
export class InstancePingResponseDto {
  /** Latest published version, x.y.z. */
  latestVersion!: string;
}
