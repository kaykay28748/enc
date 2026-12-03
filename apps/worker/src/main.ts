import { notificationJobSchema } from "@enc/contracts";
import { Worker } from "bullmq";

const connection = {
  host: process.env.REDIS_HOST ?? "localhost",
  port: Number(process.env.REDIS_PORT ?? 6379),
};

const worker = new Worker(
  "notifications",
  async (job) => {
    const notification = notificationJobSchema.parse(job.data);
    console.log(`[worker] Would send ${notification.type} notification to ${notification.to}`);
  },
  { connection },
);

worker.on("completed", (job) => {
  console.log(`[worker] Completed job ${job.id}`);
});

worker.on("failed", (job, error) => {
  console.error(`[worker] Job ${job?.id ?? "unknown"} failed`, error);
});

async function shutdown(signal: string) {
  console.log(`[worker] Received ${signal}, closing`);
  await worker.close();
  process.exit(0);
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
