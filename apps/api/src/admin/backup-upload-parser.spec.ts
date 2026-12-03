import Fastify from "fastify";
import { Readable } from "node:stream";
import { text } from "node:stream/consumers";
import { registerDumpUploadParser } from "./backup-upload-parser";

describe("registerDumpUploadParser", () => {
  async function server() {
    const app = Fastify();
    registerDumpUploadParser(app);
    const seen: { stream: boolean; body?: string } = { stream: false };

    const handler = async (request: { body: unknown }) => {
      seen.stream = request.body instanceof Readable;
      if (seen.stream) seen.body = await text(request.body as Readable);
      return {};
    };

    app.post("/api/admin/backup/restore", handler);
    app.post("/api/users/me", handler);
    await app.ready();
    return { app, seen };
  }

  // A restore used to arrive as a JSON string, held whole in memory and
  // capped at 25 MB (audit 2026-11-17, INF-14).
  it("hands the restore route its dump as an unread stream", async () => {
    const { app, seen } = await server();

    const response = await app.inject({
      method: "POST",
      url: "/api/admin/backup/restore",
      headers: { "content-type": "application/sql" },
      payload: "SELECT 1;",
    });

    expect(response.statusCode).toBe(200);
    expect(seen).toEqual({ stream: true, body: "SELECT 1;" });
  });

  it("refuses a dump sent to any other route", async () => {
    const { app, seen } = await server();

    const response = await app.inject({
      method: "POST",
      url: "/api/users/me",
      headers: { "content-type": "application/sql" },
      payload: "SELECT 1;",
    });

    expect(response.statusCode).toBe(415);
    expect(seen.stream).toBe(false);
  });
});
