export type UserRole = 'admin' | 'auditor' | 'technician';

export interface AuthUser {
  id: number;
  username: string;
  role: UserRole;
}

export interface LoginPayload {
  username: string;
  password: string;
}

export interface LoginResponse {
  access: string;
  refresh: string;
  user: AuthUser;
}

export interface RefreshResponse {
  access: string;
}

export interface ApiErrorShape {
  detail: string;
  code: string;
  field_errors: Record<string, string[]>;
}

export interface DashboardHistoryPoint {
  date: string;
  occupied: number;
  free: number;
}

export interface DashboardSummary {
  capacity: number;
  occupied: number;
  free: number;
  history: DashboardHistoryPoint[];
  recent_movements: unknown[];
  pallets_summary: Record<string, unknown>;
}
