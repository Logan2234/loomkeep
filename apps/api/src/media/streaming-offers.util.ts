import type { Prisma } from "@prisma/client";

/** The streaming services a user has, and the country whose offers count. */
export interface MyServices {
  region: string;
  providerIds: number[];
}

/**
 * Media one of `services` includes in their region: the one rule behind the
 * library's "On my services" filter and the subscriptions bilan, so the two
 * can't disagree. No service at all matches nothing.
 */
export function offeredBy(
  services: MyServices,
  providerIds: number[] = services.providerIds,
): Prisma.MediaItemWhereInput {
  return {
    streamingOffers: {
      some: { region: services.region, providerId: { in: providerIds } },
    },
  };
}
