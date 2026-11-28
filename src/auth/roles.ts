import type { UserRole } from '../api/types';

export interface NavItemConfig {
  label: string;
  path: string;
  roles: readonly UserRole[];
}

const NAV_ITEMS: readonly NavItemConfig[] = [
  {
    label: 'Warehouse Map',
    path: '/map',
    roles: ['admin', 'auditor', 'technician'],
  },
  {
    label: 'Shuttle Status',
    path: '/shuttle',
    roles: ['admin', 'auditor', 'technician'],
  },
  {
    label: 'Dashboard',
    path: '/dashboard',
    roles: ['admin', 'auditor'],
  },
  {
    label: 'Users',
    path: '/users',
    roles: ['admin'],
  },
];

export function canAccessRoles(
  role: UserRole | undefined,
  allowedRoles: readonly UserRole[],
): boolean {
  if (!role) {
    return false;
  }
  return allowedRoles.includes(role);
}

export function getNavItemsForRole(role: UserRole | undefined): NavItemConfig[] {
  return NAV_ITEMS.filter((item) => canAccessRoles(role, item.roles));
}

export function canRoleVisitPath(
  role: UserRole | undefined,
  pathname: string | undefined,
): boolean {
  if (!role || !pathname || pathname === '/login') {
    return false;
  }
  const normalized = pathname.replace(/\/+$/, '') || '/';
  const match = NAV_ITEMS.find((item) => item.path === normalized);
  if (!match) {
    return true;
  }
  return canAccessRoles(role, match.roles);
}
