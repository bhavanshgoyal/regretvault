import { Printer } from "lucide-react";
import { motion } from "motion/react";
import { formatPriceCents } from "@/lib/api";
import type { EscrowOrder, Item } from "@/types/escrow";

interface ReceiptPrinterProps {
  order: EscrowOrder;
  item: Item;
}

/**
 * Kokonut UI-inspired ReceiptPrinter sliding out a Neo-Brutalist monospace thermal receipt.
 */
export function ReceiptPrinter({ order, item }: ReceiptPrinterProps) {
  return (
    <div className="mx-auto w-full max-w-md">
      {/* Printer housing */}
      <div className="border-2 border-border bg-foreground px-4 py-3 text-background shadow-lg">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 font-mono text-xs font-black uppercase tracking-wider">
            <Printer className="h-4 w-4" />
            <span>THERMAL RECEIPT PRINTER // RV-01</span>
          </div>
          <div className="flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase">
            <span className="inline-block h-2.5 w-2.5 border border-background bg-[#00cc66]" />
            <span>PRINTED</span>
          </div>
        </div>
        <div className="mt-3 h-2.5 border border-background bg-muted-foreground/30" />
      </div>

      {/* Sliding thermal receipt */}
      <div className="-mt-1 overflow-hidden px-3">
        <motion.div
          initial={{ y: -220, opacity: 0.4 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ duration: 0.85, ease: [0.16, 1, 0.3, 1] }}
          className="border-x-2 border-b-2 border-border bg-card p-5 font-mono text-xs text-card-foreground shadow-lg"
        >
          <div className="border-b-2 border-dashed border-border pb-3 text-center">
            <p className="text-sm font-black uppercase tracking-widest">
              REGRETVAULT // ESCROW RECEIPT
            </p>
            <p className="mt-0.5 text-[10px] text-muted-foreground">
              FINALIZER WORKER (FOR UPDATE SKIP LOCKED)
            </p>
          </div>

          <div className="my-4 space-y-2 text-[11px]">
            <div className="flex justify-between gap-2">
              <span className="text-muted-foreground">ORDER ID</span>
              <span className="font-black">#{order.id}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-muted-foreground">DROP ITEM</span>
              <span className="max-w-[210px] truncate text-right font-black uppercase">
                {item.title}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-muted-foreground">BUYER ID</span>
              <span className="font-bold">{order.buyerId}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-muted-foreground">LOCK MODE</span>
              <span className="font-bold">PESSIMISTIC_WRITE</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-muted-foreground">IDEMPOTENCY KEY</span>
              <span className="font-bold">{order.idempotencyKey.slice(0, 18)}...</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-muted-foreground">EXPIRES AT (UTC)</span>
              <span className="font-bold">
                {new Date(order.expiresAt).toISOString().slice(11, 19)}Z
              </span>
            </div>
          </div>

          <div className="border-t-2 border-dashed border-border pt-3">
            <div className="flex items-center justify-between text-sm font-black">
              <span>TOTAL CHARGED</span>
              <span>{formatPriceCents(item.priceCents)}</span>
            </div>

            <div className="mt-3 border-2 border-border bg-[#00cc66] py-2 text-center text-xs font-black uppercase tracking-widest text-black">
              STATUS: FINALIZED
            </div>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
