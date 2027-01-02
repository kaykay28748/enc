import { MotionConfig } from "motion/react";
import { useEffect } from "react";
import {
  createBrowserRouter,
  isRouteErrorResponse,
  Navigate,
  Outlet,
  RouterProvider,
  useLocation,
  useRouteError,
} from "react-router-dom";
import { RequireAuth } from "./auth/RequireAuth";
import { RequirePermission } from "./auth/RequirePermission";
import { RequireRole } from "./auth/RequireRole";
import { AppShell } from "./components/AppShell";
import { PageTransition } from "./components/motion";
import { AdminAuditLogs } from "./pages/AdminAuditLogs";
import { AdminSystemHealth } from "./pages/AdminSystemHealth";
import { AdminUsers } from "./pages/AdminUsers";
import { Assignments } from "./pages/Assignments";
import { ChangePassword } from "./pages/ChangePassword";
import { CourseDetail } from "./pages/CourseDetail";
import { Courses } from "./pages/Courses";
import { Dashboard } from "./pages/Dashboard";
import { ExamOfficerApprovals } from "./pages/ExamOfficerApprovals";
import { ExamOfficerAudit } from "./pages/ExamOfficerAudit";
import { ExamOfficerCorrections } from "./pages/ExamOfficerCorrections";
import { ExamOfficerDashboard } from "./pages/ExamOfficerDashboard";
import { ExamOfficerFinalGrades } from "./pages/ExamOfficerFinalGrades";
import { ExamOfficerReports } from "./pages/ExamOfficerReports";
import { ExamOfficerResultSubmissions } from "./pages/ExamOfficerResultSubmissions";
import { ExamOfficerResultsApproval } from "./pages/ExamOfficerResultsApproval";
import { Forbidden } from "./pages/Forbidden";
import { Gradebook } from "./pages/Gradebook";
import { Login } from "./pages/Login";
import { NotFound } from "./pages/NotFound";
import { OfficialResults } from "./pages/OfficialResults";
import { Profile } from "./pages/Profile";
import { Quizzes } from "./pages/Quizzes";
import { RegistrarAssignments } from "./pages/RegistrarAssignments";
import { RegistrarCourses } from "./pages/RegistrarCourses";
import { RegistrarDashboard } from "./pages/RegistrarDashboard";
import { RegistrarEnrollments } from "./pages/RegistrarEnrollments";
import { ExamOfficerExamSchedule, RegistrarExamSchedule } from "./pages/RegistrarExamSchedule";
import { RegistrarResults } from "./pages/RegistrarResults";
import { RegistrarStudents } from "./pages/RegistrarStudents";

function RouteError() {
  const error = useRouteError();
  const message = isRouteErrorResponse(error)
    ? `${error.status} ${error.statusText}`
    : "An unexpected error occurred.";
  return (
    <main className="grid min-h-dvh place-items-center bg-navy-50 px-6">
      <div className="w-full max-w-md border border-navy-200 bg-white p-6 text-center">
        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-navy-500">
          Leadership Training School
        </p>
        <h1 className="mt-3 text-2xl font-semibold text-navy-950">Something went wrong</h1>
        <p className="mt-3 text-sm leading-6 text-navy-600">{message}</p>
        <button
          type="button"
          className="btn btn-primary mt-6"
          onClick={() => {
            window.location.href = "/";
          }}
        >
          Go to dashboard
        </button>
      </div>
    </main>
  );
}

function ScrollReset() {
  const location = useLocation();
  useEffect(() => {
    void location.pathname;
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
    document.getElementById("main-content")?.scrollTo({ top: 0, left: 0, behavior: "auto" });
  }, [location.pathname]);
  return null;
}

function AppLayout() {
  return (
    <AppShell>
      <ScrollReset />
      <PageTransition>
        <Outlet />
      </PageTransition>
    </AppShell>
  );
}

