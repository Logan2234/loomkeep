import { LEGAL_VERSION } from "@loomkeep/shared/catalog";
import {
  AcquisitionSource,
  DigestCadence,
  Domain,
  PrismaClient,
  ProfileAccess,
  ReviewVisibility,
  Role,
  User,
} from "@prisma/client";
import * as bcrypt from "bcryptjs";
import { randomUUID } from "node:crypto";
import { daysAgo, minutesAgo } from "./helpers";

export const DEMO_PASSWORD = "Password123!";

// Same cost factor as AuthService.BCRYPT_ROUNDS (src/auth/auth.service.ts) —
// kept as a literal here since this script runs outside the Nest app.
const BCRYPT_ROUNDS = 12;

const ALL_DOMAINS = [Domain.MEDIA, Domain.BOOKS, Domain.GAMES, Domain.MUSIC];

interface UserSpec {
  username: string;
  email: string;
  displayName: string;
  joinedDaysAgo: number;
  bio?: string;
  access?: ProfileAccess;
  domains?: Domain[];
  role?: Role;
  verified?: boolean;
  birthDate?: string;
  source?: AcquisitionSource;
}

const SPECS = [
  {
    username: "logan",
    email: "logan@example.com",
    displayName: "Logan",
    joinedDaysAgo: 420,
    bio: "Créateur de Loomkeep. Séries, jeux, bouquins — un peu de tout.",
    access: ProfileAccess.PUBLIC,
    domains: ALL_DOMAINS,
    role: Role.ADMIN,
    birthDate: "1990-01-01",
  },
  {
    username: "logan-perso",
    email: "logan.perso@example.com",
    displayName: "Logan (perso)",
    joinedDaysAgo: 400,
    bio: "Compte secondaire.",
    domains: [Domain.MEDIA, Domain.BOOKS],
    birthDate: "1990-01-01",
  },
  {
    username: "alice",
    email: "alice@example.com",
    displayName: "Alice Martin",
    joinedDaysAgo: 380,
    bio: "Fan de séries coréennes et de jeux indés.",
    access: ProfileAccess.PUBLIC,
    domains: ALL_DOMAINS,
    birthDate: "1995-07-20",
    source: AcquisitionSource.FRIEND,
  },
  {
    username: "bob",
    email: "bob@example.com",
    displayName: "Bob Durand",
    joinedDaysAgo: 270,
    domains: [Domain.MEDIA, Domain.GAMES],
    verified: false,
  },
  {
    username: "chloe",
    email: "chloe@example.com",
    displayName: "Chloé Petit",
    joinedDaysAgo: 245,
    access: ProfileAccess.GHOST,
    domains: [Domain.MEDIA, Domain.MUSIC],
  },
  {
    username: "david",
    email: "david@example.com",
    displayName: "David Nguyen",
    joinedDaysAgo: 210,
    bio: "Je finis les jeux à 100 % ou pas du tout.",
    access: ProfileAccess.PUBLIC,
    domains: [Domain.GAMES, Domain.MEDIA],
    source: AcquisitionSource.REDDIT,
  },
  {
    username: "emma",
    email: "emma@example.com",
    displayName: "Emma Leroy",
    joinedDaysAgo: 160,
    bio: "Deux romans en cours, toujours.",
    access: ProfileAccess.PUBLIC,
    domains: [Domain.BOOKS, Domain.MUSIC, Domain.MEDIA],
    source: AcquisitionSource.SELFHOSTED_COMMUNITY,
  },
  {
    username: "farid",
    email: "farid@example.com",
    displayName: "Farid Benali",
    joinedDaysAgo: 120,
    bio: "Cinéma de minuit.",
    access: ProfileAccess.PUBLIC,
    domains: [Domain.MEDIA],
    source: AcquisitionSource.SEARCH_ENGINE,
  },
  {
    username: "julie",
    email: "julie@example.com",
    displayName: "Julie Moreau",
    joinedDaysAgo: 75,
    domains: ALL_DOMAINS,
    source: AcquisitionSource.YOUTUBE,
  },
  {
    username: "hugo",
    email: "hugo@example.com",
    displayName: "Hugo Bernard",
    joinedDaysAgo: 31,
    access: ProfileAccess.PUBLIC,
    domains: [Domain.GAMES, Domain.MUSIC],
    source: AcquisitionSource.DISCORD,
  },
  {
    username: "ines",
    email: "ines@example.com",
    displayName: "Inès Fontaine",
    joinedDaysAgo: 9,
    domains: [Domain.MEDIA, Domain.BOOKS],
    source: AcquisitionSource.FRIEND,
  },
  {
    username: "karim",
    email: "karim@example.com",
    displayName: "Karim Haddad",
    joinedDaysAgo: 2,
    domains: [Domain.MEDIA],
    verified: false,
  },
] as const satisfies readonly UserSpec[];

export type Username = (typeof SPECS)[number]["username"];
export type Users = Record<Username, User>;

export async function seedUsers(prisma: PrismaClient): Promise<Users> {
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, BCRYPT_ROUNDS);
  const users = {} as Users;

  for (const spec of SPECS as readonly (UserSpec & { username: Username })[]) {
    const joinedAt = daysAgo(spec.joinedDaysAgo);
    const isAdmin = spec.role === Role.ADMIN;

    users[spec.username] = await prisma.user.create({
      data: {
        email: spec.email,
        passwordHash,
        displayName: spec.displayName,
        username: spec.username,
        birthDate: spec.birthDate ? new Date(spec.birthDate) : undefined,
        bio: spec.bio,
        emailVerified: spec.verified ?? true,
        profileAccess: spec.access ?? ProfileAccess.PRIVATE,
        role: spec.role ?? Role.USER,
        enabledDomains: [...(spec.domains ?? ALL_DOMAINS)],
        locale: "fr",
        createdAt: joinedAt,
        lastActiveAt: minutesAgo(spec.joinedDaysAgo % 90),
        preferences: {
          create: {
            allowAdultContent: isAdmin,
            notifyEmail: isAdmin ? DigestCadence.DAILY : DigestCadence.DISABLED,
            notifyPush: DigestCadence.DAILY,
            notifyNewsletter: isAdmin,
            defaultReviewVisibility:
              spec.access === ProfileAccess.PUBLIC
                ? ReviewVisibility.PUBLIC
                : ReviewVisibility.FRIENDS,
          },
        },
        mfa: { create: {} },
        urlTokens: isAdmin
          ? { create: { calendarToken: randomUUID() } }
          : undefined,
        onboarding: {
          create: { onboardedAt: joinedAt, acquisitionSource: spec.source },
        },
        // On the current terms: an older version opens the re-acceptance
        // modal over every /app page (and web-audit would audit that).
        consent: {
          create: {
            acceptedTermsVersion: LEGAL_VERSION,
            acceptedTermsAt: joinedAt,
            newsletterOptInAt: isAdmin ? joinedAt : undefined,
          },
        },
      },
    });
  }

  return users;
}
