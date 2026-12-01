import gsap from "gsap";
import { AlertOctagon, CopyCheck, RefreshCw, ShieldAlert, Timer } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import * as React from "react";
import {
  DisintegratingReceipt,
  type ReceiptEndingMode,
} from "@/components/DisintegratingReceipt";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  ApiRequestError,
  cancelEscrowOrder,
  fetchEscrowOrder,
  lockEscrowOrder,
} from "@/lib/api";
import { cn } from "@/lib/utils";
import type { EscrowOrder, Item } from "@/types/escrow";

interface RegretOverlayProps {
  order: EscrowOrder;
  item: Item;
  onRolledBack: (itemId: number, updatedOrder: EscrowOrder) => void;
  onFinalized: (updatedOrder: EscrowOrder) => void;
  onClose: () => void;
}

interface RetryToast {
  id: number;
  httpStatus: number;
  cacheHeader: string | null;
  orderId: number;
  hitNumber: number;
}

function formatCountdown(ms: number): string {
  const clamped = Math.max(0, ms);
  const totalSeconds = Math.floor(clamped / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  const centiseconds = Math.floor((clamped % 1000) / 10);
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}.${String(
    centiseconds
  ).padStart(2, "0")}`;
}

export function RegretOverlay({
  order,
  item,
  onRolledBack,
  onFinalized,
  onClose,
}: RegretOverlayProps) {
  const overlayRef = React.useRef<HTMLDivElement>(null);

  const [currentOrder, setCurrentOrder] = React.useState<EscrowOrder>(order);
  const [mode, setMode] = React.useState<ReceiptEndingMode>("ACTIVE");
  const [remainingMs, setRemainingMs] = React.useState<number>(() =>
    Math.max(0, Date.parse(order.expiresAt) - Date.now())
  );
  const [awaitingFinalizer, setAwaitingFinalizer] = React.useState(false);
  const [cancelling, setCancelling] = React.useState(false);
  const [retrying, setRetrying] = React.useState(false);
  const [retryCount, setRetryCount] = React.useState(0);
  const [retryToast, setRetryToast] = React.useState<RetryToast | null>(null);
  const [actionError, setActionError] = React.useState<string | null>(null);

  // GSAP clip-path wipe entrance
  React.useLayoutEffect(() => {
    const el = overlayRef.current;
    if (!el) return;

    const ctx = gsap.context(() => {
      gsap.fromTo(
        el,
        { clipPath: "inset(100% 0% 0% 0%)" },
        { clipPath: "inset(0% 0% 0% 0%)", duration: 0.55, ease: "power4.out" }
      );
    }, el);

    return () => ctx.revert();
  }, []);

  // Server-synced countdown bound to backend expiresAt
  React.useEffect(() => {
    if (mode !== "ACTIVE") return;

    const expiresAtMs = Date.parse(currentOrder.expiresAt);
    let rafId = 0;

    const tick = () => {
      const left = Math.max(0, expiresAtMs - Date.now());
      setRemainingMs(left);
      if (left <= 0) {
        setAwaitingFinalizer(true);
        return;
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [mode, currentOrder.expiresAt]);

  // Poll backend GET /api/orders/{id} once countdown hits 00:00.00 until FinalizerWorker commits
  React.useEffect(() => {
    if (mode !== "ACTIVE" || !awaitingFinalizer) return;

    let active = true;
    const checkServerStatus = async () => {
      try {
        const latest = await fetchEscrowOrder(currentOrder.id);
        if (!active) return;

        if (latest.status === "FINALIZED") {
          setCurrentOrder(latest);
          setAwaitingFinalizer(false);
          setMode("FINALIZED");
          onFinalized(latest);
        } else if (latest.status === "ROLLED_BACK") {
          setCurrentOrder(latest);
          setAwaitingFinalizer(false);
          setMode("CANCELLED");
          onRolledBack(latest.itemId, latest);
        }
      } catch {
        // Keep polling on transient read failure while awaiting finalizer sweep
      }
    };

    void checkServerStatus();
    const interval = window.setInterval(() => {
      void checkServerStatus();
    }, 450);

    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [mode, awaitingFinalizer, currentOrder.id, onFinalized, onRolledBack]);

  // Auto-hide retry toast after 3.2s
  React.useEffect(() => {
    if (!retryToast) return;
    const timer = window.setTimeout(() => setRetryToast(null), 3200);
    return () => window.clearTimeout(timer);
  }, [retryToast]);

  const handleSimulateRetry = async () => {
    if (mode !== "ACTIVE" || retrying) return;
    setRetrying(true);
    setActionError(null);
    try {
      const res = await lockEscrowOrder(
        currentOrder.itemId,
        currentOrder.idempotencyKey,
        currentOrder.buyerId
      );
      const nextCount = retryCount + 1;
      setRetryCount(nextCount);
      setRetryToast({
        id: Date.now(),
        httpStatus: res.httpStatus,
        cacheHeader: res.cacheHeader,
        orderId: res.order.id,
        hitNumber: nextCount,
      });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Retry replay failed");
    } finally {
      setRetrying(false);
    }
  };

  const handleAbortAndRollback = async () => {
    if (mode !== "ACTIVE" || cancelling) return;
    setCancelling(true);
    setActionError(null);
    try {
      const rolledBack = await cancelEscrowOrder(currentOrder.id);
      setCurrentOrder(rolledBack);
      setAwaitingFinalizer(false);
      setMode("CANCELLED");
      onRolledBack(rolledBack.itemId, rolledBack);
    } catch (err) {
      if (err instanceof ApiRequestError && err.status === 409) {
        try {
          const latest = await fetchEscrowOrder(currentOrder.id);
          if (latest.status === "FINALIZED") {
            setActionError(
              "409 CONFLICT — TOO LATE! FinalizerWorker already finalized this order."
            );
            setCurrentOrder(latest);
            setAwaitingFinalizer(false);
            setMode("FINALIZED");
            onFinalized(latest);
            return;
          }
        } catch {
          // Fall through to error display below
        }
      }
      setActionError(err instanceof Error ? err.message : "Rollback failed");
    } finally {
      setCancelling(false);
    }
  };

  const progressPercent = Math.min(100, Math.max(0, (remainingMs / 60_000) * 100));
  const urgent = remainingMs <= 10_000 && mode === "ACTIVE";

  return (
    <div
      ref={overlayRef}
      role="dialog"
      aria-modal="true"
      aria-label="Active Escrow Regret Vault"
      className="fixed inset-0 z-50 overflow-y-auto bg-background/95 backdrop-blur-xs"
    >
      {/* Yellow Brutalist Retry Toast */}
      <AnimatePresence>
        {retryToast && (
          <motion.div
            key={retryToast.id}
            initial={{ y: -24, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: -20, opacity: 0 }}
            role="status"
            className="fixed right-4 top-4 z-[60] max-w-sm border-2 border-border bg-secondary px-4 py-3 font-mono text-xs font-black text-secondary-foreground shadow-lg"
          >
            <div className="flex items-center gap-2">
              <CopyCheck className="h-4 w-4 shrink-0" />
              <span>{retryToast.httpStatus} OK — REDIS CACHE HIT</span>
            </div>
            <p className="mt-1 text-[11px] font-bold">
              REPLAY #{retryToast.hitNumber} · SAME ORDER #{retryToast.orderId} · X-IDEMPOTENCY-CACHE:{" "}
              {retryToast.cacheHeader ?? "HIT"} · STOCK UNTOUCHED
            </p>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="mx-auto flex min-h-screen max-w-4xl flex-col justify-center px-4 py-10 sm:px-6">
        <div className="border-2 border-border bg-card p-6 shadow-xl sm:p-8">
          {/* Header strip */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-border pb-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="primary">ESCROW VAULT ACTIVE</Badge>
              <Badge variant="outline">ORDER #{currentOrder.id}</Badge>
              {retryCount > 0 && (
                <Badge variant="default">IDEMPOTENCY HITS: {retryCount}</Badge>
              )}
            </div>
            <span className="font-mono text-[11px] font-bold uppercase text-muted-foreground">
              EXPIRES AT {new Date(currentOrder.expiresAt).toISOString()}
            </span>
          </div>

          {mode === "ACTIVE" && (
            <div className="my-6 space-y-5">
              {/* Server-synced countdown */}
              <div className="border-2 border-border bg-muted p-5 text-center shadow-md">
                <div className="mb-1 flex items-center justify-center gap-2 font-mono text-xs font-black uppercase text-muted-foreground">
                  <Timer className="h-4 w-4" />
                  <span>
                    {awaitingFinalizer
                      ? "WINDOW EXPIRED · CONFIRMING FINALIZER WORKER..."
                      : "REGRET COUNTDOWN (SYNCED TO SERVER EXPIRES_AT)"}
                  </span>
                </div>

                <div
                  className={cn(
                    "font-mono text-5xl font-black tracking-tight tabular-nums sm:text-6xl",
                    urgent ? "text-destructive" : "text-foreground"
                  )}
                >
                  {formatCountdown(remainingMs)}
                </div>

                <div className="mt-4 h-3.5 w-full border-2 border-border bg-background">
                  <div
                    className={cn(
                      "h-full transition-none",
                      urgent ? "bg-destructive" : "bg-secondary"
                    )}
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
              </div>

              {actionError && (
                <div
                  role="alert"
                  className="flex items-center gap-2 border-2 border-border bg-destructive px-4 py-3 font-mono text-xs font-bold text-destructive-foreground shadow-sm"
                >
                  <ShieldAlert className="h-4 w-4 shrink-0" />
                  <span>{actionError}</span>
                </div>
              )}

              <DisintegratingReceipt
                mode="ACTIVE"
                order={currentOrder}
                item={item}
                onClose={onClose}
              />

              {/* Dual Action Controls */}
              <div className="grid gap-3 pt-2 sm:grid-cols-2">
                <Button
                  variant="secondary"
                  size="lg"
                  disabled={retrying || cancelling || awaitingFinalizer}
                  onClick={() => void handleSimulateRetry()}
                  className="w-full"
                >
                  <RefreshCw className={cn("h-4 w-4", retrying && "animate-spin")} />
                  {retrying ? "REPLAYING KEY..." : "SIMULATE DOUBLE-CLICK RETRY"}
                </Button>

                <Button
                  variant="default"
                  size="lg"
                  disabled={cancelling || awaitingFinalizer}
                  onClick={() => void handleAbortAndRollback()}
                  className="w-full bg-destructive text-destructive-foreground"
                >
                  <AlertOctagon className="h-4 w-4" />
                  {cancelling ? "ROLLING BACK..." : "I REGRET THIS — ABORT & ROLLBACK"}
                </Button>
              </div>
            </div>
          )}

          {mode !== "ACTIVE" && (
            <div className="py-6">
              {actionError && (
                <div
                  role="alert"
                  className="mx-auto mb-4 flex max-w-md items-center gap-2 border-2 border-border bg-destructive px-4 py-2.5 font-mono text-xs font-bold text-destructive-foreground"
                >
                  <ShieldAlert className="h-4 w-4 shrink-0" />
                  <span>{actionError}</span>
                </div>
              )}
              <DisintegratingReceipt
                mode={mode}
                order={currentOrder}
                item={item}
                onClose={onClose}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
