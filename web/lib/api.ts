// Typed wrappers around the database functions in supabase/migrations/0002.
// Each call is one RPC. The database enforces the rules, so the client only displays results.
import type { SupabaseClient } from "@supabase/supabase-js";

export type Result<T> = { ok: true; data: T } | { ok: false; error: string };

export type WaterStats = {
  today: number;
  target: number;
  streak: number;
  week: { day: string; drinks: number; met: boolean }[];
  metThisWeek: number;
  metThisMonth: number;
  snoozedUntil?: string | null;
  promptAnswered?: boolean;
  nextReminder?: NextReminder | null;
};

// The next buy-water reminder, as sent by send_reminders() (08:00 UTC run).
export type NextReminder = { at: string; kind: "running_low" | "buy" };

async function call<T>(
  sb: SupabaseClient,
  fn: string,
  args?: Record<string, unknown>
): Promise<Result<T>> {
  const { data, error } = await sb.rpc(fn, args ?? {});
  if (error) return { ok: false, error: error.message };
  return { ok: true, data: data as T };
}

export const api = {
  myProfile: (sb: SupabaseClient) => call<Profile | null>(sb, "my_profile"),
  register: (sb: SupabaseClient, input: RegisterInput) =>
    call<null>(sb, "register_profile", {
      p_role: input.role,
      p_full_name: input.fullName,
      p_company: input.company,
      p_phone: input.phone,
      p_house_no: input.houseNo,
      p_street: input.street,
      p_consent: input.consent,
    }),
  setOnline: (sb: SupabaseClient, online: boolean) =>
    call<null>(sb, "set_online", { p_online: online }),
  setSupplierLocation: (sb: SupabaseClient, lat: number, lng: number) =>
    call<null>(sb, "set_supplier_location", { p_lat: lat, p_lng: lng }),
  rateableOrders: (sb: SupabaseClient) => call<RateableOrder[]>(sb, "supplier_rateable_orders"),
  rateCustomer: (sb: SupabaseClient, orderId: string, stars: number, comment: string) =>
    call<null>(sb, "rate_customer", { p_order: orderId, p_stars: stars, p_comment: comment }),
  myRating: (sb: SupabaseClient) => call<CustomerRating>(sb, "my_rating"),
  requestOrder: (sb: SupabaseClient, input: RequestInput) =>
    call<string>(sb, "request_order", {
      p_bags: input.bags,
      p_landmark: input.landmark,
      p_access_note: input.accessNote ?? "",
      p_lat: input.lat ?? null,
      p_lng: input.lng ?? null,
    }),
  customerStatus: (sb: SupabaseClient) => call<CustomerStatus>(sb, "customer_status"),
  cancelOrder: (sb: SupabaseClient, orderId: string, reason: string) =>
    call<null>(sb, "cancel_order", { p_order: orderId, p_reason: reason }),
  regeneratePin: (sb: SupabaseClient, orderId: string) =>
    call<null>(sb, "regenerate_pin", { p_order: orderId }),
  confirmBags: (sb: SupabaseClient, orderId: string, bags: number) =>
    call<null>(sb, "confirm_bags", { p_order: orderId, p_bags: bags }),
  rateOrder: (sb: SupabaseClient, orderId: string, stars: number, tag?: string) =>
    call<null>(sb, "rate_order", { p_order: orderId, p_stars: stars, p_tag: tag ?? null }),
  dismissOrder: (sb: SupabaseClient, orderId: string) =>
    call<null>(sb, "dismiss_order", { p_order: orderId }),
  dashboard: (sb: SupabaseClient) => call<Dashboard>(sb, "dashboard_summary"),
  supplierBoard: (sb: SupabaseClient, lat?: number, lng?: number) =>
    call<SupplierBoard>(sb, "supplier_board", { p_lat: lat ?? null, p_lng: lng ?? null }),
  acceptOrder: (sb: SupabaseClient, orderId: string) =>
    call<null>(sb, "accept_order", { p_order: orderId }),
  startTrip: (sb: SupabaseClient, orderId: string) =>
    call<null>(sb, "start_trip", { p_order: orderId }),
  markArrived: (sb: SupabaseClient, orderId: string) =>
    call<null>(sb, "mark_arrived", { p_order: orderId }),
  verifyPin: (sb: SupabaseClient, orderId: string, pin: string) =>
    call<{ ok: boolean; error?: string }>(sb, "verify_pin", { p_order: orderId, p_pin: pin }),
  adminSummary: (sb: SupabaseClient) => call<AdminSummary>(sb, "admin_summary"),
  adminUnlockPin: (sb: SupabaseClient, orderId: string, reason: string) =>
    call<null>(sb, "admin_unlock_pin", { p_order: orderId, p_reason: reason }),
  adminComplete: (sb: SupabaseClient, orderId: string, reason: string) =>
    call<null>(sb, "admin_complete", { p_order: orderId, p_reason: reason }),
  adminCancel: (sb: SupabaseClient, orderId: string, reason: string) =>
    call<null>(sb, "admin_cancel", { p_order: orderId, p_reason: reason }),
  adminReassign: (sb: SupabaseClient, orderId: string, reason: string) =>
    call<string>(sb, "admin_reassign", { p_order: orderId, p_reason: reason }),
  supplierCancelTrip: (sb: SupabaseClient, orderId: string, reason: string, note: string) =>
    call<null>(sb, "supplier_cancel_trip", { p_order: orderId, p_reason: reason, p_note: note }),
  notifications: (sb: SupabaseClient) => call<Notifications>(sb, "my_notifications"),
  markNotificationsRead: (sb: SupabaseClient) => call<null>(sb, "mark_notifications_read"),
  clearReadNotifications: (sb: SupabaseClient) => call<number>(sb, "clear_read_notifications"),
  adminCancellations: (sb: SupabaseClient, openOnly: boolean) =>
    call<CancellationRow[]>(sb, "admin_cancellations", { p_open_only: openOnly }),
  adminMarkFollowup: (sb: SupabaseClient, id: number, done: boolean) =>
    call<null>(sb, "admin_mark_followup", { p_id: id, p_done: done }),
  pricing: (sb: SupabaseClient) => call<Pricing>(sb, "pricing"),
  setRecoveryPassphrase: (sb: SupabaseClient, passphrase: string) =>
    call<null>(sb, "set_recovery_passphrase", { p_passphrase: passphrase }),
  recoverAccount: (sb: SupabaseClient, email: string, passphrase: string, newPassword: string) =>
    call<RecoverResult>(sb, "recover_account", { p_email: email, p_passphrase: passphrase, p_new_password: newPassword }),
  deleteMyAccount: (sb: SupabaseClient) => call<null>(sb, "delete_my_account"),
  setHydrationReminder: (sb: SupabaseClient, hours: number | null) =>
    call<null>(sb, "set_hydration_reminder", { p_hours: hours }),
  setHydrationDefault: (sb: SupabaseClient) =>
    call<null>(sb, "set_hydration_default"),
  logDrink: (sb: SupabaseClient) => call<number>(sb, "log_drink"),
  snoozeHydration: (sb: SupabaseClient) => call<string>(sb, "snooze_hydration"),
  waterStats: (sb: SupabaseClient) => call<WaterStats>(sb, "my_water_stats"),
  listAddresses: (sb: SupabaseClient) => call<SavedAddress[]>(sb, "list_saved_addresses"),
  addAddress: (sb: SupabaseClient, input: AddressInput, makeDefault: boolean) =>
    call<string>(sb, "add_saved_address", {
      p_label: input.label, p_house_no: input.houseNo, p_street: input.street, p_make_default: makeDefault,
    }),
  updateAddress: (sb: SupabaseClient, id: string, input: AddressInput) =>
    call<null>(sb, "update_saved_address", {
      p_id: id, p_label: input.label, p_house_no: input.houseNo, p_street: input.street,
    }),
  setDefaultAddress: (sb: SupabaseClient, id: string) => call<null>(sb, "set_default_address", { p_id: id }),
  deleteAddress: (sb: SupabaseClient, id: string) => call<null>(sb, "delete_saved_address", { p_id: id }),
  requestOrderAt: (sb: SupabaseClient, input: OrderAtInput) =>
    call<string>(sb, "request_order_at", {
      p_bags: input.bags,
      p_landmark: input.landmark,
      p_access_note: input.accessNote ?? "",
      p_lat: input.lat ?? null,
      p_lng: input.lng ?? null,
      p_address: input.addressId ?? null,
      p_recipient_name: input.recipientName ?? null,
      p_recipient_phone: input.recipientPhone ?? null,
      p_recipient_house: input.recipientHouse ?? null,
      p_recipient_street: input.recipientStreet ?? null,
    }),
  savePushToken: (sb: SupabaseClient, token: string) =>
    call<null>(sb, "save_push_token", { p_token: token }),
  removePushToken: (sb: SupabaseClient, token: string) =>
    call<null>(sb, "remove_push_token", { p_token: token }),
};

