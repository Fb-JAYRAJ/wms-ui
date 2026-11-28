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

export interface PalletUserRef {
  id: number;
  username: string;
}

export interface PalletRecord {
  id: number;
  pallet_number: string;
  barcode: string;
  item_name: string;
  quantity: number;
  location: string;
  status: 'stored' | 'unloaded' | string;
  loaded_at: string;
  unloaded_at: string | null;
  loaded_by: PalletUserRef | string | null;
  unloaded_by: PalletUserRef | string | null;
}

export interface LocationRecord {
  code: string;
  row: number;
  col: string;
  is_transfer_point: boolean;
  pallet: PalletRecord | null;
}

export interface LoadOperationPayload {
  pallet_number: string;
  barcode: string;
  item_name: string;
  quantity: number;
  location: string;
}

export interface UnloadOperationPayload {
  location: string;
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
