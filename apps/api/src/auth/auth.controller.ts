import {
  type AuthConfig,
  type AuthUser,
  authConfigSchema,
  authUserSchema,
  type ChangePasswordInput,
  changePasswordSchema,
  type DevLoginInput,
  devLoginSchema,
  type PasswordLoginInput,
  type PinLoginInput,
  passwordLoginSchema,
  pinLoginSchema,
} from "@enc/contracts";
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Logger,
  Post,
  Query,
  Req,
  Res,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { ApiOkResponse, ApiTags } from "@nestjs/swagger";
import { CurrentUser } from "../common/decorators/current-user.decorator.js";
import { Public } from "../common/decorators/public.decorator.js";
import { ZodValidationPipe } from "../common/pipes/zod-validation.pipe.js";
import { type AuthReply, type AuthRequest, readCookie } from "../common/types/auth-request.js";
import { AuthService } from "./auth.service.js";

const OIDC_STATE_COOKIE = "enc_oidc_state";
const OIDC_STATE_PATH = "/api/v1/auth/sso";
const OIDC_STATE_TTL_SECONDS = 10 * 60;

@ApiTags("auth")
@Controller("auth")
export class AuthController {
  private readonly logger = new Logger(AuthController.name);

  constructor(
    @Inject(AuthService) private readonly authService: AuthService,
    @Inject(ConfigService) private readonly configService: ConfigService,
  ) {}

  @Public()
  @Get("config")
  @ApiOkResponse({ description: "Available sign-in methods." })
  getConfig(): AuthConfig {
    return authConfigSchema.parse(this.authService.getConfig());
  }

  @Get("me")
  @ApiOkResponse({ description: "The signed-in user." })
  getMe(@CurrentUser() user: AuthUser): AuthUser {
    return authUserSchema.parse(user);
  }

  @Public()
  @Post("dev-login")
  @HttpCode(200)
  @ApiOkResponse({ description: "Creates a local development session." })
  async devLogin(
    @Body(new ZodValidationPipe(devLoginSchema)) input: DevLoginInput,
    @Res({ passthrough: true }) reply: AuthReply,
  ): Promise<AuthUser> {
    const session = await this.authService.devLogin(input);
    this.setSessionCookie(reply, session.token);

    return authUserSchema.parse(session.user);
  }

  @Public()
  @Post("password-login")
  @HttpCode(200)
  @ApiOkResponse({ description: "Creates a password-authenticated session." })
  async passwordLogin(
    @Body(new ZodValidationPipe(passwordLoginSchema)) input: PasswordLoginInput,
    @Res({ passthrough: true }) reply: AuthReply,
  ): Promise<AuthUser> {
    const session = await this.authService.passwordLogin(input);
    this.setSessionCookie(reply, session.token);
    return authUserSchema.parse(session.user);
  }

  @Post("change-password")
  @HttpCode(200)
  @ApiOkResponse({ description: "Updates the password and clears the first-login requirement." })
  async changePassword(
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(changePasswordSchema)) input: ChangePasswordInput,
    @Res({ passthrough: true }) reply: AuthReply,
  ): Promise<AuthUser> {
    const session = await this.authService.changePassword(user.id, input);
    this.setSessionCookie(reply, session.token);
    return authUserSchema.parse(session.user);
  }

  @Public()
  @Post("pin-login")
  @HttpCode(200)
  @ApiOkResponse({ description: "Creates a PIN-authenticated student session." })
  async pinLogin(
    @Body(new ZodValidationPipe(pinLoginSchema)) input: PinLoginInput,
    @Req() request: AuthRequest,
    @Res({ passthrough: true }) reply: AuthReply,
  ): Promise<AuthUser> {
    const session = await this.authService.pinLogin(input, request.ip ?? "unknown");
    this.setSessionCookie(reply, session.token);
    return authUserSchema.parse(session.user);
  }

  @Public()
  @Post("logout")
  @HttpCode(204)
  async logout(
    @Req() request: AuthRequest,
    @Res({ passthrough: true }) reply: AuthReply,
  ): Promise<void> {
    const cookieName = this.getCookieName();
    await this.authService.logout(readCookie(request, cookieName));
    this.clearSessionCookie(reply);
  }

  @Public()
  @Get("sso/start")
  async startSso(@Res() reply: AuthReply): Promise<void> {
    const { url, state } = await this.authService.startSso();
    this.setOidcStateCookie(reply, state);
    reply.redirect(url.toString());
  }

  @Public()
  @Get("sso/callback")
  async ssoCallback(
    @Query() query: Record<string, unknown>,
    @Req() request: AuthRequest,
    @Res() reply: AuthReply,
  ): Promise<void> {
    const webOrigin = this.configService.get<string>("WEB_ORIGIN") ?? "http://localhost:5173";
    const stateCookie = readCookie(request, OIDC_STATE_COOKIE);
    this.clearOidcStateCookie(reply);

    try {
      if (typeof query.state !== "string" || !stateCookie || query.state !== stateCookie) {
        throw new BadRequestException("The SSO sign-in request did not match this browser.");
      }

      const session = await this.authService.completeSso(query);
      this.setSessionCookie(reply, session.token);
      reply.redirect(new URL("/", webOrigin).toString());
    } catch (error) {
      this.logger.warn(`SSO callback failed: ${(error as Error).message}`);
      const errorUrl = new URL("/login", webOrigin);
      errorUrl.searchParams.set("sso_error", "1");
      reply.redirect(errorUrl.toString());
    }
  }

  private getCookieName(): string {
    return this.configService.get<string>("SESSION_COOKIE_NAME") ?? "enc_session";
  }

  private setSessionCookie(reply: AuthReply, token: string): void {
    reply.setCookie(this.getCookieName(), token, {
      httpOnly: true,
      sameSite: "lax",
      secure: this.configService.get<boolean>("SESSION_COOKIE_SECURE") ?? false,
      path: "/",
      maxAge: this.configService.get<number>("SESSION_TTL_SECONDS") ?? 60 * 60 * 24 * 7,
    });
  }

  private clearSessionCookie(reply: AuthReply): void {
    reply.clearCookie(this.getCookieName(), {
      httpOnly: true,
      sameSite: "lax",
      secure: this.configService.get<boolean>("SESSION_COOKIE_SECURE") ?? false,
      path: "/",
    });
  }

  private setOidcStateCookie(reply: AuthReply, state: string): void {
    reply.setCookie(OIDC_STATE_COOKIE, state, {
      httpOnly: true,
      sameSite: "lax",
      secure: this.configService.get<boolean>("SESSION_COOKIE_SECURE") ?? false,
      path: OIDC_STATE_PATH,
      maxAge: OIDC_STATE_TTL_SECONDS,
    });
  }

  private clearOidcStateCookie(reply: AuthReply): void {
    reply.clearCookie(OIDC_STATE_COOKIE, {
      httpOnly: true,
      sameSite: "lax",
      secure: this.configService.get<boolean>("SESSION_COOKIE_SECURE") ?? false,
      path: OIDC_STATE_PATH,
    });
  }
}