export type RateableOrder = { id: string; bags: number; endedAt: number };
export type CustomerRating = { count: number; minimum: number; avg: number | null };

export type Pricing = { pricePerBag: number; minBags: number; maxBags: number };
export type RecoverResult = { ok: boolean; error?: string };

export type NotificationItem = {
  id: number;
  kind: string;
  title: string;
  body: string;
  at: number;
  read: boolean;
};

export type Notifications = { unread: number; items: NotificationItem[] };

export type CancellationRow = {
  id: number;
  orderId: string;
  actor: string;
  from: string;
  to: string;
  reason: string;
  note: string;
  at: number;
  done: boolean;
  doneAt: number | null;
};

export type AdminOrder = {
  id: string;
  status: string;
  bags: number;
  price: number;
  createdAt: number;
  flags: string[];
  address: string;
  landmark: string;
  customerPhone: string | null;
  supplier: string | null;
  supplierPhone: string | null;
  reason: string | null;
  log: LogEntry[];
};

export type AdminSummary = {
  metrics: {
    total: number;
    acceptedPct: number | null;
    deliveredPct: number | null;
    medianDeliveryMin: number | null;
    cancelled: number;
    expired: number;
    avgRating: number | null;
    flagged: number;
    cancelReasons: Record<string, number>;
  };
  orders: AdminOrder[];
};

