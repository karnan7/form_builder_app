import { Navigate, Route, Routes } from "react-router";
import { lazy, Suspense } from "react";

import { FLAGS } from "./lib/flags";

import Login from "./pages/Login";
import Register from "./pages/Register";
import { GuestRoute, ProtectedRoute } from "./components/auth/RouteGuards";
import { PageLoader } from "./components/ui/Feedback";
import Dashboard from "./pages/Dashboard";
import DashboardLayout from "./Layout/DashboardLayout";
import NotFound from "./pages/NotFound";

const Templates = lazy(() => import("./pages/Templates"));
const Settings = lazy(() => import("./pages/Settings"));
const MyForms = lazy(() => import("./pages/MyForms"));
const Builder = lazy(() => import("./pages/Builder"));
const PublicForm = lazy(() => import("./pages/PublicForm"));
const Responses = lazy(() => import("./pages/Responses"));
const Analytics = lazy(() => import("./pages/Analytics"));
const Insights = lazy(() => import("./pages/Insights"));

function App() {
  return (
    <Suspense fallback={<PageLoader fullScreen />}>
      <Routes>
        {/* Public auth */}
        <Route element={<GuestRoute />}>
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
        </Route>
        {/* Neither guard: a stranger and a signed-in user both just fill it in. */}
        <Route path="/f/:slug" element={<PublicForm />} />

        <Route element={<ProtectedRoute />}>
          {/* Full-screen: the builder has its own chrome, not the dashboard shell. */}
          <Route path="/builder/:id" element={<Builder />} />
          <Route element={<DashboardLayout />}>
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/templates" element={<Templates />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="/forms" element={<MyForms />} />
            <Route path="/forms/:id/responses" element={<Responses />} />
            <Route path="/forms/:id/analytics" element={<Analytics />} />
            {/* Flagged off: the path falls through to NotFound, same as a typo. */}
            {FLAGS.insights && (
              <Route path="/insights" element={<Insights />} />
            )}
          </Route>
        </Route>

        <Route path="/" element={<Navigate to="/dashboard" replace />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Suspense>
  );
}

export default App;
