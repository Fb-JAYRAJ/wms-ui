import type { ReactNode } from 'react';
import { Center, Loader } from '@mantine/core';
import { Navigate, Outlet, useLocation } from 'react-router';
import type { UserRole } from '../api/types';
import { useAuth } from './AuthContext';
import { canAccessRoles, canRoleVisitPath } from './roles';

interface RedirectLocationState {
  from?: {
    pathname: string;
    search?: string;
  };
}

function FullPageLoader() {
  return (
    <Center mih="100vh">
      <Loader aria-label="Loading session" />
    </Center>
  );
}

export function RequireAuth() {
  const { isAuthenticated, isInitializing } = useAuth();
  const location = useLocation();

  if (isInitializing) {
    return <FullPageLoader />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  return <Outlet />;
}

export function RoleRoute({
  allowedRoles,
  children,
}: {
  allowedRoles: readonly UserRole[];
  children: ReactNode;
}) {
  const { user } = useAuth();

  if (!canAccessRoles(user?.role, allowedRoles)) {
    return <Navigate to="/map" replace />;
  }

  return <>{children}</>;
}

export function GuestOnlyRoute({ children }: { children: ReactNode }) {
  const { user, isAuthenticated, isInitializing } = useAuth();
  const location = useLocation();

  if (isInitializing) {
    return <FullPageLoader />;
  }

  if (isAuthenticated) {
    const state = location.state as RedirectLocationState | null;
    const fromPathname = state?.from?.pathname;
    const fromPath =
      fromPathname && canRoleVisitPath(user?.role, fromPathname)
        ? `${fromPathname}${state?.from?.search ?? ''}`
        : '/map';
    return <Navigate to={fromPath} replace />;
  }

  return <>{children}</>;
}
