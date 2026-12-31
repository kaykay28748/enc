import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { AdminModule } from "./admin/admin.module.js";
import { AssignmentsModule } from "./assignments/assignments.module.js";
import { AuthModule } from "./auth/auth.module.js";
import { AdminBootstrapService } from "./bootstrap/admin-bootstrap.service.js";
import { validateEnv } from "./config/env.js";
import { ContentModule } from "./content/content.module.js";
import { CoursesModule } from "./courses/courses.module.js";
import { EnrollmentsModule } from "./enrollments/enrollments.module.js";
import { ExamOfficerModule } from "./exam-officer/exam-officer.module.js";
import { FilesModule } from "./files/files.module.js";
import { HealthModule } from "./health/health.module.js";
import { PrismaModule } from "./prisma/prisma.module.js";
import { RedisModule } from "./redis/redis.module.js";
import { RegistrarModule } from "./registrar/registrar.module.js";
import { SectionsModule } from "./sections/sections.module.js";
import { TermsModule } from "./terms/terms.module.js";
import { UsersModule } from "./users/users.module.js";

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      envFilePath: [".env", "../../.env"],
      validate: validateEnv,
    }),
    PrismaModule,
    RedisModule,
    AuthModule,
    AdminModule,
    RegistrarModule,
    UsersModule,
    TermsModule,
    CoursesModule,
    SectionsModule,
    EnrollmentsModule,
    ContentModule,
    AssignmentsModule,
    FilesModule,
    ExamOfficerModule,
    HealthModule,
  ],
  providers: [AdminBootstrapService],
})
export class AppModule {}
