import { API_URL, tryRefresh } from "#lib/api/core.js";
import type { MessageDto } from "#lib/api/generated/contracts.js";
import { auth } from "#lib/auth/auth.svelte.js";
import {
  type RealtimeEvent,
  type RealtimePayloads,
  RealtimeCommand,
  SOCKET_PATH,
} from "@loomkeep/shared/contracts";
import { io } from "socket.io-client";

const API_ORIGIN = API_URL.replace(/\/api\/?$/, "");

/**
 * One socket for the whole app, created once at module load but not
 * connected until connectRealtimeSocket() is called (root layout, once the
 * user is authenticated) — so any component can register a listener via
 * `socket.on(...)` at any time without caring whether the connection exists
 * yet, the same way an unopened EventSource would just queue nothing.
 */
export const socket = io(API_ORIGIN, {
  withCredentials: true,
  autoConnect: false,
  // @nestjs/platform-fastify's raw http.Server doesn't complete engine.io's
  // polling→websocket upgrade handshake (the browser reports "WebSocket is
  // closed before the connection is established", confirmed independently
  // with curl: upgrading an existing polling session hangs after the 101,
  // while a fresh websocket-only connection works immediately) — so this
  // connects as websocket from the very first request instead of probing
  // through polling first.
  transports: ["websocket"],
  // Must match EventsGateway's own `path` — nesting under `/api` keeps the
  // handshake inside the access-token cookie's `Path=/api` scope. Getting
  // this wrong doesn't error, it just silently never sends the cookie:
  // handleConnection rejects every connection immediately, regardless of
  // how fresh the token is.
  path: SOCKET_PATH,
});

export function connectRealtimeSocket(): void {
  if (!socket.connected) socket.connect();
}

export function disconnectRealtimeSocket(): void {
  socket.disconnect();
}

// EventsGateway force-disconnects a socket once its connecting access token's
// own expiry is reached (~15 min). Two things the client has to do itself
// here, neither of which a REST call needs:
// - Refresh the cookie: there's no 401 to react to, so nothing else would.
// - Reconnect explicitly: socket.io does NOT auto-reconnect after a
//   server-initiated disconnect ("io server disconnect" — see socket.io-
//   client's own `active` getter doc) the way it does for a dropped
//   connection. Without this, the tab would just stay disconnected forever
//   after the very first expiry, even once the refresh succeeds.
// "io client disconnect" is skipped: that's disconnectRealtimeSocket()
// itself (logout), where reconnecting the very session being torn down
// would be wrong.
socket.on("disconnect", (reason) => {
  if (reason === "io client disconnect") return;

  refreshThenReconnect();
});

/** Delay before trying again when the refresh couldn't reach the API. */
const REFRESH_RETRY_MS = 30_000;

function refreshThenReconnect(): void {
  tryRefresh().then(
    (refreshed) => {
      if (refreshed) connectRealtimeSocket();
      // A dead refresh token means the session itself is gone — mirror the
      // REST path's own auth.clear() (core.ts) instead of leaving isLoggedIn
      // stuck true with no live connection and no way back short of a reload.
      else auth.clear();
    },
    // Offline, mid-deploy or rate-limited: the session may well be fine, so
    // the socket tries again later rather than signing anyone out.
    () => setTimeout(refreshThenReconnect, REFRESH_RETRY_MS),
  );
}

export function onRealtimeEvent<E extends RealtimeEvent>(
  event: E,
  handler: (payload: RealtimePayloads<MessageDto>[E]) => void,
): () => void {
  const listener = handler as (payload: unknown) => void;
  socket.on<string>(event, listener);

  return () => {
    socket.off<string>(event, listener);
  };
}

/**
 * Joins a shared-resource room (a list, a comment thread) and keeps it joined
 * across reconnects — socket.io drops room membership on every disconnect,
 * so a component that only joined once at mount would go silent after a
 * dropped connection without this. Returns the cleanup: leaves the room and
 * stops re-joining, for the component's own effect teardown.
 */
export function joinRealtimeRoom(
  joinEvent:
    typeof RealtimeCommand.JOIN_LIST | typeof RealtimeCommand.JOIN_COMMENTS,
  leaveEvent:
    typeof RealtimeCommand.LEAVE_LIST | typeof RealtimeCommand.LEAVE_COMMENTS,
  payload: unknown,
): () => void {
  const join = () => socket.emit(joinEvent, payload);
  join();
  socket.on("connect", join);

  return () => {
    socket.off("connect", join);
    if (socket.connected) socket.emit(leaveEvent, payload);
  };
}
