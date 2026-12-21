import { redirectToCheckout } from "pedxo-pay/browser";
import { useState } from "react";
import {
  CalendarCheck,
  Check,
  Mail,
  MapPin,
  Phone,
  Ticket,
  Users,
} from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { HostPayoutBanner } from "../components/HostPayoutBanner";
import { toast } from "react-hot-toast";
import AppLayout from "../components/layout/AppLayout";
import useAuth from "../components/hooks/useAuth";
import useAppContext from "../components/hooks/useAppContext";
import {
  formatDayRange,
  formatTimeRange,
  getReservations,
  getTrips,
  nigeriaDateTime,
  reservationsQueryKey,
  retryBookingCheckout,
  setBookingStatus,
  tripsQueryKey,
} from "../lib/bookings";
import { displayPrice, formatPrice } from "../lib/currency";
import { getErrorMessage, type ApiError } from "../lib/errors";
import { formatPartyWhen } from "../lib/partyTime";
import type {
  BookingGuest,
  BookingLists,
  BookingStatus,
  PartyBooking,
  PropertyBooking,
} from "../types/booking";

type Tab = "trips" | "hosting";
type Filter = "all" | "parties" | "properties";

type Row =
  | { kind: "parties"; booking: PartyBooking; start: Date; end: Date }
  | { kind: "properties"; booking: PropertyBooking; start: Date; end: Date };

const dayOf = (date: string) => date.slice(0, 10);

const toRows = (lists?: BookingLists): Row[] => [
  ...(lists?.parties ?? []).map((booking) => {
    const start = booking.start_date
      ? nigeriaDateTime(dayOf(booking.start_date), booking.start_time ?? "00:00")
      : new Date(booking.createdAt);
    const end = booking.end_date
      ? nigeriaDateTime(dayOf(booking.end_date), "23:59")
      : start;
    return { kind: "parties" as const, booking, start, end };
  }),
  ...(lists?.properties ?? []).map((booking) => ({
    kind: "properties" as const,
    booking,
    start: new Date(booking.start_at),
    end: new Date(booking.end_at),
  })),
];

const isActive = (status: BookingStatus) =>
  status === "pending" ||
  status === "confirmed" ||
  status === "awaiting_payment";

const STATUS_STYLES: Record<BookingStatus, string> = {
  pending: "bg-amber-100 text-amber-800",
  awaiting_payment: "bg-amber-100 text-amber-800",
  confirmed: "bg-green-100 text-green-800",
  declined: "bg-red-100 text-red-700",
  payment_failed: "bg-red-100 text-red-700",
  expired: "bg-muted text-muted-foreground",
  cancelled: "bg-muted text-muted-foreground",
};

const statusLabel = (status: BookingStatus, tab: Tab) => {
  if (status === "pending") {
    return tab === "hosting" ? "Needs your answer" : "Waiting for host";
  }
  if (status === "awaiting_payment") return "Awaiting payment";
  if (status === "payment_failed") return "Payment failed";
  if (status === "expired") return "Expired";
  return status[0].toUpperCase() + status.slice(1);
};

const formatHoldExpiry = (iso?: string) => {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Africa/Lagos",
  });
};

const chipClass = (active: boolean) =>
  `rounded-full px-4 py-2 text-xs font-bold transition-colors cursor-pointer ${
    active
      ? "bg-purple-950 text-white"
      : "border border-border bg-card text-foreground hover:bg-muted"
  }`;

