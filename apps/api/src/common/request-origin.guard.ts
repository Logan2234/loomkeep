import { ErrorCode } from "@loomkeep/shared/catalog";
import {
  type CanActivate,
  type ExecutionContext,
  HttpStatus,
  Injectable,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { AppException } from "./app.exception";
import { webOrigins } from "./web-origin.util";

const UNSAFE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/**
 * SameSite=Strict keeps the session cookies from other sites, not from a
 * sibling subdomain of the same one: on the hosted instance, a script on
 * Quackback, Umami or GlitchTip could post a form to the API with the
 * visitor's session. A write that carries cookies and an Origin must come
 * from the web app (WEB_ORIGIN) or from the API's own host, the latter so an
 * instance reached by its LAN address keeps working.
 */
@Injectable()
export class RequestOriginGuard implements CanActivate {
  private readonly allowed: string[];

  constructor(config: ConfigService) {
    this.allowed = webOrigins(config.get<string>("WEB_ORIGIN")).map((o) =>
      o.replace(/\/$/, ""),
    );
  }

  canActivate(context: ExecutionContext): boolean {
    if (context.getType() !== "http") return true;

    const { method, headers } = context
      .switchToHttp()
      .getRequest<{ method: string; headers: Record<string, string> }>();
    const origin = headers.origin;

    if (
      !UNSAFE_METHODS.has(method) ||
      !headers.cookie ||
      origin === undefined ||
      this.allowed.includes(origin) ||
      hostOf(origin) === headers.host
    ) {
      return true;
    }

    throw new AppException(HttpStatus.FORBIDDEN, ErrorCode.AuthOriginRefused);
  }
}

function hostOf(origin: string): string | null {
  try {
    return new URL(origin).host;
  } catch {
    return null;
  }
}
