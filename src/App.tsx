import { Navigate, Route, Routes } from 'react-router';
import { AuthProvider } from './auth/AuthContext';
import { GuestOnlyRoute, RequireAuth, RoleRoute } from './auth/RouteGuards';
import { AppShellLayout } from './components/AppShellLayout';
import { DashboardPage } from './pages/DashboardPage';
import { LoginPage } from './pages/LoginPage';
import { MapPage } from './pages/MapPage';
import { ShuttlePage } from './pages/ShuttlePage';
import { UsersPage } from './pages/UsersPage';

export function AppRoutes() {
  return (
    <Routes>
      <Route
        path="/login"
        element={
          <GuestOnlyRoute>
            <LoginPage />
          </GuestOnlyRoute>
        }
      />

      <Route element={<RequireAuth />}>
        <Route element={<AppShellLayout />}>
          <Route index element={<Navigate to="/map" replace />} />
          <Route path="/map" element={<MapPage />} />
          <Route path="/shuttle" element={<ShuttlePage />} />
          <Route
            path="/dashboard"
            element={
              <RoleRoute allowedRoles={['admin', 'auditor']}>
                <DashboardPage />
              </RoleRoute>
            }
          />
          <Route
            path="/users"
            element={
              <RoleRoute allowedRoles={['admin']}>
                <UsersPage />
              </RoleRoute>
            }
          />
          <Route path="*" element={<Navigate to="/map" replace />} />
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/map" replace />} />
    </Routes>
  );
}

export function App() {
  return (
    <AuthProvider>
      <AppRoutes />
    </AuthProvider>
  );
}

export default App;
