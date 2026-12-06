import type { AuthUser } from "@enc/contracts";

export interface AuthRequest {
  cookies?: Record<string, string | undefined>;
  headers: {
    cookie?: string;
    "user-agent"?: string;
  };
  ip?: string;
  url: string;
  user?: AuthUser;
}

export interface AuthReply {
  clearCookie(name: string, options?: Record<string, unknown>): unknown;
  redirect(url: string): unknown;
  setCookie(name: string, value: string, options?: Record<string, unknown>): unknown;
}

export function readCookie(request: AuthRequest, name: string): string | undefined {
  const parsed = request.cookies?.[name];

  if (parsed) {
    return parsed;
  }

  const cookieHeader = request.headers.cookie;

  if (!cookieHeader) {
    return undefined;
  }

  for (const part of cookieHeader.split(";")) {
    const separator = part.indexOf("=");

    if (separator === -1) {
      continue;
    }

    const cookieName = part.slice(0, separator).trim();

    if (cookieName === name) {
      return decodeURIComponent(part.slice(separator + 1).trim());
    }
  }

  return undefined;
}