export type RegisterInput = {
  role: "customer" | "supplier";
  fullName: string;
  company: string;
  phone: string;
  houseNo: string;
  street: string;
  consent: boolean;
};

export type SavedAddress = { id: string; label: string; houseNo: string; street: string; isDefault: boolean };
export type AddressInput = { label: string; houseNo: string; street: string };
export type OrderAtInput = RequestInput & {
  addressId?: string | null;
  recipientName?: string | null;
  recipientPhone?: string | null;
  recipientHouse?: string | null;
  recipientStreet?: string | null;
};

export type RequestInput = {
  bags: number;
  landmark: string;
  accessNote?: string;
  lat?: number | null;
  lng?: number | null;
};

export type Profile = {
  role: "customer" | "supplier" | "admin";
  fullName: string;
  company: string;
  phone: string;
  houseNo: string;
  street: string;
  online: boolean;
  hydrationHours: number | null;
  hydrationOff: boolean;
};

export type LogEntry = { at: number; actor: string; event: string };

export type CustomerOrder = {
  id: string;
  lat?: number | null;
  lng?: number | null;
  bags: number;
  price: number;
  status: string;
  address: string;
  landmark: string;
  accessNote: string;
  createdAt: number;
  acceptDeadline: number | null;
  supplyDeadline: number | null;
  bufferDeadline: number | null;
  bufferExpired: boolean;
  reason: string | null;
  bagsConfirmed: number | null;
  pin: string | null;
  pinLocked: boolean;
  canRegen: boolean;
  triesLeft: number;
  cancelReasons: { key: string; label: string }[];
  supplier: {
    fullName: string;
    company: string;
    phone?: string | null;
    rating: { avg: number | null; count: number };
  } | null;
  rated: boolean;
  log: LogEntry[];
};

export type CustomerStatus = {
  order: CustomerOrder | null;
  history: unknown[];
  profile: { address: string; fullName: string };
};

export type SupplierJob = {
  id: string;
  bags: number;
  price: number;
  status: string;
  landmark: string;
  address: string;
  customerName: string | null;
  phone: string | null;
  accessNote: string;
  lat: number | null;
  lng: number | null;
  supplyDeadline: number | null;
  bufferDeadline: number | null;
  bufferExpired: boolean;
  pinLocked: boolean;
  triesLeft: number;
  cancelReasons: { key: string; label: string }[];
  log: LogEntry[];
};

export type SupplierBoard = {
  online: boolean;
  stats: { deliveredToday: number; valueToday: number; avg: number | null; count: number };
  open: {
    id: string;
    bags: number;
    price: number;
    street: string;
    landmark: string;
    acceptDeadline: number;
    distanceKm: number | null;
  }[];
  taken: {
    id: string;
    bags: number;
    price: number;
    street: string;
    takenAt: number;
    distanceKm: number | null;
  }[];
  jobs: SupplierJob[];
};

export type DashboardDay = { day: string; bags: number; amount: number };
export type Dashboard = {
  role: "customer" | "supplier";
  total: { orders: number; bags: number; amount: number };
  days: DashboardDay[];
};