const router = createBrowserRouter([
  {
    path: "/login",
    element: <Login />,
    errorElement: <RouteError />,
  },
  {
    element: <RequireAuth />,
    errorElement: <RouteError />,
    children: [
      {
        path: "change-password",
        element: <ChangePassword />,
        errorElement: <RouteError />,
      },
      {
        element: <AppLayout />,
        errorElement: <RouteError />,
        children: [
          {
            index: true,
            element: <Dashboard />,
          },
          {
            path: "403",
            element: <Forbidden />,
          },
          {
            path: "courses",
            element: (
              <RequireRole
                requiredRole={["ACADEMIC_REGISTRAR", "EXAM_OFFICER", "INSTRUCTOR", "STUDENT"]}
              >
                <Courses />
              </RequireRole>
            ),
          },
          {
            path: "courses/:courseId",
            element: (
              <RequireRole
                requiredRole={["ACADEMIC_REGISTRAR", "EXAM_OFFICER", "INSTRUCTOR", "STUDENT"]}
              >
                <CourseDetail />
              </RequireRole>
            ),
          },
          {
            path: "assignments",
            element: (
              <RequireRole requiredRole={["INSTRUCTOR", "STUDENT"]}>
                <Assignments />
              </RequireRole>
            ),
          },
          {
            path: "quizzes",
            element: (
              <RequireRole
                requiredRole={["ACADEMIC_REGISTRAR", "EXAM_OFFICER", "INSTRUCTOR", "STUDENT"]}
              >
                <Quizzes />
              </RequireRole>
            ),
          },
          {
            path: "gradebook",
            element: (
              <RequireRole requiredRole={["EXAM_OFFICER", "INSTRUCTOR", "STUDENT"]}>
                <Gradebook />
              </RequireRole>
            ),
          },
          {
            path: "official-results",
            element: (
              <RequireRole requiredRole={["STUDENT"]}>
                <OfficialResults />
              </RequireRole>
            ),
          },
          {
            path: "profile",
            element: <Profile />,
          },
          {
            path: "exam-officer",
            element: (
              <RequirePermission requiredPermissions={["assessment:approve"]}>
                <ExamOfficerDashboard />
              </RequirePermission>
            ),
          },
          {
            path: "exam-officer/approvals",
            element: (
              <RequirePermission requiredPermissions={["assessment:approve"]}>
                <ExamOfficerApprovals />
              </RequirePermission>
            ),
          },
          {
            path: "exam-officer/exam-schedule",
            element: (
              <RequirePermission requiredPermissions={["exam:schedule"]}>
                <ExamOfficerExamSchedule />
              </RequirePermission>
            ),
          },
          {
            path: "exam-officer/results-submissions",
            element: (
              <RequirePermission requiredPermissions={["results:read"]}>
                <ExamOfficerResultSubmissions />
              </RequirePermission>
            ),
          },
          {
            path: "exam-officer/final-grades",
            element: (
              <RequirePermission requiredPermissions={["results:verify"]}>
                <ExamOfficerFinalGrades />
              </RequirePermission>
            ),
          },
          {
            path: "exam-officer/results-approval",
            element: (
              <RequirePermission requiredPermissions={["results:approve"]}>
                <ExamOfficerResultsApproval />
              </RequirePermission>
            ),
          },
          {
            path: "exam-officer/reports",
            element: (
              <RequirePermission requiredPermissions={["results:read"]}>
                <ExamOfficerReports />
              </RequirePermission>
            ),
          },
          {
            path: "exam-officer/corrections",
            element: (
              <RequirePermission requiredPermissions={["results:verify"]}>
                <ExamOfficerCorrections />
              </RequirePermission>
            ),
          },
          {
            path: "exam-officer/audit",
            element: (
              <RequirePermission requiredPermissions={["audit:read"]}>
                <ExamOfficerAudit />
              </RequirePermission>
            ),
          },
          {
            path: "registrar",
            element: (
              <RequirePermission requiredPermissions={["course:structure_read"]}>
                <RegistrarDashboard />
              </RequirePermission>
            ),
          },
          {
            path: "registrar/students",
            element: (
              <RequirePermission requiredPermissions={["candidate:register"]}>
                <RegistrarStudents />
              </RequirePermission>
            ),
          },
          {
            path: "registrar/courses",
            element: (
              <RequirePermission
                requiredPermissions={[
                  "course:structure_read",
                  "course:structure_manage",
                  "term:create",
                ]}
              >
                <RegistrarCourses />
              </RequirePermission>
            ),
          },
          {
            path: "registrar/enrollments",
            element: (
              <RequirePermission requiredPermissions={["enrollment:manage"]}>
                <RegistrarEnrollments />
              </RequirePermission>
            ),
          },
          {
            path: "registrar/assignments",
            element: (
              <RequirePermission requiredPermissions={["course:structure_read"]}>
                <RegistrarAssignments />
              </RequirePermission>
            ),
          },
          {
            path: "registrar/exam-schedule",
            element: (
              <RequirePermission requiredPermissions={["exam:schedule"]}>
                <RegistrarExamSchedule />
              </RequirePermission>
            ),
          },
          {
            path: "registrar/results",
            element: (
              <RequirePermission requiredPermissions={["results:read"]}>
                <RegistrarResults />
              </RequirePermission>
            ),
          },
          {
            path: "admin/users",
            element: (
              <RequirePermission requiredPermissions={["user:read"]}>
                <AdminUsers />
              </RequirePermission>
            ),
          },
          {
            path: "admin/audit-logs",
            element: (
              <RequirePermission requiredPermissions={["audit:read"]}>
                <AdminAuditLogs />
              </RequirePermission>
            ),
          },
          {
            path: "admin/system-health",
            element: (
              <RequirePermission requiredPermissions={["system:health_read"]}>
                <AdminSystemHealth />
              </RequirePermission>
            ),
          },
          {
            path: "admin",
            element: <Navigate to="/admin/users" replace />,
          },
          {
            path: "*",
            element: <NotFound />,
          },
        ],
      },
    ],
  },
]);

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <RouterProvider router={router} />
    </MotionConfig>
  );
}
