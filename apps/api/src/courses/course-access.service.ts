import { hasPermission, type AuthUser } from "@enc/contracts";
import { ForbiddenException, Inject, Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service.js";

export interface ManageableCourse {
  id: string;
  code: string;
  title: string;
  instructorId: string | null;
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

    const roles = actor.roles?.length ? actor.roles : [actor.systemRole];
    const isPrivileged = hasPermission(roles, "course:manage") || roles.includes("ADMIN") || roles.includes("SYSTEM_ADMIN") || roles.includes("ACADEMIC_REGISTRAR");
    if (isPrivileged) {
      const { enrollments: _enrollments, archivedAt: _archivedAt, ...manageableCourse } = course;
      return manageableCourse;
    }

    if (
      (roles.includes("INSTRUCTOR") || actor.systemRole === "INSTRUCTOR") &&
      (course.instructorId === actor.id || course.enrollments.length > 0)
    ) {
      const { enrollments: _enrollments, archivedAt: _archivedAt, ...manageableCourse } = course;
      return manageableCourse;
    }

    throw new ForbiddenException("You can only manage courses assigned to you.");
  }

  async assertCanManageEnrollments(actor: AuthUser, courseId: string): Promise<ManageableCourse> {
    const roles = actor.roles?.length ? actor.roles : [actor.systemRole];
    const canManageEnrollments = hasPermission(roles, "enrollment:manage") || roles.includes("ADMIN") || roles.includes("SYSTEM_ADMIN") || roles.includes("ACADEMIC_REGISTRAR");
    if (!canManageEnrollments) {
      throw new ForbiddenException("Only authorized registrar/admin roles can change official course enrollments.");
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

    const roles = actor.roles?.length ? actor.roles : [actor.systemRole];
    const canReadAny = hasPermission(roles, "course:read") && (roles.includes("ADMIN") || roles.includes("SYSTEM_ADMIN") || roles.includes("ACADEMIC_REGISTRAR") || roles.includes("EXAM_OFFICER") || roles.includes("COMMAND_VIEWER"));
    if (canReadAny) {
      return { id: course.id, code: course.code, title: course.title, instructorId: course.instructorId };
    }

    if ((roles.includes("INSTRUCTOR") || actor.systemRole === "INSTRUCTOR") && (course.instructorId === actor.id || course.enrollments.length > 0)) {
      return { id: course.id, code: course.code, title: course.title, instructorId: course.instructorId };
    }

    if ((roles.includes("STUDENT") || actor.systemRole === "STUDENT") && course.enrollments.length > 0) {
      return { id: course.id, code: course.code, title: course.title, instructorId: course.instructorId };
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
