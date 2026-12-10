export type BookingStatus =
  | "pending"
  | "confirmed"
  | "declined"
  | "cancelled"
  | "awaiting_payment"
  | "expired"
  | "payment_failed";

export type BookingKind = "party" | "property" | "parties" | "properties";

export type CheckoutStatus =
  | "pending"
  | "paid"
  | "expired"
  | "cancelled"
  | "refunded";

export interface BookingGuest {
  _id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone?: string;
}

interface BookingBase {
  _id: string;
  /** Only filled in with the guest's details on the host's reservations. */
  guestId: string | BookingGuest;
  hostId: string;
  guests: number;
  total: number;
  status: BookingStatus;
  note?: string;
  title: string;
  image?: string;
  location?: string;
  charge_type?: "person" | "hour" | "day";
  price?: number;
  createdAt: string;
  checkout_url?: string;
  checkout_session_id?: string;
  hold_expires_at?: string;
  payment_reference?: string;
  paid_at?: string;
}

/** One spot at a party. Only the guest who booked gets the codes back. */
export interface PartyTicket {
  name: string;
  email: string;
  code?: string;
  checked_in_at?: string;
}

export interface PartyBooking extends BookingBase {
  partyId: string;
  hours?: number;
  days?: number;
  start_date?: string;
  end_date?: string;
  start_time?: string;
  tickets?: PartyTicket[];
  ticket_name?: string;
  ticket_names?: string[];
}

export interface PartyFriend {
  name: string;
  email?: string;
}

export interface CheckInResult {
  name: string;
  booked_by: string;
  party: string;
  group: number;
  group_checked_in: number;
  checked_in_at: string;
}

export interface PartyGuestList {
  title: string;
  spots: number;
  checked_in: number;
  guests: {
    name: string;
    booked_by: string;
    booking_id: string;
    checked_in_at: string | null;
  }[];
  without_codes: { booked_by: string; spots: number }[];
}

export interface PropertyBooking extends BookingBase {
  propertyId: string;
  start_at: string;
  end_at: string;
  hours: number;
  /** Set when the place is charged per day, the booking holds these whole days. */
  days?: number;
}

export interface BookingLists {
  parties: PartyBooking[];
  properties: PropertyBooking[];
}

export interface TakenTime {
  start_at: string;
  end_at: string;
}

export interface BookingPaymentStatusResponse {
  booking: PartyBooking | PropertyBooking;
  status: BookingStatus;
  checkout_status?: CheckoutStatus;
  checkout_url?: string;
  hold_expires_at?: string;
}

export interface RetryCheckoutResponse {
  booking: PartyBooking | PropertyBooking;
  checkout_url: string;
  checkout_session_id?: string;
  hold_expires_at?: string;
}
