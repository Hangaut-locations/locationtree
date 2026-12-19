import { redirectToCheckout } from "pedxo-pay/browser"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { AlertCircle, ArrowLeft, Clock, Loader2, RefreshCw, XCircle } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { toast } from "react-hot-toast"
import { Link, useNavigate, useSearchParams } from "react-router-dom"
import useAppContext from "../components/hooks/useAppContext"
import useAuth from "../components/hooks/useAuth"
import AppLayout from "../components/layout/AppLayout"
import { bookingPaymentStatusQueryKey, getBookingPaymentStatus, retryBookingCheckout } from "../lib/bookings"
import { displayPrice, formatPrice } from "../lib/currency"
import { type ApiError, getErrorMessage } from "../lib/errors"
import type { BookingKind } from "../types/booking"

const POLL_INTERVAL_MS = 2_000
const POLL_TIMEOUT_MS = 40_000
const VALID_KINDS = new Set<BookingKind>(["party", "property", "parties", "properties"])

const isValidKind = (value: string): value is BookingKind => VALID_KINDS.has(value as BookingKind)

const formatHoldExpiry = (iso?: string) => {
  if (!iso) return null
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return null
  return date.toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Africa/Lagos",
  })
}

const PayReturnPage = () => {
  const navigate = useNavigate()
  const qc = useQueryClient()
  const [searchParams] = useSearchParams()
  const { data: user, isLoading: userLoading } = useAuth()
  const { setIsAuthModal, currency } = useAppContext()

  const bookingId = searchParams.get("bookingId")?.trim() ?? ""
  const rawKind = searchParams.get("kind")?.trim().toLowerCase() ?? ""
  const kind: BookingKind | null = isValidKind(rawKind) ? rawKind : null
  const result = searchParams.get("result")?.trim().toLowerCase() ?? ""

  const [pollStartedAt, setPollStartedAt] = useState(() => Date.now())
  const [isRedirecting, setIsRedirecting] = useState(false)
  const handledTerminalRef = useRef<string | null>(null)

  const { data, isLoading, isFetching, isError, error, dataUpdatedAt, refetch } = useQuery({
    queryKey: bookingPaymentStatusQueryKey(kind ?? "party", bookingId),
    queryFn: () => getBookingPaymentStatus(kind as BookingKind, bookingId),
    enabled: Boolean(user && bookingId && kind),
    retry: false,
    refetchOnWindowFocus: false,
    refetchInterval: (query) => {
      const status = query.state.data?.status
      if (status !== "awaiting_payment" || result === "cancelled") {
        return false
      }
      return Date.now() - pollStartedAt < POLL_TIMEOUT_MS ? POLL_INTERVAL_MS : false
    },
  })

  useEffect(() => {
    const status = data?.status
    if (!status) return
    if (status === "confirmed" && handledTerminalRef.current !== "confirmed") {
      handledTerminalRef.current = "confirmed"
      void qc.invalidateQueries({ queryKey: ["bookings"] })
      toast.success(
        kind === "party" || kind === "parties"
          ? "Payment confirmed! Your tickets are ready."
          : "Payment confirmed! Your booking is ready.",
      )
      navigate("/reservations?tab=trips", { replace: true })
      return
    }
    if (
      (status === "cancelled" || status === "expired" || status === "payment_failed") &&
      handledTerminalRef.current !== status
    ) {
      handledTerminalRef.current = status
      void qc.invalidateQueries({ queryKey: ["bookings"] })
    }
  }, [data?.status, kind, navigate, qc])

  const retryMutation = useMutation({
    mutationFn: () => retryBookingCheckout(kind as BookingKind, bookingId),
    onSuccess: (res) => {
      if (res.checkout_url) {
        setIsRedirecting(true)
        redirectToCheckout(res.checkout_url)
        return
      }
      toast.error("Couldn't get a checkout link, try again")
    },
    onError: (err: ApiError) => {
      setIsRedirecting(false)
      toast.error(getErrorMessage(err, "Couldn't restart payment, try booking again"))
    },
  })

  const handleCheckAgain = () => {
    setPollStartedAt(Date.now())
    void refetch()
  }

  const booking = data?.booking
  const isParty = kind === "party" || kind === "parties" || (booking ? "partyId" in booking : false)
  const listingPath = booking
    ? "partyId" in booking
      ? `/parties/${booking.partyId}`
      : `/homes/${booking.propertyId}`
    : "/"
  const listingLabel = isParty ? "Back to event" : "Back to home"
  const holdExpiry = formatHoldExpiry(data?.hold_expires_at ?? booking?.hold_expires_at)

  const renderCard = () => {
    if (!bookingId || !kind) {
      return (
        <div className="rounded-3xl border border-border bg-card p-8 text-center">
          <AlertCircle className="mx-auto mb-3 h-10 w-10 text-red-500" />
          <h1 className="text-xl font-bold text-foreground">Invalid payment return link</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            We couldn't find the booking details in this link. Check your reservations to see your booking status.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link
              to="/reservations?tab=trips"
              className="rounded-full bg-purple-950 px-5 py-2.5 text-sm font-bold text-white hover:bg-purple-900"
            >
              View Reservations
            </Link>
            <Link to="/" className="rounded-full border border-border px-5 py-2.5 text-sm font-bold hover:bg-muted">
              Back to home
            </Link>
          </div>
        </div>
      )
    }

    if (userLoading) {
      return (
        <div className="rounded-3xl border border-border bg-card p-10 text-center">
          <Loader2 className="mx-auto mb-3 h-8 w-8 animate-spin text-purple-600" />
          <p className="text-sm font-semibold text-muted-foreground">Loading your account...</p>
        </div>
      )
    }

    if (!user) {
      return (
        <div className="rounded-3xl border border-dashed border-border bg-card p-10 text-center">
          <h1 className="text-xl font-bold text-foreground">Log in to confirm your payment</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Sign in to your Hangaut account so we can verify your payment and open your reservation.
          </p>
          <button
            type="button"
            onClick={() => setIsAuthModal(true)}
            className="mt-6 rounded-full bg-purple-950 px-6 py-2.5 text-sm font-bold text-white hover:bg-purple-900"
          >
            Log in
          </button>
        </div>
      )
    }

    if (isLoading) {
      return (
        <div className="rounded-3xl border border-border bg-card p-10 text-center">
          <Loader2 className="mx-auto mb-3 h-9 w-9 animate-spin text-purple-600" />
          <h1 className="text-xl font-bold text-foreground">Confirming your payment...</h1>
          <p className="mt-2 text-sm text-muted-foreground">Hang tight while we verify your Pedxo Wallet payment.</p>
        </div>
      )
    }

    if (isError || !data) {
      return (
        <div className="rounded-3xl border border-border bg-card p-8 text-center">
          <AlertCircle className="mx-auto mb-3 h-10 w-10 text-red-500" />
          <h1 className="text-xl font-bold text-foreground">Couldn't check payment status</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {getErrorMessage(error as ApiError, "We ran into an issue verifying your booking payment.")}
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={handleCheckAgain}
              disabled={isFetching}
              className="inline-flex items-center gap-2 rounded-full bg-purple-950 px-5 py-2.5 text-sm font-bold text-white hover:bg-purple-900 disabled:opacity-60"
            >
              <RefreshCw className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />
              {isFetching ? "Checking..." : "Check again"}
            </button>
            <Link
              to="/reservations?tab=trips"
              className="rounded-full border border-border px-5 py-2.5 text-sm font-bold hover:bg-muted"
            >
              View Reservations
            </Link>
            <Link to="/" className="rounded-full border border-border px-5 py-2.5 text-sm font-bold hover:bg-muted">
              Back to home
            </Link>
          </div>
        </div>
      )
    }

    if (data.status === "confirmed") {
      return (
        <div className="rounded-3xl border border-border bg-card p-10 text-center">
          <Loader2 className="mx-auto mb-3 h-9 w-9 animate-spin text-green-600" />
          <h1 className="text-xl font-bold text-foreground">Payment confirmed!</h1>
          <p className="mt-2 text-sm text-muted-foreground">Taking you to your reservations...</p>
        </div>
      )
    }

    const timedOut =
      data.status === "awaiting_payment" &&
      result !== "cancelled" &&
      !isFetching &&
      dataUpdatedAt >= pollStartedAt &&
      Date.now() - pollStartedAt >= POLL_TIMEOUT_MS

    if (data.status === "awaiting_payment" && result !== "cancelled" && !timedOut) {
      return (
        <div className="rounded-3xl border border-border bg-card p-10 text-center">
          <Loader2 className="mx-auto mb-3 h-9 w-9 animate-spin text-purple-600" />
          <h1 className="text-xl font-bold text-foreground">Confirming your payment...</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Hang tight while we verify your Pedxo Wallet payment and issue your booking.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={handleCheckAgain}
              disabled={isFetching}
              className="inline-flex items-center gap-2 rounded-full border border-border px-5 py-2.5 text-sm font-bold hover:bg-muted disabled:opacity-60"
            >
              <RefreshCw className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />
              Refresh status
            </button>
            <Link
              to="/reservations?tab=trips"
              className="rounded-full border border-border px-5 py-2.5 text-sm font-bold hover:bg-muted"
            >
              View Reservations
            </Link>
          </div>
        </div>
      )
    }

    const nonPaidCopy = (() => {
      if (data.status === "expired") {
        return {
          title: "Payment hold expired",
          description:
            "Your checkout hold expired and your reserved spots were released. You can retry payment if spots are still available.",
          icon: <Clock className="mx-auto mb-3 h-10 w-10 text-amber-600" />,
        }
      }
      if (data.status === "payment_failed") {
        return {
          title: "Payment failed",
          description:
            "Your payment did not go through and the hold was released. Please try paying again or pick another booking.",
          icon: <XCircle className="mx-auto mb-3 h-10 w-10 text-red-500" />,
        }
      }
      if (data.status === "cancelled") {
        return {
          title: "Payment cancelled",
          description: "Your wallet checkout was cancelled and your reserved spots were released.",
          icon: <XCircle className="mx-auto mb-3 h-10 w-10 text-muted-foreground" />,
        }
      }
      if (data.status === "pending") {
        return {
          title: "Waiting for host approval",
          description: "This booking requires the host to accept before it's confirmed.",
          icon: <Clock className="mx-auto mb-3 h-10 w-10 text-amber-600" />,
        }
      }
      if (result === "cancelled") {
        return {
          title: "Checkout was not completed",
          description: holdExpiry
            ? `You returned from Pedxo Wallet before paying. Your spot is still held until ${holdExpiry}.`
            : "You returned from Pedxo Wallet before completing payment.",
          icon: <AlertCircle className="mx-auto mb-3 h-10 w-10 text-amber-600" />,
        }
      }
      return {
        title: "Still waiting for payment confirmation",
        description:
          "We haven't received payment confirmation from Pedxo Wallet yet. If you just paid, check again in a moment or retry checkout.",
        icon: <Clock className="mx-auto mb-3 h-10 w-10 text-amber-600" />,
      }
    })()

    const canRetry =
      data.status === "awaiting_payment" ||
      data.status === "expired" ||
      data.status === "payment_failed" ||
      data.status === "cancelled"

    return (
      <div className="rounded-3xl border border-border bg-card p-8 text-center">
        {nonPaidCopy.icon}
        <h1 className="text-xl font-bold text-foreground">{nonPaidCopy.title}</h1>
        <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">{nonPaidCopy.description}</p>

        {booking && (
          <div className="mx-auto mt-5 max-w-md rounded-2xl border border-border bg-muted/40 px-4 py-3 text-left">
            <p className="truncate text-sm font-bold text-foreground">{booking.title}</p>
            <p className="mt-0.5 text-xs font-semibold text-muted-foreground">
              Total: {formatPrice(displayPrice(booking.total, currency), currency)}
            </p>
          </div>
        )}

        <div className="mt-6 flex flex-wrap justify-center gap-3">
          {canRetry && (
            <button
              type="button"
              onClick={() => retryMutation.mutate()}
              disabled={retryMutation.isPending || isRedirecting}
              className="rounded-full bg-purple-950 px-5 py-2.5 text-sm font-bold text-white hover:bg-purple-900 disabled:opacity-60"
            >
              {isRedirecting
                ? "Redirecting..."
                : retryMutation.isPending
                  ? "Starting checkout..."
                  : data.status === "awaiting_payment"
                    ? "Complete payment"
                    : "Retry payment"}
            </button>
          )}
          {data.status === "awaiting_payment" && (
            <button
              type="button"
              onClick={handleCheckAgain}
              disabled={isFetching}
              className="inline-flex items-center gap-2 rounded-full border border-border px-5 py-2.5 text-sm font-bold hover:bg-muted disabled:opacity-60"
            >
              <RefreshCw className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />
              {isFetching ? "Checking..." : "Check again"}
            </button>
          )}
          <Link
            to="/reservations?tab=trips"
            className="rounded-full border border-border px-5 py-2.5 text-sm font-bold hover:bg-muted"
          >
            View Reservations
          </Link>
          <Link
            to={listingPath}
            className="inline-flex items-center gap-1.5 rounded-full border border-border px-5 py-2.5 text-sm font-bold hover:bg-muted"
          >
            <ArrowLeft className="h-4 w-4" />
            {listingLabel}
          </Link>
        </div>
      </div>
    )
  }

  return (
    <AppLayout>
      <div className="mx-auto max-w-xl px-4 py-12 md:px-8">{renderCard()}</div>
    </AppLayout>
  )
}

export default PayReturnPage
