import gsap from "gsap";
import { CheckCircle2, RotateCcw, Ticket } from "lucide-react";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { CurrencyTransfer } from "@/components/ui/currency-transfer";
import { ReceiptPrinter } from "@/components/ui/receipt-printer";
import { formatPriceCents } from "@/lib/api";
import type { EscrowOrder, Item } from "@/types/escrow";

export type ReceiptEndingMode = "ACTIVE" | "CANCELLED" | "FINALIZED";

interface DisintegratingReceiptProps {
  mode: ReceiptEndingMode;
  order: EscrowOrder;
  item: Item;
  onClose: () => void;
}

interface PixelShard {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  rotation: number;
  vRot: number;
}

const SHARD_COLORS = ["#000000", "#ff3333", "#ffea00", "#000000", "#ff3333"];

/**
 * Dual-ending ticket stage:
 * - Path A (CANCELLED): Canvas + GSAP square pixel disintegration into stock +1 confirmation.
 * - Path B (FINALIZED): CurrencyTransfer animation -> ReceiptPrinter thermal receipt.
 */
export function DisintegratingReceipt({
  mode,
  order,
  item,
  onClose,
}: DisintegratingReceiptProps) {
  const containerRef = React.useRef<HTMLDivElement>(null);
  const ticketRef = React.useRef<HTMLDivElement>(null);
  const canvasRef = React.useRef<HTMLCanvasElement>(null);

  const [disintegrated, setDisintegrated] = React.useState(false);
  const [finalStage, setFinalStage] = React.useState<"TRANSFER" | "PRINTER">("TRANSFER");

  React.useEffect(() => {
    if (mode !== "FINALIZED") {
      setFinalStage("TRANSFER");
    }
  }, [mode, order.id]);

  // Path A: GSAP + Canvas pixel disintegration on rollback
  React.useEffect(() => {
    if (mode !== "CANCELLED") {
      setDisintegrated(false);
      return;
    }

    const container = containerRef.current;
    const ticket = ticketRef.current;
    const canvas = canvasRef.current;
    if (!container || !ticket || !canvas) {
      setDisintegrated(true);
      return;
    }

    const rect = ticket.getBoundingClientRect();
    const width = Math.max(320, Math.round(rect.width));
    const height = Math.max(220, Math.round(rect.height));
    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext("2d");
    if (!ctx) {
      setDisintegrated(true);
      return;
    }

    const shards: PixelShard[] = [];
    const step = 14;
    for (let y = 8; y < height - 8; y += step) {
      for (let x = 8; x < width - 8; x += step) {
        const angle = Math.atan2(y - height / 2, x - width / 2) + (Math.random() - 0.5) * 0.9;
        const speed = 2.2 + Math.random() * 6.5;
        shards.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 1.5,
          size: 6 + Math.floor(Math.random() * 7),
          color: SHARD_COLORS[(shards.length + Math.floor(Math.random() * 3)) % SHARD_COLORS.length],
          alpha: 1,
          rotation: 0,
          vRot: (Math.random() - 0.5) * 0.25,
        });
      }
    }

    const progress = { t: 0 };

    const gsapCtx = gsap.context(() => {
      gsap.to(ticket, {
        opacity: 0,
        scale: 0.94,
        duration: 0.28,
        ease: "power2.in",
      });

      gsap.to(progress, {
        t: 1,
        duration: 1.15,
        ease: "power2.out",
        onUpdate: () => {
          ctx.clearRect(0, 0, width, height);
          for (const shard of shards) {
            shard.x += shard.vx;
            shard.y += shard.vy;
            shard.vy += 0.18;
            shard.rotation += shard.vRot;
            shard.alpha = Math.max(0, 1 - progress.t * 1.05);

            if (shard.alpha <= 0.01) continue;
            ctx.save();
            ctx.globalAlpha = shard.alpha;
            ctx.translate(shard.x, shard.y);
            ctx.rotate(shard.rotation);
            ctx.fillStyle = shard.color;
            ctx.fillRect(-shard.size / 2, -shard.size / 2, shard.size, shard.size);
            ctx.restore();
          }
        },
        onComplete: () => {
          ctx.clearRect(0, 0, width, height);
          setDisintegrated(true);
        },
      });
    }, container);

    return () => {
      gsapCtx.revert();
    };
  }, [mode]);

  if (mode === "FINALIZED") {
    return (
      <div className="space-y-5">
        {finalStage === "TRANSFER" ? (
          <CurrencyTransfer
            orderId={order.id}
            priceCents={item.priceCents}
            itemTitle={item.title}
            onComplete={() => setFinalStage("PRINTER")}
          />
        ) : (
          <div className="space-y-5">
            <ReceiptPrinter order={order} item={item} />
            <div className="flex justify-center">
              <Button variant="secondary" size="lg" onClick={onClose}>
                RETURN TO DROP SHELF
              </Button>
            </div>
          </div>
        )}
      </div>
    );
  }

  if (mode === "CANCELLED" && disintegrated) {
    return (
      <div className="mx-auto max-w-md border-2 border-border bg-card p-6 text-center shadow-lg">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center border-2 border-border bg-secondary text-secondary-foreground shadow-sm">
          <RotateCcw className="h-6 w-6" />
        </div>
        <h3 className="font-mono text-lg font-black uppercase">
          ESCROW ABORTED // ROLLED BACK
        </h3>
        <p className="mt-2 font-mono text-xs text-muted-foreground">
          Order <span className="font-black text-foreground">#{order.id}</span> was unlocked and
          rolled back atomically in PostgreSQL.
        </p>
        <div className="my-4 flex items-center justify-center gap-2 border-2 border-border bg-[#00cc66] px-3 py-2 font-mono text-xs font-black uppercase text-black">
          <CheckCircle2 className="h-4 w-4" />
          <span>CAROUSEL STOCK RESTORED (+1)</span>
        </div>
        <Button variant="secondary" size="lg" onClick={onClose} className="w-full">
          RETURN TO DROP SHELF
        </Button>
      </div>
    );
  }

  return (
    <div ref={containerRef} className="relative mx-auto w-full max-w-md">
      <div
        ref={ticketRef}
        className="border-2 border-border bg-card p-5 font-mono text-xs shadow-lg"
      >
        <div className="flex items-center justify-between border-b-2 border-dashed border-border pb-3">
          <span className="flex items-center gap-2 font-black uppercase">
            <Ticket className="h-4 w-4 text-primary" />
            ESCROW HOLD TICKET #{order.id}
          </span>
          <span className="border-2 border-border bg-secondary px-2 py-0.5 text-[10px] font-black text-secondary-foreground">
            {order.status}
          </span>
        </div>

        <div className="mt-3 space-y-1.5 text-[11px]">
          <div className="flex justify-between gap-2">
            <span className="text-muted-foreground">ITEM</span>
            <span className="max-w-[220px] truncate text-right font-black uppercase">
              {item.title}
            </span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-muted-foreground">AMOUNT HELD</span>
            <span className="font-black">{formatPriceCents(item.priceCents)}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-muted-foreground">IDEMPOTENCY-KEY</span>
            <span className="font-bold">{order.idempotencyKey}</span>
          </div>
        </div>
      </div>

      {mode === "CANCELLED" && (
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full"
        />
      )}
    </div>
  );
}
