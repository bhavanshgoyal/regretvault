import { ArrowRight, Check, Landmark, ShieldCheck } from "lucide-react";
import { motion } from "motion/react";
import * as React from "react";
import { formatPriceCents } from "@/lib/api";

interface CurrencyTransferProps {
  orderId: number;
  priceCents: number;
  itemTitle: string;
  onComplete: () => void;
}

/**
 * Kokonut UI-inspired CurrencyTransfer adapted to Neo-Brutalist ledger settlement.
 */
export function CurrencyTransfer({
  orderId,
  priceCents,
  itemTitle,
  onComplete,
}: CurrencyTransferProps) {
  const [settled, setSettled] = React.useState(false);
  const onCompleteRef = React.useRef(onComplete);
  onCompleteRef.current = onComplete;

  React.useEffect(() => {
    const settleTimer = window.setTimeout(() => setSettled(true), 950);
    const doneTimer = window.setTimeout(() => onCompleteRef.current(), 1550);
    return () => {
      window.clearTimeout(settleTimer);
      window.clearTimeout(doneTimer);
    };
  }, []);

  return (
    <div className="mx-auto w-full max-w-md border-2 border-border bg-card p-6 shadow-lg">
      <div className="flex items-center justify-between border-b-2 border-border pb-3">
        <span className="font-mono text-xs font-black uppercase tracking-wider">
          MERCHANT SETTLEMENT // ORDER #{orderId}
        </span>
        <span className="border-2 border-border bg-secondary px-2 py-0.5 font-mono text-[10px] font-black text-secondary-foreground">
          {settled ? "CAPTURED" : "CAPTURING..."}
        </span>
      </div>

      <div className="my-6 flex items-center justify-between gap-3">
        <div className="flex flex-col items-center gap-1.5 border-2 border-border bg-muted px-3 py-3">
          <ShieldCheck className="h-5 w-5 text-accent" />
          <span className="font-mono text-[10px] font-black uppercase">ESCROW VAULT</span>
        </div>

        <div className="relative flex-1 overflow-hidden border-2 border-border bg-muted py-2">
          <motion.div
            initial={{ x: "-100%" }}
            animate={{ x: "0%" }}
            transition={{ duration: 0.9, ease: "easeInOut" }}
            className="absolute inset-0 bg-[#00cc66]"
          />
          <div className="relative z-10 flex items-center justify-center gap-1 font-mono text-xs font-black text-black">
            <span>{formatPriceCents(priceCents)}</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </div>
        </div>

        <div className="flex flex-col items-center gap-1.5 border-2 border-border bg-muted px-3 py-3">
          {settled ? (
            <motion.div
              initial={{ scale: 0.4, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ type: "spring", stiffness: 360, damping: 20 }}
              className="flex h-5 w-5 items-center justify-center bg-[#00cc66] text-black"
            >
              <Check className="h-4 w-4 stroke-[3]" />
            </motion.div>
          ) : (
            <Landmark className="h-5 w-5 text-foreground" />
          )}
          <span className="font-mono text-[10px] font-black uppercase">FINAL LEDGER</span>
        </div>
      </div>

      <p className="text-center font-mono text-[11px] font-bold uppercase text-muted-foreground">
        {settled
          ? `FUNDS CAPTURED FOR ${itemTitle} — PRINTING RECEIPT...`
          : "ESCROW EXPIRED · FINALIZER COMMITTED · SETTLING CAPTURE..."}
      </p>
    </div>
  );
}
