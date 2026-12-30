import { INSTANCE_SETTING_ENV } from "@loomkeep/shared/contracts";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// The api container only sees the variables docker-compose.yml lists under
// its `environment`: one set in .env but missing there never reaches it,
// silently. These are the ones .env.example tells self-hosters to set.
const COMPOSE = readFileSync(
  join(__dirname, "../../../../docker/docker-compose.yml"),
  "utf-8",
);

describe("docker-compose.yml", () => {
  it.each([...Object.values(INSTANCE_SETTING_ENV), "ADMIN_EMAIL"])(
    "forwards %s to the api",
    (variable) => {
      expect(COMPOSE).toContain(`${variable}: \${${variable}:-}`);
    },
  );
});

// Compose falls back to localhost for these: a service the hosted override
// forgets hands out addresses only the server itself can open.
describe("docker-compose.prod.yml", () => {
  const services = readFileSync(
    join(__dirname, "../../../../docker/docker-compose.prod.yml"),
    "utf-8",
  ).split(/^ {2}(?=\w+:$)/m);

  it.each(["web", "api"])("gives the %s the API's public address", (name) => {
    const service = services.find((block) => block.startsWith(`${name}:`));
    expect(service).toMatch(/PUBLIC_API_URL: https:\/\/\$\{DOMAIN:/);
  });
});
