import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Calendar,
  CheckCircle2,
  CreditCard,
  Eye,
  EyeOff,
  Loader2,
  Ticket,
  Wallet as WalletIcon,
} from "lucide-react";
import type React from "react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "react-hot-toast";
import useAppContext from "./hooks/useAppContext";
import useAuth from "./hooks/useAuth";
import { adminCaller } from "../interceptors/http";
import { getErrorMessage, type ApiError } from "../lib/errors";
import {
  getReservations,
  getTrips,
  reservationsQueryKey,
  tripsQueryKey,
} from "../lib/bookings";
import {
  type CurrencyCode,
  displayPrice,
  formatPrice,
  symbolFor,
} from "../lib/currency";
import type { WalletTransaction } from "../types/listing";

interface WalletViewProps {
  mode: "guest" | "host";
  hostBalance: number;
  guestBalance: number;
  transactions: WalletTransaction[];
  onDeposit: (amount: number) => void;
  onWithdraw: (amount: number) => void;
  currency: CurrencyCode;
}

interface BookingTxRow {
  id: string;
  direction: "paid" | "received";
  kind: "Party" | "Home";
  title: string;
  guests: number;
  counterparty: string;
  status: string;
  paymentStatus: string;
  amountUsd: number;
  createdAt: string;
}

function isSettledBooking(b: {
  total?: number;
  status?: string;
  payment_status?: string;
}): boolean {
  if (!b || Number(b.total || 0) <= 0) return false;
  const pStatus = String(b.payment_status || "").toLowerCase();
  const status = String(b.status || "").toLowerCase();
  return (
    pStatus === "paid" ||
    pStatus === "refunded" ||
    status === "confirmed" ||
    status === "completed"
  );
}

function guestDisplayName(guest: any): string {
  if (!guest || typeof guest === "string") return "Hangaut Guest";
  const full = `${guest.firstName || ""} ${guest.lastName || ""}`.trim();
  return full || guest.email || "Hangaut Guest";
}

