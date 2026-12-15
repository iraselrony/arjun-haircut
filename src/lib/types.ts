export type BookingStatus = 'waiting' | 'in_service' | 'completed' | 'skipped' | 'cancelled';

export interface Booking {
  id: string;
  queue_number: number;
  display_name: string;
  assigned_barber_id: string | null;
  barber_name: string;
  status: BookingStatus;
  estimated_start_time: string | null;
  wait_minutes: number | null;
  people_ahead: number;
  booking_date?: string;
  phone?: string | null;
  scheduled_for?: string | null;
}

export interface Barber {
  id: string;
  name: string;
  is_active: boolean;
  workload_minutes: number;
  waiting: number;
  in_service: number;
}

export interface Settings {
  opening_time: string;
  booking_start_time: string;
  closing_time: string;
  default_service_duration: number;
  booking_enabled: boolean;
  queue_closed: boolean;
  salon_timezone: string;
}

export interface Stats {
  waiting: number;
  in_service: number;
  completed: number;
  total: number;
}

export interface QueueState {
  server_time: string;
  business_date: string;
  timezone: string;
  salon_open: boolean;
  booking_allowed: boolean;
  booking_block_reason: string | null;
  settings: Settings;
  stats: Stats;
  barbers: Barber[];
  bookings: Booking[];
}
