import type { ConfigService } from "@nestjs/config";

/**
 * Whether plans are enforced. Off until the premium offer launches: every
 * account then gets the premium features (docs/adr/0001-open-core-agpl.md).
 * The variable only serves to try the locked screens in development, and goes
 * away at launch, when plans are always enforced.
 */
export function isPremiumEnforced(config: ConfigService): boolean {
  return config.get<string>("PREMIUM_FEATURES_ENABLED") === "true";
}
