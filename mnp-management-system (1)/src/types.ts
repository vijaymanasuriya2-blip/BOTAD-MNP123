export interface CustomerRequest {
  id: string; // generated sequential unique ID like "1", "2", "3"
  name: string;
  mobile: string;
  current_sim: string;
  port_sim: string;
  recharge_status: string;
  latitude: number;
  longitude: number;
  city: string;
  address: string;
  state?: string;
  pincode?: string;
  request_status: 'Pending' | 'On Going' | 'Confirmed';
  assigned_staff: string | null; // staff member's gmail address or ID
  assigned_staff_name: string | null;
  created_at: string;
}

export interface RechargeOption {
  id: string;
  label: string;
  active: boolean;
  sort_order: number;
}

export interface StaffMember {
  id: string;
  name: string;
  mobile: string;
  gmail: string;
  verified: boolean;
  active: boolean;
  latitude?: number; // optionally simulated for real-time tracking
  longitude?: number;
}

export interface SimOperator {
  id: string;
  name: string;
}

export interface OTPResponse {
  success: boolean;
  otp?: string; // and in development mode, we can return the OTP directly for ease of preview!
  message: string;
}
