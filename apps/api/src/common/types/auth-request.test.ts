import { describe, expect, it } from "vitest";
import { type AuthRequest, readCookie } from "./auth-request.js";

function requestWithCookie(cookie: string): AuthRequest {
  return {
    headers: { cookie },
    url: "/",
  };
}

describe("readCookie", () => {
  it("returns a parsed cookie value from the cookie header", () => {
    const request = requestWithCookie("theme=dark; enc_session=abc123; other=value");

    expect(readCookie(request, "enc_session")).toBe("abc123");
  });

  it("prefers a parsed cookie object when present", () => {
    const request: AuthRequest = {
      ...requestWithCookie("enc_session=from-header"),
      cookies: { enc_session: "from-object" },
    };

    expect(readCookie(request, "enc_session")).toBe("from-object");
  });

  it("returns undefined for a missing cookie", () => {
    const request = requestWithCookie("theme=dark");

    expect(readCookie(request, "enc_session")).toBeUndefined();
  });
});
