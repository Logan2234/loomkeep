import type {
  QuotaWindow,
  ServiceArea,
  ServiceProbeFailure,
} from "@loomkeep/shared/contracts";
import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { OPEN_LIBRARY_API_URL } from "../books/providers/open-library.provider";
import { startOfUtcDay, startOfUtcMonth } from "../common/date.util";
import { identifyingUserAgent } from "../common/http.util";
import { EntitlementService } from "../entitlements/entitlement.service";
import { IGDB_OAUTH_URL } from "../games/providers/igdb.provider";
import { SIMKL_API } from "../import/sources/simkl/simkl.source";
import { STEAM_API } from "../import/sources/steam/steam.source";
import { JOB_HEALTHCHECK_ENV } from "../jobs/job-keys";
import { MailService } from "../mail/mail.service";
import { OMDB_URL } from "../media/omdb.service";
import { ANILIST_GRAPHQL_URL } from "../media/providers/anilist.provider";
import { TMDB_API_URL } from "../media/providers/tmdb.provider";
import { MUSICBRAINZ_API_URL } from "../music/providers/musicbrainz.provider";
import { PrismaService } from "../prisma/prisma.service";
import { PROVIDER_DAILY_QUOTAS } from "../quota/quota-tracker.service";
import type { ProviderQuotaSpec } from "./admin-system-stats.util";
import type { SchemaGraphResultResponseDto } from "./dto/schema-graph-response.dto";
import type {
  ServiceStatusItemResponseDto,
  ServiceStatusListResponseDto,
} from "./dto/service-status-response.dto";

// docs/ is gitignored and regenerated locally (`prisma generate` for the ERD,
// `pnpm --filter @loomkeep/api run graph` for the module graph). process.cwd()
// is apps/api in both dev (pnpm --filter) and the Docker image (WORKDIR).
const DOCS_DIR = join(process.cwd(), "..", "..", "docs");

/** Strips the ```mermaid fence a generated doc wraps its diagram in. */
function extractMermaid(markdown: string): string {
  return markdown
    .replace(/^```mermaid\n/, "")
    .replace(/```\s*$/, "")
    .trim();
}

/** Abort a probe after this delay so one dead service can't stall the page. */
const PROBE_TIMEOUT_MS = 5_000;
const MAX_DIAGNOSTIC_LENGTH = 300;

interface ProbeResult {
  reachable: boolean;
  detail?: string;
  failure?: ServiceProbeFailure;
}

interface ServiceSpec {
  key: string;
  label: string;
  area: ServiceArea;
  required: boolean;
  /** Env var(s) that must all be set for the service to be configured. */
  envKeys: string[];
  /** Where to obtain the missing key/credentials, shown when unconfigured. */
  keyUrl?: string;
  /**
   * Planned-but-unbuilt provider (podcasts, board games): listed so its area
   * appears on the services page, but never probed and reported as "coming soon".
   */
  comingSoon?: boolean;
  /**
   * Live probe. Returns its result and, on failure, a safe diagnostic detail.
   * Receives the abort signal so the request is bounded by
   * {@link PROBE_TIMEOUT_MS}.
   */
  probe?: (signal: AbortSignal) => Promise<ProbeResult>;
  /**
   * Documented free-tier quota, when publicly known; absent otherwise (and for
   * `webPush`, which makes no outbound calls at all — see {@link QuotaTrackerService}).
   */
  quotaLimit?: { max: number; window: QuotaWindow };
}

@Injectable()
export class AdminService {
  constructor(
    private readonly config: ConfigService,
    private readonly mail: MailService,
    private readonly prisma: PrismaService,
    private readonly entitlements: EntitlementService,
  ) {}

