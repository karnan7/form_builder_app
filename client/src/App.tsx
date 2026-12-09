import { Navigate, Route, Routes } from "react-router";
import { Suspense } from "react";

import Login from "./pages/Login";
import Register from "./pages/Register";
import { GuestRoute, ProtectedRoute } from "./components/auth/RouteGuards";
import { PageLoader } from "./components/ui/Feedback";
import Dashboard from "./pages/Dashboard";
import DashboardLayout from "./Layout/DashboardLayout";
import Templates from "./pages/Templates";
import Settings from "./pages/Settings";
import MyForms from "./pages/MyForms";

function App() {
  return (
    <Suspense fallback={<PageLoader fullScreen />}>
      <Routes>
        {/* Public auth */}
        <Route element={<GuestRoute />}>
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
        </Route>
        <Route element={<ProtectedRoute />}>
          <Route element={<DashboardLayout />}>
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/templates" element={<Templates />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="/forms" element={<MyForms />} />
          </Route>
        </Route>

        <Route path="/" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </Suspense>
  );
}

export default App;
