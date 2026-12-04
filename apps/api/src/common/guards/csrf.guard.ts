import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";

interface OriginRequest {
  method: string;
  headers: {
    origin?: string;
  };
}

@Injectable()
export class CsrfGuard implements CanActivate {
  constructor(@Inject(ConfigService) private readonly configService: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<OriginRequest>();

    if (["GET", "HEAD", "OPTIONS"].includes(request.method.toUpperCase())) {
      return true;
    }

    const origin = request.headers.origin;

    if (!origin || !this.allowedOrigins().has(origin)) {
      throw new ForbiddenException("The request origin is not allowed.");
    }

    return true;
  }

  private allowedOrigins(): Set<string> {
    const configuredOrigins = [
      this.configService.get<string>("WEB_ORIGIN"),
      ...(this.configService.get<string>("CORS_ORIGIN") ?? "").split(","),
    ];

    return new Set(
      configuredOrigins
        .map((origin) => origin?.trim() ?? "")
        .filter((origin) => origin.length > 0)
        .map((origin) => {
          try {
            return new URL(origin).origin;
          } catch {
            return "";
          }
        })
        .filter(Boolean),
    );
  }
}
