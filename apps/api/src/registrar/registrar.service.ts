import type {
  AuthUser,
  ExamSchedule,
  ExamScheduleList,
  IntakeAssignments,
  ReplaceModuleInstructorsInput,
  UpdateExamScheduleInput,
} from "@enc/contracts";
import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { writeAuditEvent } from "../common/audit-event.js";
import { PrismaService } from "../prisma/prisma.service.js";

const FOUR_HOURS_MS = 4 * 60 * 60 * 1000;
const TWO_HOURS_MS = 2 * 60 * 60 * 1000;

@Injectable()
export class RegistrarService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async listIntakeAssignments(intakeId: string): Promise<IntakeAssignments> {
    const intake = await this.findIntake(intakeId);
    const modules = await this.prisma.module.findMany({
      where: { courseId: intake.courseId },
      orderBy: { position: "asc" },
      select: {
        id: true,
        title: true,
        position: true,
        instructorAssignments: {
          where: { intakeId },
          orderBy: { createdAt: "asc" },
          select: {
            instructor: {
              select: {
                id: true,
                displayName: true,
                rank: true,
                serviceNumber: true,
              },
            },
          },
        },
      },
    });

    return {
      intake: {
        id: intake.id,
        code: intake.code,
        name: intake.name,
        status: intake.status,
        course: intake.course,
      },
      modules: modules.map((module) => ({
        id: module.id,
        title: module.title,
        position: module.position,
        instructors: module.instructorAssignments.map(({ instructor }) => instructor),
      })),
    };
  }

  async replaceModuleInstructors(
    actor: AuthUser,
    intakeId: string,
    moduleId: string,
    input: ReplaceModuleInstructorsInput,
  ): Promise<IntakeAssignments> {
    const intake = await this.findIntake(intakeId);
    this.assertNotArchived(intake.status);

    const module = await this.prisma.module.findFirst({
      where: { id: moduleId, courseId: intake.courseId },
      select: { id: true },
    });
    if (!module) {
      throw new NotFoundException("Module not found in this intake's course.");
    }

    if (input.instructorIds.length > 0) {
      const instructors = await this.prisma.user.findMany({
        where: {
          id: { in: input.instructorIds },
          isActive: true,
          OR: [
            { systemRole: "INSTRUCTOR" },
            { userRoles: { some: { role: "INSTRUCTOR" } } },
          ],
        },
        select: { id: true },
      });
      if (instructors.length !== input.instructorIds.length) {
        throw new BadRequestException("Each assigned user must be an active instructor.");
      }
    }

    await this.prisma.$transaction(async (transaction) => {
      const currentIntake = await transaction.intake.findUnique({
        where: { id: intakeId },
        select: { status: true },
      });
      if (!currentIntake) {
        throw new NotFoundException("Intake not found.");
      }
      this.assertNotArchived(currentIntake.status);

      const current = await transaction.intakeModuleInstructor.findMany({
        where: { intakeId, moduleId },
        select: { instructorId: true },
      });
      const before = current.map(({ instructorId }) => instructorId).sort();
      const after = [...input.instructorIds].sort();
      if (before.length === after.length && before.every((id, index) => id === after[index])) {
        return;
      }

      await transaction.intakeModuleInstructor.deleteMany({ where: { intakeId, moduleId } });
      if (input.instructorIds.length > 0) {
        await transaction.intakeModuleInstructor.createMany({
          data: input.instructorIds.map((instructorId) => ({
            intakeId,
            moduleId,
            instructorId,
          })),
        });
      }

      await writeAuditEvent(
        transaction,
        actor,
        "registrar.module_instructors_replaced",
        "Module",
        moduleId,
        { intakeId, before, after },
      );
    });

    return this.listIntakeAssignments(intakeId);
  }

  async listExamSchedules(): Promise<ExamScheduleList> {
    const schedules = await this.prisma.examSchedule.findMany({
      include: {
        intake: {
          select: {
            id: true,
            code: true,
            name: true,
            status: true,
            course: { select: { code: true, title: true } },
          },
        },
        assessment: {
          select: {
            id: true,
            title: true,
            course: { select: { code: true, title: true } },
          },
        },
      },
      orderBy: [{ startAt: "asc" }, { id: "asc" }],
    });

    return {
      items: schedules.map((schedule) => {
        const conflictsWith = schedules
          .filter(
            (other) =>
              other.id !== schedule.id &&
              other.intakeId === schedule.intakeId &&
              other.startAt.getTime() <= schedule.endAt.getTime() + FOUR_HOURS_MS &&
              other.endAt.getTime() >= schedule.startAt.getTime() - FOUR_HOURS_MS,
          )
          .map(({ id }) => id);

        return this.toExamSchedule(schedule, conflictsWith);
      }),
    };
  }

  async updateExamSchedule(
    actor: AuthUser,
    examId: string,
    input: UpdateExamScheduleInput,
  ): Promise<ExamSchedule> {
    const existing = await this.prisma.examSchedule.findUnique({
      where: { id: examId },
      select: {
        id: true,
        startAt: true,
        endAt: true,
        durationMinutes: true,
        venue: true,
        lockStatus: true,
        intake: { select: { id: true, status: true } },
      },
    });
    if (!existing) {
      throw new NotFoundException("Exam schedule not found.");
    }
    this.assertNotArchived(existing.intake.status);

    const startAt = new Date(input.startAt);
    const endAt = new Date(input.endAt);
    const hasChanged =
      existing.startAt.getTime() !== startAt.getTime() ||
      existing.endAt.getTime() !== endAt.getTime() ||
      existing.durationMinutes !== input.durationMinutes ||
      existing.venue !== input.venue;

    if (hasChanged) {
      await this.prisma.$transaction(async (transaction) => {
        const current = await transaction.examSchedule.findUnique({
          where: { id: examId },
          select: {
            id: true,
            startAt: true,
            endAt: true,
            durationMinutes: true,
            venue: true,
            lockStatus: true,
            intake: { select: { id: true, status: true } },
          },
        });
        if (!current) {
          throw new NotFoundException("Exam schedule not found.");
        }
        this.assertNotArchived(current.intake.status);

        const startsWithinTwoHours =
          current.startAt.getTime() >= Date.now() &&
          current.startAt.getTime() - Date.now() <= TWO_HOURS_MS;
        if (
          current.lockStatus === "APPROVED_LOCKED" &&
          startsWithinTwoHours &&
          !input.reason?.trim()
        ) {
          throw new BadRequestException(
            "A reason is required to reschedule a locked exam within two hours of its start.",
          );
        }

        await transaction.examSchedule.update({
          where: { id: examId },
          data: { startAt, endAt, durationMinutes: input.durationMinutes, venue: input.venue },
        });
        await writeAuditEvent(
          transaction,
          actor,
          "registrar.exam_schedule_updated",
          "ExamSchedule",
          examId,
          {
            intakeId: current.intake.id,
            before: {
              startAt: current.startAt.toISOString(),
              endAt: current.endAt.toISOString(),
              durationMinutes: current.durationMinutes,
              venue: current.venue,
            },
            after: {
              startAt: startAt.toISOString(),
              endAt: endAt.toISOString(),
              durationMinutes: input.durationMinutes,
              venue: input.venue,
            },
            reason: input.reason ?? null,
          },
        );
      });
    }

    const result = await this.listExamSchedules();
    const updated = result.items.find(({ id }) => id === examId);
    if (!updated) {
      throw new NotFoundException("Exam schedule not found.");
    }
    return updated;
  }

  private async findIntake(intakeId: string) {
    const intake = await this.prisma.intake.findUnique({
      where: { id: intakeId },
      select: {
        id: true,
        courseId: true,
        code: true,
        name: true,
        status: true,
        course: { select: { id: true, code: true, title: true } },
      },
    });
    if (!intake) {
      throw new NotFoundException("Intake not found.");
    }
    return intake;
  }

  private assertNotArchived(status: string): void {
    if (status === "ARCHIVED") {
      throw new ConflictException("This intake is archived and read-only.");
    }
  }

  private toExamSchedule(
    schedule: {
      id: string;
      assessmentId: string;
      startAt: Date;
      endAt: Date;
      durationMinutes: number;
      venue: string;
      lockStatus: "DRAFT" | "APPROVED_LOCKED";
      intake: {
        id: string;
        code: string;
        name: string;
        status: "UPCOMING" | "ACTIVE" | "COMPLETED" | "ARCHIVED";
      };
      assessment: {
        title: string;
        course: { code: string; title: string };
      };
    },
    conflictsWith: string[],
  ): ExamSchedule {
    return {
      id: schedule.id,
      assessmentId: schedule.assessmentId,
      examTitle: schedule.assessment.title,
      intake: schedule.intake,
      course: schedule.assessment.course,
      startAt: schedule.startAt.toISOString(),
      endAt: schedule.endAt.toISOString(),
      durationMinutes: schedule.durationMinutes,
      venue: schedule.venue,
      lockStatus: schedule.lockStatus,
      hasConflict: conflictsWith.length > 0,
      conflictsWith,
    };
  }
}
