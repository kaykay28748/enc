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
        archivedAt: true,
        enrollments: {
          where: {
            userId: actor.id,
            status: "ACTIVE",
            role: "INSTRUCTOR",
          },
          select: { id: true },
          take: 1,
        },
      },
    });

    if (!course) {
      throw new NotFoundException("Course not found.");
    }

    if (course.archivedAt) {
      throw new ForbiddenException("This course is archived and read-only.");
    }

    if (actor.systemRole === "ADMIN") {
      const { enrollments: _enrollments, archivedAt: _archivedAt, ...manageableCourse } = course;
      return manageableCourse;
    }

    if (
      actor.systemRole === "INSTRUCTOR" &&
      (course.instructorId === actor.id || course.enrollments.length > 0)
    ) {
      const { enrollments: _enrollments, archivedAt: _archivedAt, ...manageableCourse } = course;
      return manageableCourse;
    }

    throw new ForbiddenException("You can only manage courses assigned to you.");
  }

  async assertCanManageEnrollments(actor: AuthUser, courseId: string): Promise<ManageableCourse> {
    if (actor.systemRole !== "ADMIN") {
      throw new ForbiddenException("Only administrators can change official course enrollments.");
    }

    return this.assertCanManage(actor, courseId);
  }

  async assertCanAccess(actor: AuthUser, courseId: string): Promise<ManageableCourse> {
    const course = await this.prisma.course.findUnique({
      where: { id: courseId },
      select: {
        id: true,
        code: true,
        title: true,
        instructorId: true,
        enrollments: {
          where: { userId: actor.id, status: "ACTIVE" },
          select: { id: true, role: true },
          take: 1,
        },
      },
    });

    if (!course) {
      throw new NotFoundException("Course not found.");
    }

    if (actor.systemRole === "ADMIN") {
      return {
        id: course.id,
        code: course.code,
        title: course.title,
        instructorId: course.instructorId,
      };
    }

    if (
      actor.systemRole === "INSTRUCTOR" &&
      (course.instructorId === actor.id || course.enrollments.length > 0)
    ) {
      return {
        id: course.id,
        code: course.code,
        title: course.title,
        instructorId: course.instructorId,
      };
    }

    if (actor.systemRole === "STUDENT" && course.enrollments.length > 0) {
      return {
        id: course.id,
        code: course.code,
        title: course.title,
        instructorId: course.instructorId,
      };
    }

    throw new NotFoundException("Course not found.");
  }

  async assertCanSubmit(actor: AuthUser, courseId: string): Promise<void> {
    if (actor.systemRole !== "STUDENT") {
      throw new ForbiddenException("Only students can submit assignments.");
    }
    const enrollment = await this.prisma.enrollment.findFirst({
      where: { courseId, userId: actor.id, status: "ACTIVE", role: "STUDENT" },
      select: { id: true },
    });
    if (!enrollment) {
      throw new ForbiddenException("You are not enrolled in this course.");
    }
  }
}
