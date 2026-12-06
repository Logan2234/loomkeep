import type { Params } from "nestjs-pino";
import { redactQuery, redactUrl } from "./log-redaction";

// Self-hosted instances' pings and survey answers (InstancePingController,
// SelfHostSurveyController): the docs promise their IP is kept nowhere, and
// it sits in remoteAddress and in the forwarding headers alike.
const INSTANCE_PATHS = ["/api/instances/ping", "/api/instances/survey"];

const isDev = process.env.NODE_ENV === "development";

export const loggerOptions: Params = {
  pinoHttp: {
    level: process.env.LOG_LEVEL || (isDev ? "debug" : "info"),
    transport: !isDev
      ? undefined
      : {
          target: "pino-pretty",
          options: {
            colorize: true,
            singleLine: true,
            translateTime: "HH:MM:ss",
            ignore: "pid,hostname",
          },
        },
    // Body is never in these serializers by default (pino-http's req
    // serializer only covers method/url/headers/remoteAddress) — nothing
    // extra to strip there. Headers that can carry a live session do need
    // explicit redaction.
    redact: {
      paths: [
        "req.headers.authorization",
        "req.headers.cookie",
        // The Android widgets' token can write (tick an episode, start a timer).
        'req.headers["x-widget-token"]',
        'res.headers["set-cookie"]',
      ],
      censor: "[redacted]",
    },
    // Feed and unsubscribe links carry their secret in `?token=` (a calendar
    // app can't send a header): out of the URL and the parsed query alike.
    serializers: {
      req: (req: Record<string, unknown>) =>
        INSTANCE_PATHS.some((path) =>
          (req.url as string | undefined)?.startsWith(path),
        )
          ? { id: req.id, method: req.method, url: req.url }
          : {
              ...req,
              url: redactUrl(req.url as string | undefined),
              query: redactQuery(req.query),
            },
    },
    customLogLevel: (_req, res, err) => {
      if (err || res.statusCode >= 500) return "error";
      if (res.statusCode >= 400) return "warn";
      return "info";
    },
    customSuccessMessage: (req, res) =>
      `${req.method} ${redactUrl(req.url)} -> ${res.statusCode}`,
    customErrorMessage: (req, res, err) =>
      `${req.method} ${redactUrl(req.url)} -> ${res.statusCode} (${err.message})`,
  },
};