export const WalletView: React.FC<WalletViewProps> = ({ currency }) => {
  const qc = useQueryClient();
  const { data: user, isLoading: userLoading } = useAuth();
  const {
    setIsAuthModal,
    currency: contextCurrency,
    setIsCurrencyModal,
  } = useAppContext();
  const activeCurrency = contextCurrency || currency;
  const [filter, setFilter] = useState<"all" | "paid" | "received">("all");
  const [pedxoEmail, setPedxoEmail] = useState("");
  const [pedxoPassword, setPedxoPassword] = useState("");
  const [showPedxoPassword, setShowPedxoPassword] = useState(false);
  const [payoutSchedule, setPayoutSchedule] = useState<"weekly" | "monthly">(
    "weekly",
  );

  useEffect(() => {
    if (!user) return;
    const u = user as typeof user & {
      pedxoWalletEmail?: string;
      payoutSchedule?: "weekly" | "monthly";
    };
    setPedxoEmail(u.pedxoWalletEmail || "");
    setPayoutSchedule(u.payoutSchedule === "monthly" ? "monthly" : "weekly");
  }, [user]);

  const linkPedxoMutation = useMutation({
    mutationFn: (payload: {
      pedxoWalletEmail: string;
      pedxoWalletPassword?: string;
      payoutSchedule: "weekly" | "monthly";
    }) => adminCaller.patch("/users/profile", payload).then((r) => r.data),
    onSuccess: (updatedUser) => {
      setPedxoPassword("");
      qc.setQueryData(["profile"], updatedUser);
      void qc.invalidateQueries({ queryKey: ["profile"] });
      void qc.invalidateQueries({ queryKey: ["auth"] });
      toast.success("Host Pedxo payout wallet updated!");
    },
    onError: (err: ApiError) => {
      toast.error(
        getErrorMessage(err, "Could not verify your Pedxo Pay email and password."),
      );
    },
  });

  const tripsQuery = useQuery({
    queryKey: tripsQueryKey,
    queryFn: getTrips,
    enabled: Boolean(user),
  });

  const reservationsQuery = useQuery({
    queryKey: reservationsQueryKey,
    queryFn: getReservations,
    enabled: Boolean(user),
  });

  const rows = useMemo<BookingTxRow[]>(() => {
    const out: BookingTxRow[] = [];

    const trips = tripsQuery.data;
    if (trips) {
      for (const p of trips.parties || []) {
        if (!isSettledBooking(p)) continue;
        out.push({
          id: `paid-party-${p._id}`,
          direction: "paid",
          kind: "Party",
          title: p.title || "Party Ticket Booking",
          guests: p.guests || 1,
          counterparty: "Hangaut Checkout",
          status: p.status,
          paymentStatus: (p as { payment_status?: string }).payment_status || "paid",
          amountUsd: Number(p.total || 0),
          createdAt: p.paid_at || p.createdAt || new Date().toISOString(),
        });
      }
      for (const h of trips.properties || []) {
        if (!isSettledBooking(h)) continue;
        out.push({
          id: `paid-home-${h._id}`,
          direction: "paid",
          kind: "Home",
          title: h.title || "Home Stay Booking",
          guests: h.guests || 1,
          counterparty: "Hangaut Checkout",
          status: h.status,
          paymentStatus: (h as { payment_status?: string }).payment_status || "paid",
          amountUsd: Number(h.total || 0),
          createdAt: h.paid_at || h.createdAt || new Date().toISOString(),
        });
      }
    }

    const res = reservationsQuery.data;
    if (res) {
      for (const p of res.parties || []) {
        if (!isSettledBooking(p)) continue;
        out.push({
          id: `recv-party-${p._id}`,
          direction: "received",
          kind: "Party",
          title: p.title || "Party Ticket Booking",
          guests: p.guests || 1,
          counterparty: guestDisplayName(p.guestId),
          status: p.status,
          paymentStatus: (p as { payment_status?: string }).payment_status || "paid",
          amountUsd: Number(p.total || 0),
          createdAt: p.paid_at || p.createdAt || new Date().toISOString(),
        });
      }
      for (const h of res.properties || []) {
        if (!isSettledBooking(h)) continue;
        out.push({
          id: `recv-home-${h._id}`,
          direction: "received",
          kind: "Home",
          title: h.title || "Home Stay Booking",
          guests: h.guests || 1,
          counterparty: guestDisplayName(h.guestId),
          status: h.status,
          paymentStatus: (h as { payment_status?: string }).payment_status || "paid",
          amountUsd: Number(h.total || 0),
          createdAt: h.paid_at || h.createdAt || new Date().toISOString(),
        });
      }
    }

    return out.sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
  }, [tripsQuery.data, reservationsQuery.data]);

  const totalPaidUsd = useMemo(
    () =>
      rows
        .filter((r) => r.direction === "paid")
        .reduce((sum, r) => sum + r.amountUsd, 0),
    [rows],
  );
  const totalReceivedUsd = useMemo(
    () =>
      rows
        .filter((r) => r.direction === "received")
        .reduce((sum, r) => sum + r.amountUsd, 0),
    [rows],
  );

  const visibleRows = useMemo(
    () =>
      filter === "all" ? rows : rows.filter((r) => r.direction === filter),
    [rows, filter],
  );

  if (userLoading) {
    return (
      <div className="mx-auto max-w-4xl px-4 md:px-8 py-14 text-center">
        <Loader2 className="mx-auto h-8 w-8 animate-spin text-purple-700" />
        <p className="mt-2 text-sm text-muted-foreground">Loading wallet...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-2xl px-4 md:px-8 py-14">
        <div className="rounded-3xl border border-dashed border-border bg-card p-10 text-center">
          <WalletIcon className="mx-auto h-10 w-10 text-purple-900 mb-3" />
          <h1 className="text-xl font-bold text-foreground">
            Sign in to view your Hangaut Wallet
          </h1>
          <p className="mt-1.5 text-sm text-muted-foreground">
            View all paid bookings and host booking earnings linked to your account.
          </p>
          <button
            type="button"
            onClick={() => setIsAuthModal(true)}
            className="mt-5 rounded-full bg-purple-950 px-6 py-2.5 text-sm font-bold text-white hover:bg-purple-900 cursor-pointer"
          >
            Log in
          </button>
        </div>
      </div>
    );
  }

  const isLoading = tripsQuery.isLoading || reservationsQuery.isLoading;

  return (
    <div className="mx-auto max-w-4xl px-4 md:px-8 py-8 space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-200 ease-out">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="h-12 w-12 rounded-2xl bg-purple-950/10 text-purple-950 dark:text-purple-300 flex items-center justify-center">
            <WalletIcon className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-foreground tracking-tight">
              Hangaut Bookings Wallet
            </h1>
            <p className="text-xs text-muted-foreground">
              All bookings you&apos;ve paid for and received via Pedxo Pay.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setIsCurrencyModal(true)}
            className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3.5 py-2 text-xs font-semibold text-foreground hover:bg-muted transition cursor-pointer"
            title="Change display currency"
          >
            <span>
              {symbolFor(activeCurrency)} {activeCurrency}
            </span>
            <span className="text-[10px] text-muted-foreground">Change</span>
          </button>
          <a
            href="https://wallet.pedxo.com/dashboard/transactions"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-full border border-border px-4 py-2 text-xs font-semibold text-foreground hover:bg-muted transition"
          >
            <CreditCard className="h-3.5 w-3.5" />
            <span>Open Pedxo Wallet</span>
          </a>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-3xl border border-border bg-card p-5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
            Total Received (Host)
          </p>
          <p className="mt-1.5 text-2xl font-extrabold text-emerald-600">
            +
            {formatPrice(
              displayPrice(totalReceivedUsd, activeCurrency),
              activeCurrency,
            )}
          </p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            {rows.filter((r) => r.direction === "received").length} host bookings
          </p>
        </div>

        <div className="rounded-3xl border border-border bg-card p-5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
            Total Paid (Guest)
          </p>
          <p className="mt-1.5 text-2xl font-extrabold text-foreground">
            {formatPrice(
              displayPrice(totalPaidUsd, activeCurrency),
              activeCurrency,
            )}
          </p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            {rows.filter((r) => r.direction === "paid").length} trips booked
          </p>
        </div>

        <div className="rounded-3xl border border-border bg-card p-5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
            Total Transactions
          </p>
          <p className="mt-1.5 text-2xl font-extrabold text-foreground">
            {rows.length}
          </p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            Settled booking payments
          </p>
        </div>
      </div>

      {/* Host Payout Wallet (85% Direct + 15% Platform Fee) */}
      <div className="rounded-3xl border border-border bg-card p-5 md:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-foreground">
              Host Payout Wallet (Pedxo Pay)
            </h2>
            <p className="text-xs text-muted-foreground">
              Receive 85% of every booking on your listings directly into your
              Pedxo Pay wallet (15% Hangaut platform fee). Earnings unlock on
              your payout schedule.{' '}
              <a
                href="https://wallet.pedxo.com/create-account"
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-purple-950 underline hover:opacity-80"
              >
                Create a Pedxo Wallet →
              </a>
            </p>
          </div>
          {Boolean((user as { pedxoWalletEmail?: string }).pedxoWalletEmail) && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs font-semibold text-emerald-700 shrink-0">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Linked
            </span>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            const cleanEmail = pedxoEmail.trim();
            const savedEmail = String(
              (user as { pedxoWalletEmail?: string }).pedxoWalletEmail || "",
            )
              .trim()
              .toLowerCase();
            const isChangingEmail =
              Boolean(cleanEmail) &&
              cleanEmail.toLowerCase() !== savedEmail;
            if (isChangingEmail && !pedxoPassword.trim()) {
              toast.error(
                "Please enter your Pedxo Pay password to link this wallet.",
              );
              return;
            }
            linkPedxoMutation.mutate({
              pedxoWalletEmail: cleanEmail,
              ...(pedxoPassword.trim()
                ? { pedxoWalletPassword: pedxoPassword }
                : {}),
              payoutSchedule,
            });
          }}
          className="grid grid-cols-1 sm:grid-cols-12 gap-3"
        >
          <input
            type="email"
            placeholder="Your verified Pedxo Pay email (e.g. host@pedxo.com)"
            value={pedxoEmail}
            onChange={(e) => setPedxoEmail(e.target.value)}
            className="sm:col-span-4 rounded-full border border-border bg-background px-4 py-2.5 text-xs text-foreground outline-none focus:border-purple-900"
          />
          <div className="relative sm:col-span-3">
            <input
              type={showPedxoPassword ? "text" : "password"}
              autoComplete="current-password"
              placeholder="Pedxo Pay password"
              value={pedxoPassword}
              onChange={(e) => setPedxoPassword(e.target.value)}
              className="w-full rounded-full border border-border bg-background pl-4 pr-9 py-2.5 text-xs text-foreground outline-none focus:border-purple-900"
            />
            <button
              type="button"
              onClick={() => setShowPedxoPassword((prev) => !prev)}
              aria-label={showPedxoPassword ? "Hide password" : "Show password"}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            >
              {showPedxoPassword ? (
                <EyeOff className="h-3.5 w-3.5" />
              ) : (
                <Eye className="h-3.5 w-3.5" />
              )}
            </button>
          </div>
          <select
            value={payoutSchedule}
            onChange={(e) =>
              setPayoutSchedule(e.target.value as "weekly" | "monthly")
            }
            className="sm:col-span-2 rounded-full border border-border bg-background px-3 py-2.5 text-xs font-semibold text-foreground outline-none cursor-pointer"
          >
            <option value="weekly">Weekly unlock (7 days)</option>
            <option value="monthly">Monthly unlock (30 days)</option>
          </select>
          <button
            type="submit"
            disabled={linkPedxoMutation.isPending}
            className="sm:col-span-3 rounded-full bg-purple-950 px-5 py-2.5 text-xs font-bold text-white hover:bg-purple-900 disabled:opacity-60 cursor-pointer"
          >
            {linkPedxoMutation.isPending ? "Verifying..." : "Save Payout Wallet"}
          </button>
        </form>
      </div>

      {/* Filter Tabs + Transactions List */}
      <div className="rounded-3xl border border-border bg-card p-5 md:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-bold uppercase tracking-wider text-foreground">
            Booking Transactions
          </h2>
          <div className="flex items-center gap-1.5">
            {(
              [
                { id: "all", label: `All (${rows.length})` },
                {
                  id: "received",
                  label: `Received (${rows.filter((r) => r.direction === "received").length})`,
                },
                {
                  id: "paid",
                  label: `Paid (${rows.filter((r) => r.direction === "paid").length})`,
                },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  filter === tab.id
                    ? "bg-purple-950 text-white"
                    : "border border-border text-muted-foreground hover:bg-muted"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {isLoading ? (
          <div className="py-10 text-center text-xs text-muted-foreground">
            Loading booking transactions...
          </div>
        ) : visibleRows.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border py-10 text-center text-xs text-muted-foreground">
            No paid or received booking transactions found yet.
          </div>
        ) : (
          <div className="divide-y divide-border/60">
            {visibleRows.map((tx) => {
              const isReceived = tx.direction === "received";
              return (
                <div
                  key={tx.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-3.5"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div
                      className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                        isReceived
                          ? "bg-emerald-50 text-emerald-600"
                          : "bg-purple-950/10 text-purple-950"
                      }`}
                    >
                      {isReceived ? (
                        <ArrowDownLeft className="h-4 w-4" />
                      ) : (
                        <ArrowUpRight className="h-4 w-4" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-bold text-foreground truncate">
                          {tx.title}
                        </p>
                        <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">
                          <Ticket className="h-3 w-3" />
                          {tx.kind} · {tx.guests}{" "}
                          {tx.kind === "Party" ? "ticket" : "guest"}
                          {tx.guests === 1 ? "" : "s"}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-muted-foreground flex flex-wrap items-center gap-2">
                        <span>
                          {isReceived
                            ? `From ${tx.counterparty}`
                            : `Paid via ${tx.counterparty}`}
                        </span>
                        <span>·</span>
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="h-3 w-3" />
                          {new Date(tx.createdAt).toLocaleString("en-US", {
                            month: "short",
                            day: "numeric",
                            year: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                      </p>
                    </div>
                  </div>

                  <div className="text-left sm:text-right shrink-0 pl-12 sm:pl-0">
                    <p
                      className={`text-sm font-extrabold ${
                        isReceived ? "text-emerald-600" : "text-foreground"
                      }`}
                    >
                      {isReceived ? "+" : "−"}
                      {formatPrice(
                        displayPrice(tx.amountUsd, activeCurrency),
                        activeCurrency,
                      )}
                    </p>
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                      {tx.paymentStatus}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
