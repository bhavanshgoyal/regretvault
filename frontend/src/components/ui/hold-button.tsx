import * as React from "react";
import { ParticleButton } from "@/components/ui/particle-button";
import { cn } from "@/lib/utils";

interface HoldButtonProps {
  holdDurationMs?: number;
  label: string;
  loadingLabel?: string;
  disabled?: boolean;
  isLoading?: boolean;
  onComplete: () => void;
  className?: string;
}

/**
 * ReactBits-inspired HoldButton paired with Kokonut ParticleButton burst on hold completion.
 */
export function HoldButton({
  holdDurationMs = 1500,
  label,
  loadingLabel = "LOCKING ESCROW...",
  disabled = false,
  isLoading = false,
  onComplete,
  className,
}: HoldButtonProps) {
  const [progress, setProgress] = React.useState(0);
  const [holding, setHolding] = React.useState(false);
  const [burstKey, setBurstKey] = React.useState(0);

  const rafRef = React.useRef<number | null>(null);
  const startTimeRef = React.useRef<number>(0);
  const completedRef = React.useRef<boolean>(false);

  const stopHold = React.useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    setHolding(false);
    setProgress(0);
  }, []);

  const startHold = React.useCallback(() => {
    if (disabled || isLoading || holding) {
      return;
    }
    completedRef.current = false;
    setHolding(true);
    startTimeRef.current = performance.now();

    const tick = (now: number) => {
      const elapsed = now - startTimeRef.current;
      const ratio = Math.min(1, elapsed / holdDurationMs);
      setProgress(ratio);

      if (ratio >= 1 && !completedRef.current) {
        completedRef.current = true;
        stopHold();
        setBurstKey((prev) => prev + 1);
        onComplete();
        return;
      }

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
  }, [disabled, isLoading, holding, holdDurationMs, onComplete, stopHold]);

  React.useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  const remainingSeconds = ((1 - progress) * (holdDurationMs / 1000)).toFixed(2);

  return (
    <ParticleButton
      triggerBurstKey={burstKey}
      disabled={disabled || isLoading}
      onPointerDown={(e) => {
        e.stopPropagation();
        startHold();
      }}
      onPointerUp={(e) => {
        e.stopPropagation();
        stopHold();
      }}
      onPointerLeave={() => {
        if (holding) stopHold();
      }}
      onPointerCancel={() => {
        if (holding) stopHold();
      }}
      onKeyDown={(e) => {
        if ((e.key === " " || e.key === "Enter") && !e.repeat) {
          e.preventDefault();
          startHold();
        }
      }}
      onKeyUp={(e) => {
        if (e.key === " " || e.key === "Enter") {
          e.preventDefault();
          stopHold();
        }
      }}
      className={cn(
        "relative select-none overflow-hidden rounded-none border-2 border-border bg-primary px-4 py-3 font-mono text-xs font-extrabold uppercase tracking-wider text-primary-foreground shadow-md transition-transform cursor-pointer",
        "active:translate-x-[2px] active:translate-y-[2px] active:shadow-none",
        "disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground disabled:opacity-75",
        className
      )}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-0 bg-secondary transition-none"
        style={{ width: `${progress * 100}%` }}
      />
      <span
        className={cn(
          "relative z-10 flex items-center justify-center gap-2",
          progress > 0.45 && "text-secondary-foreground"
        )}
      >
        {isLoading
          ? loadingLabel
          : holding
            ? `HOLDING... ${remainingSeconds}s`
            : label}
      </span>
    </ParticleButton>
  );
}
