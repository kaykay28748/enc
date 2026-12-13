import { type AuthUser, hasPermission } from "@enc/contracts";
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
    const course = (await this.prisma.course.findUnique({
      where: { id: courseId },
      select: {
        id: true,
        code: true,
        title: true,
        instructorId: true,
        archivedAt: true,
        intakeId: true,
      } as any,
    })) as any;
    if (!course) throw new NotFoundException("Course not found.");
    if (course.archivedAt) throw new ForbiddenException("This course is archived and read-only.");

    const roles = actor.roles?.length ? actor.roles : [actor.systemRole];
    const isPrivileged =
      hasPermission(roles, "course:manage") ||
      roles.includes("ADMIN") ||
      roles.includes("SYSTEM_ADMIN") ||
      roles.includes("ACADEMIC_REGISTRAR");
    if (isPrivileged)
      return {
        id: course.id,
        code: course.code,
        title: course.title,
        instructorId: course.instructorId,
      };

    if (roles.includes("INSTRUCTOR") || actor.systemRole === "INSTRUCTOR") {
      if (course.instructorId === actor.id)
        return {
          id: course.id,
          code: course.code,
          title: course.title,
          instructorId: course.instructorId,
        };
      const assigned = await this.prisma.enrollment.findFirst({
        where: { courseId, userId: actor.id, status: "ACTIVE", role: "INSTRUCTOR" },
        select: { id: true },
      });
      if (assigned)
        return {
          id: course.id,
          code: course.code,
          title: course.title,
          instructorId: course.instructorId,
        };
      const moduleAssigned = await (this.prisma as any).moduleInstructor.findFirst({
        where: { instructorId: actor.id, module: { courseId } },
        select: { id: true },
      });
      if (moduleAssigned)
        return {
          id: course.id,
          code: course.code,
          title: course.title,
          instructorId: course.instructorId,
        };
      if (course.intakeId) {
        const intakeAssigned = await (this.prisma as any).intakeEnrollment
          .findFirst({
            where: {
              intakeId: course.intakeId,
              userId: actor.id,
              status: "ACTIVE",
              role: "INSTRUCTOR",
            },
            select: { id: true },
          })
          .catch(() => null);
        if (intakeAssigned)
          return {
            id: course.id,
            code: course.code,
            title: course.title,
            instructorId: course.instructorId,
          };
        const intakeSubjectAssigned = await (this.prisma as any).intakeSubjectInstructor
          .findFirst({
            where: { instructorId: actor.id, intakeSubject: { intakeId: course.intakeId } },
            select: { id: true },
          })
          .catch(() => null);
        if (intakeSubjectAssigned)
          return {
            id: course.id,
            code: course.code,
            title: course.title,
            instructorId: course.instructorId,
          };
      }
    }

    throw new ForbiddenException("You can only manage courses assigned to you.");
  }

  async assertCanManageEnrollments(actor: AuthUser, courseId: string): Promise<ManageableCourse> {
    const roles = actor.roles?.length ? actor.roles : [actor.systemRole];
    const canManageEnrollments =
      hasPermission(roles, "enrollment:manage") ||
      roles.includes("ADMIN") ||
      roles.includes("SYSTEM_ADMIN") ||
      roles.includes("ACADEMIC_REGISTRAR");
    if (!canManageEnrollments) {
      throw new ForbiddenException(
        "Only authorized registrar/admin roles can change official course enrollments.",
      );
    }
    return this.assertCanManage(actor, courseId);
  }

  async assertCanOverseeAssessments(actor: AuthUser, courseId: string): Promise<ManageableCourse> {
    const roles = this.actorRoles(actor);
    if (!hasPermission(roles, "assessment:manage")) {
      throw new ForbiddenException("You cannot manage assessments for this course.");
    }
    if (this.hasGlobalExamOversight(roles)) return this.loadCourse(courseId, true);
    return this.assertCanManage(actor, courseId);
  }

  async assertCanApproveAssessment(actor: AuthUser, courseId: string): Promise<ManageableCourse> {
    const roles = this.actorRoles(actor);
    if (!hasPermission(roles, "assessment:approve")) {
      throw new ForbiddenException("You cannot approve assessments.");
    }
    return this.loadCourse(courseId, true);
  }

  async assertCanReadGrades(actor: AuthUser, courseId: string): Promise<ManageableCourse> {
    const roles = this.actorRoles(actor);
    if (!hasPermission(roles, "grade:read")) {
      throw new ForbiddenException("You cannot read grades for this course.");
    }
    if (this.hasGlobalGradeOversight(roles)) return this.loadCourse(courseId, false);
    return this.assertCanManage(actor, courseId);
  }

  async assertCanManageGrades(actor: AuthUser, courseId: string): Promise<ManageableCourse> {
    const roles = this.actorRoles(actor);
    if (!hasPermission(roles, "grade:manage")) {
      throw new ForbiddenException("You cannot manage grades for this course.");
    }
    if (this.hasGlobalGradeOversight(roles)) return this.loadCourse(courseId, true);
    return this.assertCanManage(actor, courseId);
  }

  async assertCanOverrideGrades(actor: AuthUser, courseId: string): Promise<ManageableCourse> {
    const roles = this.actorRoles(actor);
    if (!hasPermission(roles, "grade:override")) {
      throw new ForbiddenException("You cannot override grades for this course.");
    }
    return this.loadCourse(courseId, true);
  }

  async assertCanAccess(actor: AuthUser, courseId: string): Promise<ManageableCourse> {
    const course = (await this.prisma.course.findUnique({
      where: { id: courseId },
      select: { id: true, code: true, title: true, instructorId: true, intakeId: true } as any,
    })) as any;
    if (!course) throw new NotFoundException("Course not found.");

    const roles = actor.roles?.length ? actor.roles : [actor.systemRole];
    const canReadAny =
      hasPermission(roles, "course:read") &&
      (roles.includes("ADMIN") ||
        roles.includes("SYSTEM_ADMIN") ||
        roles.includes("ACADEMIC_REGISTRAR") ||
        roles.includes("EXAM_OFFICER") ||
        roles.includes("COMMAND_VIEWER"));
    if (canReadAny)
      return {
        id: course.id,
        code: course.code,
        title: course.title,
        instructorId: course.instructorId,
      };

    if (roles.includes("INSTRUCTOR") || actor.systemRole === "INSTRUCTOR") {
      if (course.instructorId === actor.id)
        return {
          id: course.id,
          code: course.code,
          title: course.title,
          instructorId: course.instructorId,
        };
      const enrollment = await this.prisma.enrollment.findFirst({
        where: { courseId, userId: actor.id, status: "ACTIVE", role: "INSTRUCTOR" },
        select: { id: true },
      });
      if (enrollment)
        return {
          id: course.id,
          code: course.code,
          title: course.title,
          instructorId: course.instructorId,
        };
      const moduleAssigned = await (this.prisma as any).moduleInstructor.findFirst({
        where: { instructorId: actor.id, module: { courseId } },
        select: { id: true },
      });
      if (moduleAssigned)
        return {
          id: course.id,
          code: course.code,
          title: course.title,
          instructorId: course.instructorId,
        };
      if (course.intakeId) {
        const intakeAssigned = await (this.prisma as any).intakeEnrollment
          .findFirst({
            where: {
              intakeId: course.intakeId,
              userId: actor.id,
              status: "ACTIVE",
              role: "INSTRUCTOR",
            },
            select: { id: true },
          })
          .catch(() => null);
        if (intakeAssigned)
          return {
            id: course.id,
            code: course.code,
            title: course.title,
            instructorId: course.instructorId,
          };
        const intakeSubjectAssigned = await (this.prisma as any).intakeSubjectInstructor
          .findFirst({
            where: { instructorId: actor.id, intakeSubject: { intakeId: course.intakeId } },
            select: { id: true },
          })
          .catch(() => null);
        if (intakeSubjectAssigned)
          return {
            id: course.id,
            code: course.code,
            title: course.title,
            instructorId: course.instructorId,
          };
      }
    }

    if (roles.includes("STUDENT") || actor.systemRole === "STUDENT") {
      const enrollment = await this.prisma.enrollment.findFirst({
        where: { courseId, userId: actor.id, status: "ACTIVE", role: "STUDENT" },
        select: { id: true },
      });
      if (enrollment)
        return {
          id: course.id,
          code: course.code,
          title: course.title,
          instructorId: course.instructorId,
        };
      if (course.intakeId) {
        const intakeEnrollment = await (this.prisma as any).intakeEnrollment
          .findFirst({
            where: {
              intakeId: course.intakeId,
              userId: actor.id,
              status: "ACTIVE",
              role: "STUDENT",
            },
            select: { id: true },
          })
          .catch(() => null);
        if (intakeEnrollment)
          return {
            id: course.id,
            code: course.code,
            title: course.title,
            instructorId: course.instructorId,
          };
      }
    }

    throw new NotFoundException("Course not found.");
  }

  private actorRoles(actor: AuthUser) {
    return actor.roles?.length ? actor.roles : [actor.systemRole];
  }

  private hasGlobalExamOversight(roles: AuthUser["roles"]): boolean {
    return (
      roles.includes("EXAM_OFFICER") || roles.includes("ADMIN") || roles.includes("SYSTEM_ADMIN")
    );
  }

  private hasGlobalGradeOversight(roles: AuthUser["roles"]): boolean {
    return this.hasGlobalExamOversight(roles) || roles.includes("COMMAND_VIEWER");
  }

  private async loadCourse(courseId: string, activeOnly: boolean): Promise<ManageableCourse> {
    const course = await this.prisma.course.findUnique({
      where: { id: courseId },
      select: { id: true, code: true, title: true, instructorId: true, archivedAt: true },
    });
    if (!course) throw new NotFoundException("Course not found.");
    if (activeOnly && course.archivedAt)
      throw new ForbiddenException("This course is archived and read-only.");
    return {
      id: course.id,
      code: course.code,
      title: course.title,
      instructorId: course.instructorId,
    };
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
