import type { UserRole } from '../api/types';

export interface NavItemConfig {
  label: string;
  path: string;
  roles: readonly UserRole[];
}

export const NAV_ITEMS: readonly NavItemConfig[] = [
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
