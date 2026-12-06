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
            element: <Courses />,
          },
          {
            path: "courses/:courseId",
            element: <CourseDetail />,
          },
          {
            path: "assignments",
            element: <Assignments />,
          },
          {
            path: "quizzes",
            element: <Quizzes />,
          },
          {
            path: "gradebook",
            element: <Gradebook />,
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
