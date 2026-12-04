/**
 * Dev-only seeder. Meant to run against an empty (freshly `migrate reset`)
 * database — it does not clean up existing rows.
 *
 * Usage: pnpm --filter @loomkeep/api exec prisma migrate reset
 * (runs the migrations then this file automatically, via the "prisma.seed"
 * entry in package.json).
 *
 * The data itself lives in `seed-data/`.
 */
import { config } from "dotenv";
import { resolve } from "node:path";

config({ path: resolve(__dirname, "../.env"), quiet: true });
config({ path: resolve(__dirname, "../../../.env"), quiet: true });

import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
import { seedAdmin } from "./seed-data/admin";
import { seedCatalog } from "./seed-data/catalog";
import { seedChat } from "./seed-data/chat";
import { seedCommunity } from "./seed-data/community";
import { seedGamification } from "./seed-data/gamification";
import { seedLibraries } from "./seed-data/library";
import { DEMO_PASSWORD, seedUsers } from "./seed-data/users";

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DATABASE_URL is not set — check apps/api/.env");
}

const schema =
  new URL(connectionString).searchParams.get("schema") ?? undefined;
const adapter = new PrismaPg({ connectionString }, { schema });
const prisma = new PrismaClient({ adapter });

async function main() {
  const users = await seedUsers(prisma);
  const catalog = await seedCatalog(prisma);
  await seedLibraries(prisma, users, catalog);
  await seedCommunity(prisma, users, catalog);
  await seedChat(prisma, users, catalog);
  await seedAdmin(prisma, users);
  // Last: XP and achievements are computed from everything above.
  await seedGamification(prisma, users);

  console.warn(`Seed terminé. Comptes (mot de passe ${DEMO_PASSWORD}) :`);

  for (const user of Object.values(users)) {
    console.warn(`  - ${user.email}${user.role === "ADMIN" ? " (admin)" : ""}`);
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
