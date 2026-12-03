import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import * as client from "openid-client";
import { RedisService } from "../redis/redis.service.js";

interface SsoTransaction {
  state: string;
  nonce: string;
  codeVerifier: string;
}

export interface SsoProfile {
  subject: string;
  email: string;
  displayName: string;
  emailVerified: boolean | undefined;
}

export interface SsoAuthorizationRequest {
  url: URL;
  transaction: SsoTransaction;
}

@Injectable()
export class OidcService {
  private readonly logger = new Logger(OidcService.name);
  private configurationPromise?: Promise<client.Configuration>;
  private readonly transactionPrefix = "oidc:transaction:";
  private readonly transactionTtlSeconds = 10 * 60;

  constructor(
    @Inject(ConfigService) private readonly configService: ConfigService,
    @Inject(RedisService) private readonly redis: RedisService,
  ) {}

  isEnabled(): boolean {
    return Boolean(
      this.configService.get<string>("OIDC_ISSUER") &&
        this.configService.get<string>("OIDC_CLIENT_ID") &&
        this.configService.get<string>("OIDC_CLIENT_SECRET") &&
        this.configService.get<string>("OIDC_REDIRECT_URI"),
    );
  }

  async createAuthorizationRequest(): Promise<SsoAuthorizationRequest> {
    const configuration = await this.getConfiguration();
    const state = client.randomState();
    const nonce = client.randomNonce();
    const codeVerifier = client.randomPKCECodeVerifier();
    const codeChallenge = await client.calculatePKCECodeChallenge(codeVerifier);

    const url = client.buildAuthorizationUrl(configuration, {
      redirect_uri: this.configService.getOrThrow<string>("OIDC_REDIRECT_URI"),
      response_type: "code",
      scope: this.configService.get<string>("OIDC_SCOPES") ?? "openid email profile",
      state,
      nonce,
      code_challenge: codeChallenge,
      code_challenge_method: "S256",
    });

    const transaction: SsoTransaction = { state, nonce, codeVerifier };
    await this.storeTransaction(transaction);

    return { url, transaction };
  }

  async completeAuthorization(currentUrl: URL, expectedState: string): Promise<SsoProfile> {
    const transaction = await this.consumeTransaction(expectedState);

    if (!transaction) {
      throw new BadRequestException("The SSO sign-in request has expired. Please try again.");
    }

    const configuration = await this.getConfiguration();
    let claims: Record<string, unknown> | undefined;

    try {
      const tokens = await client.authorizationCodeGrant(configuration, currentUrl, {
        pkceCodeVerifier: transaction.codeVerifier,
        expectedState: transaction.state,
        expectedNonce: transaction.nonce,
      });

      claims = tokens.claims() as Record<string, unknown> | undefined;
    } catch (error) {
      this.logger.warn(`OIDC authorization code exchange failed: ${(error as Error).message}`);
      throw new UnauthorizedException("SSO sign-in failed.");
    }

    const subject = claims?.sub;
    const email = claims?.email;
    const name = claims?.name ?? claims?.preferred_username;

    if (typeof subject !== "string" || typeof email !== "string") {
      throw new UnauthorizedException("The SSO provider did not return a subject and email.");
    }

    return {
      subject,
      email: email.trim().toLowerCase(),
      displayName: typeof name === "string" && name.trim() ? name.trim() : email,
      emailVerified:
        typeof claims?.email_verified === "boolean" ? claims.email_verified : undefined,
    };
  }

  buildCallbackUrl(query: Record<string, unknown>): URL {
    const callbackUrl = new URL(this.configService.getOrThrow<string>("OIDC_REDIRECT_URI"));

    for (const [key, value] of Object.entries(query)) {
      if (typeof value === "string") {
        callbackUrl.searchParams.set(key, value);
      }
    }

    return callbackUrl;
  }

  private async getConfiguration(): Promise<client.Configuration> {
    if (!this.isEnabled()) {
      throw new ServiceUnavailableException("Institution SSO is not configured.");
    }

    this.configurationPromise ??= client.discovery(
      new URL(this.configService.getOrThrow<string>("OIDC_ISSUER")),
      this.configService.getOrThrow<string>("OIDC_CLIENT_ID"),
      this.configService.getOrThrow<string>("OIDC_CLIENT_SECRET"),
    );

    try {
      return await this.configurationPromise;
    } catch (error) {
      this.configurationPromise = undefined;
      this.logger.error(`OIDC discovery failed: ${(error as Error).message}`);
      throw new ServiceUnavailableException("Institution SSO is unavailable.");
    }
  }

  private async storeTransaction(transaction: SsoTransaction): Promise<void> {
    try {
      await this.redis.set(
        `${this.transactionPrefix}${transaction.state}`,
        JSON.stringify(transaction),
        "EX",
        this.transactionTtlSeconds,
      );
    } catch (error) {
      this.logger.error(`Could not store SSO transaction: ${(error as Error).message}`);
      throw new ServiceUnavailableException("Session store is unavailable.");
    }
  }

  private async consumeTransaction(state: string): Promise<SsoTransaction | null> {
    let raw: string | null;

    try {
      raw = await this.redis.getdel(`${this.transactionPrefix}${state}`);
    } catch (error) {
      this.logger.error(`Could not read SSO transaction: ${(error as Error).message}`);
      throw new ServiceUnavailableException("Session store is unavailable.");
    }

    if (!raw) {
      return null;
    }

    try {
      return JSON.parse(raw) as SsoTransaction;
    } catch {
      return null;
    }
  }
}