const ReservationsPage = () => {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { data: user, isLoading: userLoading } = useAuth();
  const { setIsAuthModal, currency } = useAppContext();
  const [searchParams, setSearchParams] = useSearchParams();
  const tab: Tab = searchParams.get("tab") === "hosting" ? "hosting" : "trips";
  const [filter, setFilter] = useState<Filter>("all");
  const [redirectingBookingId, setRedirectingBookingId] = useState<
    string | null
  >(null);

  const { data, isLoading } = useQuery({
    queryKey: tab === "hosting" ? reservationsQueryKey : tripsQueryKey,
    queryFn: tab === "hosting" ? getReservations : getTrips,
    enabled: Boolean(user),
  });

  const { mutate, isPending, variables } = useMutation({
    mutationFn: (change: { row: Row; status: BookingStatus }) =>
      setBookingStatus(change.row.kind, change.row.booking._id, change.status),
    onSuccess: (_res, { status }) => {
      qc.invalidateQueries({ queryKey: ["bookings"] });
      toast.success(
        status === "confirmed"
          ? "Booking accepted"
          : status === "declined"
            ? "Booking declined"
            : "Booking cancelled",
      );
    },
    onError: (err: ApiError) =>
      toast.error(getErrorMessage(err, "Couldn't update the booking, try again")),
  });

  const {
    mutate: retryCheckout,
    isPending: isRetryingCheckout,
    variables: retryVariables,
  } = useMutation({
    mutationFn: (row: Row) => retryBookingCheckout(row.kind, row.booking._id),
    onSuccess: (res) => {
      if (res.checkout_url) {
        redirectToCheckout(res.checkout_url);
        return;
      }
      setRedirectingBookingId(null);
      qc.invalidateQueries({ queryKey: ["bookings"] });
      toast.error("Couldn't start payment, try again");
    },
    onError: (err: ApiError) => {
      setRedirectingBookingId(null);
      qc.invalidateQueries({ queryKey: ["bookings"] });
      toast.error(getErrorMessage(err, "Couldn't start payment, try again"));
    },
  });

  const startCheckout = (row: Row) => {
    setRedirectingBookingId(row.booking._id);
    retryCheckout(row);
  };

  const changeStatus = (row: Row, status: BookingStatus) => {
    if (
      status === "cancelled" &&
      !window.confirm("Cancel this booking? This can't be undone.")
    ) {
      return;
    }
    mutate({ row, status });
  };

  const now = new Date();
  const rows = toRows(data).filter(
    (row) => filter === "all" || row.kind === filter,
  );
  const upcoming = rows
    .filter((row) => isActive(row.booking.status) && row.end > now)
    .sort((a, b) => a.start.getTime() - b.start.getTime());
  const past = rows
    .filter((row) => !upcoming.includes(row))
    .sort((a, b) => b.start.getTime() - a.start.getTime());

  const renderRow = (row: Row) => {
    const { booking } = row;
    const guest =
      typeof booking.guestId === "object" ? (booking.guestId as BookingGuest) : null;
    const listingPath =
      row.kind === "parties"
        ? `/parties/${row.booking.partyId}`
        : `/homes/${row.booking.propertyId}`;
    const homeByDay = row.kind === "properties" && !!row.booking.days;
    const when =
      row.kind === "parties"
        ? formatPartyWhen(row.booking) || "Date to be announced"
        : homeByDay
          ? formatDayRange(row.booking.start_at, row.booking.end_at)
          : formatTimeRange(row.booking.start_at, row.booking.end_at);
    const hours =
      !homeByDay && (booking.charge_type === "hour" || row.kind === "properties")
        ? row.booking.hours
        : undefined;
    const days =
      homeByDay || booking.charge_type === "day" ? row.booking.days : undefined;
    const retryBusy =
      (isRetryingCheckout && retryVariables?.booking._id === booking._id) ||
      redirectingBookingId === booking._id;
    const busy =
      (isPending && variables?.row.booking._id === booking._id) || retryBusy;
    const notStarted = row.start > now;
    const canAnswer = tab === "hosting" && booking.status === "pending";
    const canCancel =
      tab === "trips"
        ? isActive(booking.status) && notStarted
        : booking.status === "confirmed" && notStarted;
    const canCompletePayment =
      tab === "trips" &&
      booking.status === "awaiting_payment" &&
      row.end > now;
    const canRetryPayment =
      tab === "trips" &&
      (booking.status === "expired" ||
        booking.status === "payment_failed" ||
        booking.status === "cancelled") &&
      booking.total > 0 &&
      row.end > now;
    const canBookAgain =
      tab === "trips" &&
      (booking.status === "expired" ||
        booking.status === "payment_failed" ||
        booking.status === "cancelled" ||
        booking.status === "declined");
    const holdExpiry =
      tab === "trips" && booking.status === "awaiting_payment"
        ? formatHoldExpiry(booking.hold_expires_at)
        : null;
    const tickets =
      row.kind === "parties" && booking.status === "confirmed"
        ? (row.booking.tickets ?? [])
        : [];
    const checkedIn = tickets.filter((ticket) => ticket.checked_in_at).length;
    const canCheckIn =
      tab === "hosting" &&
      row.kind === "parties" &&
      booking.status === "confirmed" &&
      row.end > now;

    return (
      <div
        key={booking._id}
        className="flex flex-col gap-4 rounded-3xl border border-border bg-card p-4 sm:flex-row sm:items-center"
      >
        <div className="flex min-w-0 flex-1 items-center gap-4">
          <Link to={listingPath} className="shrink-0">
            {booking.image ? (
              <img
                src={booking.image}
                alt={booking.title}
                className="h-20 w-20 rounded-2xl object-cover"
              />
            ) : (
              <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-muted">
                <Ticket className="h-6 w-6 text-muted-foreground" />
              </div>
            )}
          </Link>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-purple-950/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-purple-950">
                {row.kind === "parties" ? "Party" : "Home"}
              </span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${STATUS_STYLES[booking.status]}`}
              >
                {statusLabel(booking.status, tab)}
              </span>
            </div>
            <Link
              to={listingPath}
              className="mt-1 block truncate text-sm font-bold text-foreground hover:underline"
            >
              {booking.title || "Untitled listing"}
            </Link>
            <p className="text-xs font-semibold text-muted-foreground">{when}</p>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
              <span className="flex items-center gap-1">
                <Users className="h-3.5 w-3.5" /> {booking.guests} guest
                {booking.guests === 1 ? "" : "s"}
                {row.kind === "parties" &&
                (row.booking.ticket_names?.length || row.booking.ticket_name)
                  ? ` · ${(
                      row.booking.ticket_names?.length
                        ? row.booking.ticket_names
                        : [row.booking.ticket_name!]
                    )
                      .map((name) => (name ? name : "Regular"))
                      .join(" + ")}`
                  : ""}
                {hours ? ` · ${hours} hr${hours === 1 ? "" : "s"}` : ""}
                {days ? ` · ${days} day${days === 1 ? "" : "s"}` : ""}
              </span>
              {booking.location && (
                <span className="flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5" /> {booking.location}
                </span>
              )}
            </p>
            {guest && (
              <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs">
                <span className="font-semibold text-foreground">
                  {guest.firstName} {guest.lastName}
                </span>
                {guest.phone && (
                  <a
                    href={`tel:${guest.phone}`}
                    className="flex items-center gap-1 text-purple-700 hover:underline"
                  >
                    <Phone className="h-3 w-3" /> {guest.phone}
                  </a>
                )}
                <a
                  href={`mailto:${guest.email}`}
                  className="flex items-center gap-1 text-purple-700 hover:underline"
                >
                  <Mail className="h-3 w-3" /> {guest.email}
                </a>
              </p>
            )}
            {holdExpiry && (
              <p className="mt-1 text-xs font-semibold text-amber-700">
                Hold expires {holdExpiry}
              </p>
            )}
            {tab === "trips" && tickets.some((ticket) => ticket.code) && (
              <div className="mt-2">
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  Door codes, one person each
                </p>
                <div className="mt-1 flex flex-wrap gap-2">
                  {tickets.map((ticket, index) => (
                    <span
                      key={ticket.code ?? `${ticket.name}-${index}`}
                      className="flex items-center gap-2 rounded-lg border border-dashed border-purple-400 bg-purple-50 px-2 py-1 text-xs"
                    >
                      <span className="text-muted-foreground">{ticket.name}</span>
                      <span className="font-mono font-bold tracking-wider text-purple-900">
                        {ticket.code}
                      </span>
                      {ticket.checked_in_at && (
                        <Check
                          className="h-3.5 w-3.5 text-green-600"
                          aria-label="Checked in"
                        />
                      )}
                    </span>
                  ))}
                </div>
              </div>
            )}
            {tab === "hosting" && tickets.length > 0 && (
              <p className="mt-1 text-xs text-muted-foreground">
                {checkedIn} of {tickets.length} checked in
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 sm:flex-col sm:items-end">
          <p className="text-sm font-bold text-foreground">
            {formatPrice(displayPrice(booking.total, currency), currency)}
          </p>
          <div className="flex flex-wrap justify-end gap-2">
            {canCheckIn && (
              <Link
                to={`/check-in/${row.booking.partyId}`}
                className="rounded-full bg-purple-950 px-4 py-2 text-xs font-bold text-white hover:bg-purple-900"
              >
                Check in guests
              </Link>
            )}
            {canCompletePayment && (
              <button
                type="button"
                disabled={busy}
                onClick={() => startCheckout(row)}
                className="rounded-full bg-purple-950 px-4 py-2 text-xs font-bold text-white hover:bg-purple-900 disabled:opacity-60"
              >
                {retryBusy ? "Redirecting..." : "Complete payment"}
              </button>
            )}
            {canRetryPayment && (
              <button
                type="button"
                disabled={busy}
                onClick={() => startCheckout(row)}
                className="rounded-full bg-purple-950 px-4 py-2 text-xs font-bold text-white hover:bg-purple-900 disabled:opacity-60"
              >
                {retryBusy ? "Redirecting..." : "Retry payment"}
              </button>
            )}
            {canBookAgain && (
              <Link
                to={listingPath}
                className="rounded-full border border-border px-4 py-2 text-xs font-bold hover:bg-muted"
              >
                Book again
              </Link>
            )}
            {canAnswer && (
              <>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => changeStatus(row, "declined")}
                  className="rounded-full border border-border px-4 py-2 text-xs font-bold hover:bg-muted disabled:opacity-60"
                >
                  Decline
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => changeStatus(row, "confirmed")}
                  className="rounded-full bg-purple-950 px-4 py-2 text-xs font-bold text-white hover:bg-purple-900 disabled:opacity-60"
                >
                  Accept
                </button>
              </>
            )}
            {canCancel && (
              <button
                type="button"
                disabled={busy}
                onClick={() => changeStatus(row, "cancelled")}
                className="rounded-full border border-border px-4 py-2 text-xs font-bold text-red-500 hover:bg-red-50 disabled:opacity-60"
              >
                Cancel
              </button>
            )}
          </div>
        </div>
      </div>
    );
  };

  const renderBody = () => {
    if (userLoading || (user && isLoading)) {
      return (
        <div className="space-y-4">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-3xl bg-muted" />
          ))}
        </div>
      );
    }
    if (!user) {
      return (
        <div className="rounded-3xl border border-dashed border-border bg-card p-14 text-center">
          <p className="text-base font-bold text-foreground">
            Log in to see your reservations
          </p>
          <button
            type="button"
            onClick={() => setIsAuthModal(true)}
            className="mt-4 rounded-full bg-purple-950 px-6 py-2.5 text-sm font-bold text-white"
          >
            Log in
          </button>
        </div>
      );
    }
    if (!rows.length) {
      return (
        <div className="rounded-3xl border border-dashed border-border bg-card p-14 text-center">
          <Ticket className="mx-auto mb-3 h-9 w-9 text-muted-foreground" />
          <p className="text-base font-bold text-foreground">
            {tab === "hosting" ? "No guests yet" : "No trips yet"}
          </p>
          <p className="mt-1 text-sm font-semibold text-muted-foreground">
            {tab === "hosting"
              ? "When guests book your parties or homes, they'll show here."
              : "Book a party or a home and it'll show here."}
          </p>
        </div>
      );
    }
    return (
      <div className="space-y-8">
        {upcoming.length > 0 && (
          <section className="space-y-3">
            <h2 className="text-sm font-bold uppercase tracking-wider text-muted-foreground">
              Upcoming
            </h2>
            {upcoming.map(renderRow)}
          </section>
        )}
        {past.length > 0 && (
          <section className="space-y-3">
            <h2 className="text-sm font-bold uppercase tracking-wider text-muted-foreground">
              Past and cancelled
            </h2>
            {past.map(renderRow)}
          </section>
        )}
      </div>
    );
  };

  return (
    <AppLayout>
      <div className="mx-auto max-w-4xl px-4 py-8 md:px-8">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-purple-950/10 text-purple-950">
            <CalendarCheck className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              Reservations
            </h1>
            <p className="text-sm font-semibold text-muted-foreground">
              Your trips and the guests booking your listings
            </p>
          </div>
        </div>

        <div className="mb-4 flex rounded-full border border-border bg-muted/40 p-1 sm:w-fit">
          {(
            [
              ["trips", "My trips"],
              ["hosting", "My guests"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => setSearchParams({ tab: value })}
              className={`flex-1 rounded-full px-5 py-2 text-xs font-bold transition-all cursor-pointer sm:flex-none ${
                tab === value
                  ? "bg-purple-950 text-white shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="mb-6 flex gap-2">
          {(
            [
              ["all", "All"],
              ["parties", "Parties"],
              ["properties", "Homes"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => setFilter(value)}
              className={chipClass(filter === value)}
            >
              {label}
            </button>
          ))}
        </div>

        {tab === "hosting" &&
          user &&
          !String(
            (user as { pedxoWalletEmail?: string }).pedxoWalletEmail || "",
          ).trim() && (
            <div className="mb-6">
              <HostPayoutBanner onLinkClick={() => navigate("/host?p=wallet")} />
            </div>
          )}

        {renderBody()}
      </div>
    </AppLayout>
  );
};

export default ReservationsPage;
