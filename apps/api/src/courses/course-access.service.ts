import type { AuthUser } from "@enc/contracts";
import { ForbiddenException, Inject, Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service.js";

export interface ManageableCourse {
  id: string;
  code: string;
  title: string;
  instructorId: string;
}

@Injectable()
export class CourseAccessService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async assertCanManage(actor: AuthUser, courseId: string): Promise<ManageableCourse> {
    const course = await this.prisma.course.findUnique({
      where: { id: courseId },
      select: {
        id: true,
        code: true,
        title: true,
        instructorId: true,
      },
    });

    if (!course) {
      throw new NotFoundException("Course not found.");
    }

    if (actor.systemRole === "ADMIN") {
      return course;
    }

    if (actor.systemRole === "INSTRUCTOR" && course.instructorId === actor.id) {
      return course;
    }

    throw new ForbiddenException("You can only manage courses assigned to you.");
  }
}
