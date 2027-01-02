const DEV_LOCAL_ORIGIN =
  /^http:\/\/(?:localhost|127\.0\.0\.1|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(?:1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3})(?::\d+)?$/;

const DEV_TUNNEL_ORIGIN = /^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/;

export function isDevOriginAllowed(origin: string): boolean {
  return DEV_LOCAL_ORIGIN.test(origin) || DEV_TUNNEL_ORIGIN.test(origin);
}
