import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowRight,
  ChevronLeft,
  Eye,
  EyeOff,
  Wallet as WalletIcon,
} from "lucide-react";
import type React from "react";
import { useState } from "react";
import { toast } from "react-hot-toast";
import { useNavigate } from "react-router-dom";
import { adminCaller } from "../interceptors/http";
import { getErrorMessage, type ApiError } from "../lib/errors";
import useAuth from "./hooks/useAuth";

interface HostPayoutBannerProps {
  onLinkClick?: () => void;
  compact?: boolean;
}

export const HostPayoutBanner: React.FC<HostPayoutBannerProps> = ({
  onLinkClick,
  compact = false,
}) => {
  const navigate = useNavigate();
  const { data: user, isLoading } = useAuth();

  if (isLoading || !user) return null;
  const walletEmail = String(
    (user as { pedxoWalletEmail?: string }).pedxoWalletEmail || "",
  ).trim();
  if (walletEmail) return null;

  return (
    <div
      className={`rounded-3xl border border-amber-300/80 bg-amber-50/90 dark:bg-amber-950/30 dark:border-amber-700/60 ${
        compact ? "px-4 py-3" : "p-4 sm:p-5"
      } flex flex-col sm:flex-row sm:items-center justify-between gap-3`}
    >
      <div className="flex items-start gap-3">
        <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-amber-200/70 text-amber-900 dark:bg-amber-900/60 dark:text-amber-200">
          <AlertTriangle className="h-4 w-4" />
        </div>
        <div>
          <p className="text-xs sm:text-sm font-bold text-amber-950 dark:text-amber-100">
            Action required: Link your Pedxo Pay wallet
          </p>
          <p className="mt-0.5 text-[11px] sm:text-xs text-amber-900/85 dark:text-amber-200/85">
            Link your Pedxo Pay wallet to host listings and receive 85% of every
            booking payout directly on your weekly or monthly schedule.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 shrink-0 pl-12 sm:pl-0">
        <button
          type="button"
          onClick={() =>
            onLinkClick ? onLinkClick() : navigate("/host?p=wallet")
          }
          className="inline-flex items-center gap-1.5 rounded-full bg-purple-950 px-4 py-2 text-xs font-bold text-white hover:bg-purple-900 transition cursor-pointer"
        >
          <span>Link Pedxo Wallet</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
        <a
          href="https://wallet.pedxo.com/create-account"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center rounded-full border border-amber-400/80 bg-white/80 dark:bg-background px-3.5 py-2 text-xs font-semibold text-amber-950 dark:text-amber-100 hover:bg-white transition"
        >
          Create Pedxo Wallet →
        </a>
      </div>
    </div>
  );
};

interface HostWalletLinkGateProps {
  onBack?: () => void;
  title?: string;
}

