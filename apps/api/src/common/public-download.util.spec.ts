import { EventEmitter } from "node:events";
import { get } from "node:https";
import type { LookupFunction } from "node:net";
import { Readable } from "node:stream";
import type { Mock } from "vitest";
import {
  downloadPublicFile,
  isPublicAddress,
  publicHttpsUrl,
} from "./public-download.util";

vi.mock("node:https", () => ({ get: vi.fn() }));

const LIMITS = { maxBytes: 8, timeoutMs: 1000, userAgent: "test" };

interface Answer {
  statusCode: number;
  headers?: Record<string, string>;
  body?: string[];
}

/** Each address asked for answers in turn. */
function answers(...list: Answer[]) {
  (get as unknown as Mock).mockImplementation(
    (_url: URL, _options: object, done: (response: unknown) => void) => {
      const { statusCode, headers = {}, body = [] } = list.shift()!;
      const stream = Readable.from(body.map((part) => Buffer.from(part)));
      queueMicrotask(() =>
        done(Object.assign(stream, { statusCode, headers })),
      );
      return new EventEmitter();
    },
  );
}

describe("isPublicAddress", () => {
  it.each(["93.184.216.34", "2606:2800:220:1:248:1893:25c8:1946"])(
    "reaches %s",
    (address) => expect(isPublicAddress(address)).toBe(true),
  );

  it.each([
    "127.0.0.1",
    "10.1.2.3",
    "172.18.0.2",
    "192.168.1.10",
    "169.254.169.254",
    "100.64.0.1",
    "0.0.0.0",
    "::1",
    "::",
    "fd00::1",
    "fe80::1",
    "::ffff:10.0.0.1",
    "64:ff9b::a00:1",
    "2002:a00:1::",
    "not an address",
  ])("refuses %s", (address) => expect(isPublicAddress(address)).toBe(false));
});

describe("publicHttpsUrl", () => {
  it.each([
    "http://example.org/a.jpg",
    "https://example.org:8443/a.jpg",
    "https://me:secret@example.org/a.jpg",
    "https://127.0.0.1/a.jpg",
    "https://2130706433/a.jpg",
    "https://[::1]/a.jpg",
    "file:///etc/passwd",
    "nonsense",
  ])("refuses %s", (url) => expect(publicHttpsUrl(url)).toBeNull());

  it("takes a plain https address", () => {
    expect(publicHttpsUrl("https://example.org/a.jpg?x=1")?.hostname).toBe(
      "example.org",
    );
  });
});

describe("downloadPublicFile", () => {
  it("follows a redirect to the file", async () => {
    answers(
      { statusCode: 302, headers: { location: "/b.jpg" } },
      { statusCode: 200, body: ["pic", "ture"] },
    );
    const file = await downloadPublicFile("https://example.org/a.jpg", LIMITS);
    expect(file.toString()).toBe("picture");
    expect(String((get as unknown as Mock).mock.lastCall?.[0])).toBe(
      "https://example.org/b.jpg",
    );
  });

  it("doesn't follow one into the private network", async () => {
    answers({
      statusCode: 302,
      headers: { location: "https://169.254.169.254/latest" },
    });
    await expect(
      downloadPublicFile("https://example.org/a.jpg", LIMITS),
    ).rejects.toThrow("Not a public https address");
  });

  it("gives up on a loop, an error and a file too large", async () => {
    const loop = { statusCode: 301, headers: { location: "/a.jpg" } };
    answers(loop, loop, loop, loop, loop);
    const download = () =>
      downloadPublicFile("https://example.org/a.jpg", LIMITS);
    await expect(download()).rejects.toThrow("Too many redirects");

    answers({ statusCode: 404 });
    await expect(download()).rejects.toThrow("404");

    answers({ statusCode: 200, body: ["12345", "67890"] });
    await expect(download()).rejects.toThrow("Larger than 8 bytes");
  });

  it("refuses a name that leads to this machine", async () => {
    answers({ statusCode: 200 });
    await downloadPublicFile("https://example.org/a.jpg", LIMITS);
    const { lookup } = (get as unknown as Mock).mock.lastCall![1] as {
      lookup: LookupFunction;
    };
    const err = await new Promise((resolve) =>
      lookup("localhost", { all: true }, resolve),
    );
    expect(String(err)).toContain("not a public host");
  });
});
