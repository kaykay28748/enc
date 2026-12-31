import type { Readable } from "node:stream";
import {
  CreateBucketCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { Inject, Injectable, Logger, type OnModuleDestroy } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";

@Injectable()
export class StorageService implements OnModuleDestroy {
  private readonly logger = new Logger(StorageService.name);
  private readonly client: S3Client;
  private readonly bucketName: string;
  private bucketReady: Promise<void> | null = null;

  constructor(@Inject(ConfigService) config: ConfigService) {
    const isDev = (config.get<string>("NODE_ENV") ?? "development") !== "production";
    const endpoint =
      config.get<string>("S3_ENDPOINT") ?? (isDev ? "http://localhost:9000" : undefined);
    const accessKeyId =
      config.get<string>("S3_ACCESS_KEY_ID") ?? (isDev ? "minioadmin" : undefined);
    const secretAccessKey =
      config.get<string>("S3_SECRET_ACCESS_KEY") ?? (isDev ? "minioadmin" : undefined);

    this.bucketName = config.get<string>("S3_BUCKET") ?? (isDev ? "enc-lms" : "enc-lms");
    this.client = new S3Client({
      region: config.get<string>("S3_REGION") ?? "us-east-1",
      ...(endpoint ? { endpoint } : {}),
      forcePathStyle: config.get<boolean>("S3_FORCE_PATH_STYLE") ?? true,
      ...(accessKeyId && secretAccessKey ? { credentials: { accessKeyId, secretAccessKey } } : {}),
    });
  }

  onModuleDestroy(): void {
    this.client.destroy();
  }

  async ensureBucket(): Promise<void> {
    if (!this.bucketReady) {
      this.bucketReady = this.createBucketIfMissing().catch((error) => {
        this.bucketReady = null;
        throw error;
      });
    }
    return this.bucketReady;
  }

  private async createBucketIfMissing(): Promise<void> {
    try {
      await this.client.send(new HeadBucketCommand({ Bucket: this.bucketName }));
      return;
    } catch (error) {
      const status = (error as { $metadata?: { httpStatusCode?: number } })?.$metadata
        ?.httpStatusCode;
      const name = (error as { name?: string })?.name;
      if (status !== 404 && name !== "NotFound" && name !== "NoSuchBucket") {
        throw error;
      }
    }

    try {
      await this.client.send(new CreateBucketCommand({ Bucket: this.bucketName }));
      this.logger.log(`Created object storage bucket "${this.bucketName}".`);
    } catch (error) {
      const name = (error as { name?: string })?.name;
      if (name !== "BucketAlreadyExists" && name !== "BucketAlreadyOwnedByYou") {
        throw error;
      }
    }
  }

  async checkHealth(): Promise<void> {
    await this.ensureBucket();
    await this.client.send(new HeadBucketCommand({ Bucket: this.bucketName }), {
      abortSignal: AbortSignal.timeout(3_000),
    });
  }

  async putObject(key: string, body: Buffer, contentType: string): Promise<void> {
    await this.ensureBucket();
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucketName,
        Key: key,
        Body: body,
        ContentType: contentType,
      }),
    );
  }

  async getObjectStream(
    key: string,
  ): Promise<{ stream: Readable; contentLength?: number; contentType?: string }> {
    await this.ensureBucket();
    const response = await this.client.send(
      new GetObjectCommand({ Bucket: this.bucketName, Key: key }),
    );
    if (!response.Body) {
      throw new Error(`Object "${key}" had an empty response body.`);
    }
    const stream = response.Body as unknown as Readable;
    return {
      stream,
      ...(response.ContentLength !== undefined ? { contentLength: response.ContentLength } : {}),
      ...(response.ContentType ? { contentType: response.ContentType } : {}),
    };
  }

  async deleteObject(key: string): Promise<void> {
    try {
      await this.client.send(new DeleteObjectCommand({ Bucket: this.bucketName, Key: key }));
    } catch (error) {
      this.logger.warn(`Failed to delete object "${key}": ${(error as Error).message}`);
    }
  }
}