  private get specs(): ServiceSpec[] {
    return [
      {
        key: "tmdb",
        label: "TMDB",
        area: "Vidéo",
        // Without its key the domain is off (instanceDomains), not broken.
        required: false,
        envKeys: ["TMDB_API_TOKEN"],
        keyUrl: "https://www.themoviedb.org/settings/api",
        probe: (signal) =>
          this.ping(`${TMDB_API_URL}/configuration`, {
            signal,
            headers: {
              Authorization: `Bearer ${this.env("TMDB_API_TOKEN")}`,
            },
          }),
      },
      {
        // Keyless fallback: search still works for anime without any credentials.
        key: "anilist",
        label: "AniList",
        area: "Vidéo",
        required: true,
        envKeys: [],
        probe: (signal) =>
          this.ping(ANILIST_GRAPHQL_URL, {
            signal,
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ query: "{__typename}" }),
          }),
      },
      {
        key: "omdb",
        label: "OMDb (notes)",
        area: "Vidéo",
        required: false,
        envKeys: ["OMDB_API_KEY"],
        keyUrl: "https://www.omdbapi.com/apikey.aspx",
        probe: (signal) =>
          this.ping(
            `${OMDB_URL}?apikey=${this.env("OMDB_API_KEY")}&i=tt0111161`,
            { signal },
          ),
        quotaLimit: { max: PROVIDER_DAILY_QUOTAS.omdb, window: "day" },
      },
      {
        key: "igdb",
        label: "IGDB (Twitch)",
        area: "Jeux",
        // Without its key the domain is off (instanceDomains), not broken.
        required: false,
        envKeys: ["TWITCH_CLIENT_ID", "TWITCH_CLIENT_SECRET"],
        keyUrl: "https://dev.twitch.tv/console/apps",
        // Exchanging the client credentials validates both the reachability of
        // Twitch's OAuth endpoint and that the secret pair is accepted.
        probe: (signal) =>
          this.ping(
            IGDB_OAUTH_URL +
              `?client_id=${this.env("TWITCH_CLIENT_ID")}` +
              `&client_secret=${this.env("TWITCH_CLIENT_SECRET")}` +
              "&grant_type=client_credentials",
            { signal, method: "POST" },
          ),
      },
      {
        key: "steam",
        label: "Steam",
        area: "Jeux",
        required: false,
        envKeys: ["STEAM_API_KEY"],
        keyUrl: "https://steamcommunity.com/dev/apikey",
        // Keyless health endpoint: reports Steam reachability independent of the
        // key (the key only gates the actual import).
        probe: (signal) =>
          this.ping(`${STEAM_API}/ISteamWebAPIUtil/GetServerInfo/v1/`, {
            signal,
          }),
        quotaLimit: { max: PROVIDER_DAILY_QUOTAS.steam, window: "day" },
      },
      {
        key: "simkl",
        label: "Simkl (import)",
        area: "Vidéo",
        required: false,
        envKeys: ["SIMKL_CLIENT_ID", "SIMKL_CLIENT_SECRET"],
        keyUrl: "https://simkl.com/settings/developer/",
        // Only checks the client id (reachability + key validity) — the
        // secret is only ever used in the OAuth token exchange itself, which
        // needs an interactive user consent and can't be probed in the
        // background.
        probe: (signal) =>
          this.ping(
            `${SIMKL_API}/anime/airing?client_id=${this.env("SIMKL_CLIENT_ID")}`,
            { signal },
          ),
        quotaLimit: { max: PROVIDER_DAILY_QUOTAS.simkl, window: "day" },
      },
      {
        // Keyless (like AniList), but the sole book source — so it's required
        // for the Livres area even though there's no key to be missing.
        key: "openLibrary",
        label: "Open Library",
        area: "Livres",
        required: true,
        envKeys: [],
        probe: (signal) =>
          this.ping(`${OPEN_LIBRARY_API_URL}/search.json?q=1984&limit=1`, {
            signal,
            headers: {
              "User-Agent": identifyingUserAgent(
                this.env("API_CONTACT") || undefined,
              ),
            },
          }),
        // No published quota — Open Library asks for an identifying
        // User-Agent and reasonable batching instead of enforcing a ceiling.
      },
      {
        // Keyless (like AniList), but the sole music source — so it's required
        // for the Musique area even though there's no key to be missing.
        key: "musicbrainz",
        label: "MusicBrainz",
        area: "Musique",
        required: true,
        envKeys: [],
        probe: (signal) =>
          this.ping(
            `${MUSICBRAINZ_API_URL}/release-group/?query=test&fmt=json&limit=1`,
            {
              signal,
              headers: {
                "User-Agent": identifyingUserAgent(
                  this.env("API_CONTACT") || undefined,
                ),
              },
            },
          ),
      },
      {
        key: "smtp",
        label: "SMTP (email)",
        area: "Système",
        required: false,
        envKeys: ["SMTP_HOST", "SMTP_USER", "SMTP_PASS"],
        keyUrl: "https://www.brevo.com",
        probe: async () => {
          const reachable = await this.mail.verifyConnection();
          return {
            reachable,
            detail: reachable
              ? undefined
              : this.diagnostic(this.mail.lastVerificationError),
            failure: reachable ? undefined : "refused",
          };
        },
        quotaLimit: { max: PROVIDER_DAILY_QUOTAS.smtp, window: "day" },
      },
      {
        // No external to ping: presence of the VAPID key pair is the signal.
        key: "webPush",
        label: "Web Push (VAPID)",
        area: "Système",
        required: false,
        envKeys: ["VAPID_PUBLIC_KEY", "VAPID_PRIVATE_KEY"],
      },
      {
        // isEnabled() already falls back to the caller's default when the
        // client isn't configured or hasn't synced, so an unreachable
        // Unleash never breaks anything — only presence is worth reporting.
        key: "unleash",
        label: "Unleash (flags)",
        area: "Système",
        required: false,
        envKeys: ["UNLEASH_API_URL", "UNLEASH_API_TOKEN"],
      },
      {
        // Evaluated separately (see evaluateLicense): verified offline
        // (Ed25519 signature), nothing to probe over the network.
        key: "license",
        label: "Licence EE",
        area: "Système",
        required: false,
        envKeys: ["LOOMKEEP_LICENSE_KEY"],
      },
      {
        // No probe: siteverify only accepts a real challenge response from a
        // browser, so there's nothing cheap to ping in the background.
        key: "turnstile",
        label: "Turnstile (anti-bot)",
        area: "Système",
        required: false,
        envKeys: ["TURNSTILE_SECRET_KEY"],
        keyUrl: "https://dash.cloudflare.com/?to=/:account/turnstile",
      },
      {
        // Evaluated separately (see evaluateHealthchecks): a dead-man's-switch
        // per job, not one key — pinging its own URL here would falsely
        // check a job in that never actually ran.
        key: "healthchecks",
        label: "Healthchecks.io",
        area: "Système",
        required: false,
        envKeys: [],
        keyUrl: "https://healthchecks.io",
      },
      {
        // Presence-only, like VAPID: AllExceptionsFilter either reports to it
        // or doesn't, nothing to ping.
        key: "glitchtipApi",
        label: "GlitchTip (API)",
        area: "Système",
        required: false,
        envKeys: ["GLITCHTIP_API_DSN"],
      },
      {
        // The web-side DSN (apps/web/src/hooks.client.ts) — forwarded to the
        // api container too (see docker-compose.yml) purely so this page can
        // report its presence; the API itself never uses the value.
        key: "glitchtipWeb",
        label: "GlitchTip (Web)",
        area: "Système",
        required: false,
        envKeys: ["PUBLIC_GLITCHTIP_WEB_DSN"],
      },
      {
        // Only read to fetch a changelog's full content (NewsletterService)
        // when an older Quackback webhook sends just a preview — presence-only.
        key: "quackback",
        label: "Quackback (API)",
        area: "Système",
        required: false,
        envKeys: ["QUACKBACK_API_KEY"],
      },
      {
        // Required in practice (see .env.example): without it BackupService
        // can't encrypt a dump, so a missing key means backups are silently
        // broken, not just a disabled enrichment.
        key: "backupEncryption",
        label: "Sauvegardes (chiffrement)",
        area: "Système",
        required: true,
        envKeys: ["BACKUP_ENCRYPTION_PUBLIC_KEY"],
      },
      // Planned P3 providers — no integration yet, surfaced as "coming soon" so
      // their areas already show on the page. Keep to sources we'd build against.
      {
        key: "podcastindex",
        label: "Podcast Index",
        area: "Podcasts",
        required: false,
        envKeys: [],
        keyUrl: "https://podcastindex.org/",
        comingSoon: true,
      },
      {
        key: "applePodcasts",
        label: "Apple Podcasts (iTunes Search)",
        area: "Podcasts",
        required: false,
        envKeys: [],
        comingSoon: true,
      },
      {
        key: "boardgamegeek",
        label: "BoardGameGeek",
        area: "Jeux de société",
        required: false,
        envKeys: [],
        keyUrl: "https://boardgamegeek.com/wiki/page/BGG_XML_API2",
        comingSoon: true,
      },
    ];
  }

  /** Reads the two locally-generated architecture diagrams, `null` when absent. */
  async getSchemaGraphs(): Promise<SchemaGraphResultResponseDto> {
    const erd = await this.readGraph("erd.md");
    return { erd };
  }

  private async readGraph(filename: string): Promise<string | null> {
    try {
      const raw = await readFile(join(DOCS_DIR, filename), "utf-8");
      return extractMermaid(raw);
    } catch {
      return null;
    }
  }

  /**
   * Label + documented daily quota of every live provider, keyed by the string
   * `QuotaTrackerService.record()` writes. Exposed so the /admin/stats
   * "Système" section can name and rate its call counters without redeclaring
   * the quotas that {@link specs} already holds.
   */
  getProviderQuotaSpecs(): ProviderQuotaSpec[] {
    return this.specs
      .filter((spec) => !spec.comingSoon)
      .map((spec) => ({
        key: spec.key,
        label: spec.label,
        dailyLimit:
          spec.quotaLimit?.window === "day" ? spec.quotaLimit.max : null,
      }));
  }

  async getServicesStatus(): Promise<ServiceStatusListResponseDto> {
    const now = new Date();
    const monthStart = startOfUtcMonth(now);
    const callRows = await this.prisma.apiCallCounter.findMany({
      where: { day: { gte: monthStart } },
    });

    const services = await Promise.all(
      this.specs.map((spec) => this.evaluate(spec, now, callRows)),
    );
    return { services, checkedAt: now.toISOString() };
  }

  private async evaluate(
    spec: ServiceSpec,
    now: Date,
    callRows: { provider: string; day: Date; count: number }[],
  ): Promise<ServiceStatusItemResponseDto> {
    // A planned provider has no integration to configure or probe — report it
    // as such and skip everything below (quota rows never exist for it).
    if (spec.comingSoon) {
      return {
        key: spec.key,
        label: spec.label,
        area: spec.area,
        required: false,
        configured: false,
        reachable: null,
        comingSoon: true,
        keyUrl: spec.keyUrl,
      };
    }

    if (spec.key === "license") return this.evaluateLicense(spec);
    if (spec.key === "healthchecks") return this.evaluateHealthchecks(spec);

    const configured = spec.envKeys.every((key) => Boolean(this.env(key)));
    const quota = this.quotaFieldsFor(spec, now, callRows);

    // Don't probe a service we know isn't configured — a required key/secret is
    // missing, so a live call would only ever confirm the obvious failure.
    if (!configured && spec.envKeys.length > 0) {
      return {
        key: spec.key,
        label: spec.label,
        area: spec.area,
        required: spec.required,
        configured: false,
        reachable: null,
        failure: "missingKey",
        keyUrl: spec.keyUrl,
        ...quota,
      };
    }

    let reachable: boolean | null = null;
    let detail: string | undefined;
    let failure: ServiceProbeFailure | undefined;
    let latencyMs: number | undefined;

    if (spec.probe) {
      const start = Date.now();

      try {
        const result = await this.withTimeout(spec.probe);
        reachable = result.reachable;
        latencyMs = Date.now() - start;
        detail = result.detail;
        failure = result.failure;
      } catch (error) {
        latencyMs = Date.now() - start;
        reachable = false;

        if (error instanceof DOMException && error.name === "AbortError") {
          failure = "timeout";
        } else {
          // A provider's own message is worth more to an operator than a
          // generic label, so the code is only the fallback.
          detail = this.diagnostic(error);
          if (!detail) failure = "network";
        }
      }
    }

    return {
      key: spec.key,
      label: spec.label,
      area: spec.area,
      required: spec.required,
      configured,
      reachable,
      detail,
      failure,
      latencyMs,
      ...quota,
    };
  }

  /**
   * The license is verified offline (Ed25519 signature), never over the
   * network — `configured` reflects a valid key, and a present-but-invalid
   * one is reported through `failure: "invalid"` rather than the generic
   * "missing key" (see {@link EntitlementService.getLicenseStatus}, set from
   * `ee/licensing` without this core service importing it directly).
   */
  private evaluateLicense(spec: ServiceSpec): ServiceStatusItemResponseDto {
    const keyPresent = Boolean(this.env("LOOMKEEP_LICENSE_KEY"));
    const status = keyPresent ? this.entitlements.getLicenseStatus() : null;

    return {
      key: spec.key,
      label: spec.label,
      area: spec.area,
      required: false,
      configured: status !== null,
      reachable: null,
      failure: keyPresent && !status ? "invalid" : undefined,
      license: status ?? undefined,
    };
  }

  /**
   * One ping URL per scheduled job (see {@link JOB_HEALTHCHECK_ENV}) rather
   * than a single key — `configured` is "at least one is set", and `partial`
   * carries the actual count for the page to render.
   */
  private evaluateHealthchecks(
    spec: ServiceSpec,
  ): ServiceStatusItemResponseDto {
    const envVars = Object.values(JOB_HEALTHCHECK_ENV);
    const configuredCount = envVars.filter((key) =>
      Boolean(this.env(key)),
    ).length;

    return {
      key: spec.key,
      label: spec.label,
      area: spec.area,
      required: false,
      configured: configuredCount > 0,
      reachable: null,
      keyUrl: spec.keyUrl,
      partial: { configured: configuredCount, total: envVars.length },
    };
  }

  /**
   * `today`/`thisMonth`/`limit`/`percentUsed` for one spec, or `{}` for
   * `webPush` — it makes no outbound calls, so a call-based quota is
   * meaningless for it (see {@link QuotaTrackerService}).
   */
  private quotaFieldsFor(
    spec: ServiceSpec,
    now: Date,
    callRows: { provider: string; day: Date; count: number }[],
  ): Partial<ServiceStatusItemResponseDto> {
    if (spec.key === "webPush") return {};

    const today = startOfUtcDay(now);
    const providerRows = callRows.filter((r) => r.provider === spec.key);
    const todayCount =
      providerRows.find((r) => r.day.getTime() === today.getTime())?.count ?? 0;
    const monthCount = providerRows.reduce((sum, r) => sum + r.count, 0);

    if (!spec.quotaLimit) {
      return { today: todayCount, thisMonth: monthCount };
    }

    const used = spec.quotaLimit.window === "day" ? todayCount : monthCount;
    return {
      today: todayCount,
      thisMonth: monthCount,
      limit: spec.quotaLimit,
      percentUsed: Math.round((used / spec.quotaLimit.max) * 100),
    };
  }

  private env(key: string): string {
    return this.config.get<string>(key) ?? "";
  }

  /** Runs a probe under an abort-timeout, so no single service stalls the page. */
  private async withTimeout(
    probe: (signal: AbortSignal) => Promise<ProbeResult>,
  ): Promise<ProbeResult> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);

    try {
      return await probe(controller.signal);
    } finally {
      clearTimeout(timer);
    }
  }

  /**
   * A health ping: only a 2xx response counts as healthy, so a rejected key
   * (401/403) or bad credentials (400) surface as "down" rather than merely
   * "the host answered". OMDb is a known exception — it replies 200 even for an
   * invalid key — but presence of the key is already reported separately.
   */
  private async ping(url: string, init: RequestInit): Promise<ProbeResult> {
    const response = await fetch(url, init);
    const diagnostic = response.ok
      ? undefined
      : await this.responseDiagnostic(response);

    return {
      reachable: response.ok,
      detail: diagnostic
        ? `HTTP ${response.status} — ${diagnostic}`
        : `HTTP ${response.status}`,
    };
  }

  /** Extracts the short, human-facing diagnostic commonly returned by JSON APIs. */
  private async responseDiagnostic(
    response: Response,
  ): Promise<string | undefined> {
    const contentType = response.headers?.get("content-type") ?? "";
    const contentLength = Number(response.headers?.get("content-length"));

    if (
      !contentType.includes("application/json") ||
      (Number.isFinite(contentLength) && contentLength > 4_096)
    ) {
      return undefined;
    }

    try {
      const body: unknown = await response.json();
      if (!body || typeof body !== "object") return undefined;

      const payload = body as {
        detail?: unknown;
        errorDescription?: unknown;
        error_description?: unknown;
        message?: unknown;
        error?: unknown;
        errors?: unknown;
      };
      const nestedErrorMessage =
        payload.error && typeof payload.error === "object"
          ? (payload.error as { message?: unknown }).message
          : undefined;
      const message =
        (Array.isArray(payload.errors)
          ? payload.errors.find(
              (error): error is { message: string } =>
                Boolean(error) &&
                typeof error === "object" &&
                typeof (error as { message?: unknown }).message === "string",
            )?.message
          : undefined) ??
        payload.message ??
        payload.errorDescription ??
        payload.error_description ??
        payload.detail ??
        nestedErrorMessage ??
        payload.error;

      return this.diagnostic(message);
    } catch {
      return undefined;
    }
  }

  /** Keeps third-party diagnostics useful without exposing arbitrarily long values. */
  private diagnostic(value: unknown): string | undefined {
    if (value instanceof Error) value = value.message;
    if (typeof value !== "string") return undefined;

    const normalized = value
      .replace(/\s+/g, " ")
      .replace(
        /\b(bearer\s+|api[-_ ]?key|token|secret|password)\s*[:=]?\s*[^\s,;]+/gi,
        "$1 [***]",
      )
      .trim();
    if (!normalized) return undefined;
    return normalized.slice(0, MAX_DIAGNOSTIC_LENGTH);
  }
}