export const HostWalletLinkGate: React.FC<HostWalletLinkGateProps> = ({
  onBack,
  title = "Link your Pedxo Pay wallet before hosting",
}) => {
  const qc = useQueryClient();
  const [pedxoEmail, setPedxoEmail] = useState("");
  const [pedxoPassword, setPedxoPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [payoutSchedule, setPayoutSchedule] = useState<"weekly" | "monthly">(
    "weekly",
  );

  const linkMutation = useMutation({
    mutationFn: (payload: {
      pedxoWalletEmail: string;
      pedxoWalletPassword: string;
      payoutSchedule: "weekly" | "monthly";
    }) => adminCaller.patch("/users/profile", payload).then((r) => r.data),
    onSuccess: (updatedUser) => {
      qc.setQueryData(["profile"], updatedUser);
      void qc.invalidateQueries({ queryKey: ["profile"] });
      void qc.invalidateQueries({ queryKey: ["auth"] });
      toast.success("Pedxo Pay wallet linked! You can now host on Hangaut.");
    },
    onError: (err: ApiError) => {
      toast.error(
        getErrorMessage(
          err,
          "Could not verify your Pedxo Pay email and password.",
        ),
      );
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = pedxoEmail.trim();
    if (!cleanEmail) {
      toast.error("Please enter your Pedxo Pay email address.");
      return;
    }
    if (!pedxoPassword.trim()) {
      toast.error("Please enter your Pedxo Pay password to verify ownership.");
      return;
    }
    linkMutation.mutate({
      pedxoWalletEmail: cleanEmail,
      pedxoWalletPassword: pedxoPassword,
      payoutSchedule,
    });
  };

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      {onBack && (
        <header className="border-b border-border px-4 py-4 md:px-8 flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="flex items-center gap-1.5 rounded-full border border-border px-4 py-2 text-sm font-semibold text-foreground hover:bg-muted transition cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" />
            <span>Back</span>
          </button>
        </header>
      )}

      <main className="grow flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-lg rounded-3xl border border-border bg-card p-6 sm:p-8 shadow-sm space-y-5">
          <div className="flex items-center gap-3">
            <div className="h-12 w-12 rounded-2xl bg-purple-950/10 text-purple-950 dark:text-purple-300 flex items-center justify-center shrink-0">
              <WalletIcon className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-lg sm:text-xl font-bold text-foreground tracking-tight">
                {title}
              </h1>
              <p className="text-xs text-muted-foreground mt-0.5">
                Both new and existing Hangaut hosts must link a verified Pedxo
                Pay wallet before creating or publishing a listing.
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-border bg-muted/30 p-4 text-xs text-muted-foreground space-y-1">
            <p className="font-semibold text-foreground">
              How host payouts work
            </p>
            <p>
              You receive <strong>85%</strong> of every booking directly into
              your linked Pedxo Pay wallet (15% Hangaut platform fee). Funds
              unlock automatically on your chosen weekly or monthly schedule.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div>
              <label className="block text-xs font-semibold text-foreground mb-1">
                Pedxo Pay Email
              </label>
              <input
                type="email"
                required
                placeholder="you@example.com"
                value={pedxoEmail}
                onChange={(e) => setPedxoEmail(e.target.value)}
                className="w-full rounded-full border border-border bg-background px-4 py-2.5 text-xs text-foreground outline-none focus:border-purple-900"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-foreground mb-1">
                Pedxo Pay Password
              </label>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  autoComplete="current-password"
                  placeholder="Enter your Pedxo Pay password"
                  value={pedxoPassword}
                  onChange={(e) => setPedxoPassword(e.target.value)}
                  className="w-full rounded-full border border-border bg-background pl-4 pr-10 py-2.5 text-xs text-foreground outline-none focus:border-purple-900"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  {showPassword ? (
                    <EyeOff className="h-3.5 w-3.5" />
                  ) : (
                    <Eye className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-foreground mb-1">
                Payout Schedule
              </label>
              <select
                value={payoutSchedule}
                onChange={(e) =>
                  setPayoutSchedule(e.target.value as "weekly" | "monthly")
                }
                className="w-full rounded-full border border-border bg-background px-4 py-2.5 text-xs font-semibold text-foreground outline-none cursor-pointer"
              >
                <option value="weekly">Weekly unlock (7 days)</option>
                <option value="monthly">Monthly unlock (30 days)</option>
              </select>
            </div>

            <button
              type="submit"
              disabled={linkMutation.isPending}
              className="w-full rounded-full bg-purple-950 px-5 py-3 text-xs font-bold text-white hover:bg-purple-900 disabled:opacity-60 transition cursor-pointer"
            >
              {linkMutation.isPending
                ? "Verifying Pedxo Pay wallet..."
                : "Verify & Link Pedxo Pay Wallet"}
            </button>
          </form>

          <p className="text-center text-xs text-muted-foreground">
            Don&apos;t have a Pedxo Pay account yet?{" "}
            <a
              href="https://wallet.pedxo.com/create-account"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-purple-950 dark:text-purple-300 underline hover:opacity-80"
            >
              Create a Pedxo Pay Wallet →
            </a>
          </p>
        </div>
      </main>
    </div>
  );
};
