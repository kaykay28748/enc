import { createBrowserRouter, Outlet, RouterProvider } from "react-router-dom";
import { RequireAuth } from "./auth/RequireAuth";
import { RequireRole } from "./auth/RequireRole";
import { AppShell } from "./components/AppShell";
import { AdminUsers } from "./pages/AdminUsers";
import { Assignments } from "./pages/Assignments";
import { CourseDetail } from "./pages/CourseDetail";
import { Courses } from "./pages/Courses";
import { Dashboard } from "./pages/Dashboard";
import { Gradebook } from "./pages/Gradebook";
import { Login } from "./pages/Login";
import { NotFound } from "./pages/NotFound";
import { Quizzes } from "./pages/Quizzes";

function AppLayout() {
  return (
    <AppShell>
      <Outlet />
    </AppShell>
  );
}

const router = createBrowserRouter([
  {
    path: "/login",
    element: <Login />,
  },
  {
    element: <RequireAuth />,
    children: [
      {
        element: <AppLayout />,
        children: [
          {
            index: true,
            element: <Dashboard />,
          },
          {
            path: "courses",
            element: (
              <RequireRole requiredRole={["ACADEMIC_REGISTRAR", "EXAM_OFFICER", "COMMAND_VIEWER", "INSTRUCTOR", "STUDENT", "ADMIN"]}>
                <Courses />
              </RequireRole>
            ),
          },
          {
            path: "courses/:courseId",
            element: (
              <RequireRole requiredRole={["ACADEMIC_REGISTRAR", "EXAM_OFFICER", "COMMAND_VIEWER", "INSTRUCTOR", "STUDENT", "ADMIN"]}>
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
              <RequireRole requiredRole={["ACADEMIC_REGISTRAR", "EXAM_OFFICER", "INSTRUCTOR", "STUDENT"]}>
                <Quizzes />
              </RequireRole>
            ),
          },
          {
            path: "gradebook",
            element: (
              <RequireRole requiredRole={["EXAM_OFFICER", "COMMAND_VIEWER", "INSTRUCTOR", "STUDENT"]}>
                <Gradebook />
              </RequireRole>
            ),
          },
          {
            path: "admin",
            element: (
              <RequireRole requiredRole={["SYSTEM_ADMIN", "ADMIN"]}>
                <AdminUsers />
              </RequireRole>
            ),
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
  return <RouterProvider router={router} />;
}
