import type { FastifyReply } from "fastify";
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from "node:crypto";
import { isHardened } from "../common/hardening.util";
import type { RefreshedTokens } from "./auth-tokens.types";
import {
  ACCESS_TOKEN_TTL_SECONDS,
  REFRESH_TOKEN_TTL_DAYS,
} from "./jwt.constants";

const ACCESS_COOKIE = "loomkeep_access";
const REFRESH_COOKIE = "loomkeep_refresh";
const INITIALIZATION_VECTOR_BYTES = 12;
const AUTHENTICATION_TAG_BYTES = 16;

function cookieAttributes(path: string, maxAge: number): string {
  const secure = isHardened((key) => process.env[key]) ? "; Secure" : "";
  return `Path=${path}; Max-Age=${maxAge}; HttpOnly; SameSite=Strict${secure}`;
}

function cookie(
  name: string,
  value: string,
  path: string,
  maxAge: number,
): string {
  const cookieValue = value ? encryptCookieValue(value) : "";
  return `${name}=${cookieValue}; ${cookieAttributes(path, maxAge)}`;
}

export function setAuthCookies(
  reply: FastifyReply,
  { accessToken, refreshToken }: RefreshedTokens,
): void {
  const cookies = [
    cookie(ACCESS_COOKIE, accessToken, "/api", ACCESS_TOKEN_TTL_SECONDS),
  ];

  if (refreshToken) {
    cookies.push(
      cookie(
        REFRESH_COOKIE,
        refreshToken,
        "/api/auth",
        REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60,
      ),
    );
  }

  reply.header("Set-Cookie", cookies);
}

export function clearAuthCookies(reply: FastifyReply): void {
  reply.header("Set-Cookie", [
    cookie(ACCESS_COOKIE, "", "/api", 0),
    cookie(REFRESH_COOKIE, "", "/api/auth", 0),
  ]);
}

/** Structural subset of FastifyRequest — also satisfied by a socket.io handshake, so EventsGateway's handleConnection can reuse this without a FastifyRequest to hand it. */
type CookieCarrier = { headers: { cookie?: string } };

function readAuthCookie(request: CookieCarrier, name: string): string | null {
  const raw = request.headers.cookie;
  if (!raw) return null;

  const pair = raw
    .split(";")
    .find((part) => part.trim().startsWith(`${name}=`));
  return pair ? decryptCookieValue(pair.trim().slice(name.length + 1)) : null;
}

function encryptCookieValue(value: string): string {
  const initializationVector = randomBytes(INITIALIZATION_VECTOR_BYTES);
  const cipher = createCipheriv(
    "aes-256-gcm",
    cookieEncryptionKey(),
    initializationVector,
  );
  const ciphertext = Buffer.concat([
    cipher.update(value, "utf8"),
    cipher.final(),
  ]);
  const authenticationTag = cipher.getAuthTag();

  return Buffer.concat([
    initializationVector,
    authenticationTag,
    ciphertext,
  ]).toString("base64url");
}

function decryptCookieValue(value: string): string | null {
  try {
    const encrypted = Buffer.from(value, "base64url");

    if (
      encrypted.length <=
      INITIALIZATION_VECTOR_BYTES + AUTHENTICATION_TAG_BYTES
    ) {
      return null;
    }

    const initializationVector = encrypted.subarray(
      0,
      INITIALIZATION_VECTOR_BYTES,
    );
    const authenticationTag = encrypted.subarray(
      INITIALIZATION_VECTOR_BYTES,
      INITIALIZATION_VECTOR_BYTES + AUTHENTICATION_TAG_BYTES,
    );
    const ciphertext = encrypted.subarray(
      INITIALIZATION_VECTOR_BYTES + AUTHENTICATION_TAG_BYTES,
    );
    const decipher = createDecipheriv(
      "aes-256-gcm",
      cookieEncryptionKey(),
      initializationVector,
    );
    decipher.setAuthTag(authenticationTag);

    return Buffer.concat([
      decipher.update(ciphertext),
      decipher.final(),
    ]).toString("utf8");
  } catch {
    return null;
  }
}

function cookieEncryptionKey(): Buffer {
  const accessSecret = process.env.JWT_ACCESS_SECRET;
  const refreshSecret = process.env.JWT_REFRESH_SECRET;

  if (!accessSecret || !refreshSecret) {
    throw new Error(
      "JWT secrets are required to encrypt authentication cookies",
    );
  }

  return createHash("sha256")
    .update(accessSecret)
    .update("\0")
    .update(refreshSecret)
    .digest();
}

export function readAccessCookie(request: CookieCarrier): string | null {
  return readAuthCookie(request, ACCESS_COOKIE);
}

export function readRefreshCookie(request: CookieCarrier): string | null {
  return readAuthCookie(request, REFRESH_COOKIE);
}
