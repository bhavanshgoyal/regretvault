import { Lock, RotateCcw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CardFlip } from "@/components/ui/card-flip";
import { HoldButton } from "@/components/ui/hold-button";
import { formatPriceCents } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { Item } from "@/types/escrow";

interface ProductFlipCardProps {
  item: Item;
  isFlipped: boolean;
  isLocking: boolean;
  onFlipToggle: () => void;
  onLockEscrow: (item: Item) => void;
}

export function ProductFlipCard({
  item,
  isFlipped,
  isLocking,
  onFlipToggle,
  onLockEscrow,
}: ProductFlipCardProps) {
  const outOfStock = item.stockCount <= 0;

  const front = (
    <div className="flex h-full flex-col justify-between p-4">
      <div>
        <div className="mb-3 flex items-center justify-between gap-2">
          <Badge variant="outline" className="text-[10px]">
            {item.category}
          </Badge>
          <span className="font-mono text-xs font-black text-muted-foreground">
            DROP #{String(item.id).padStart(2, "0")}
          </span>
        </div>

        <div className="mb-3 overflow-hidden border-2 border-border bg-muted">
          <img
            src={item.imageUrl}
            alt={item.title}
            className="h-44 w-full object-cover"
            draggable={false}
          />
        </div>

        <h3 className="line-clamp-2 text-lg font-black uppercase leading-tight tracking-tight">
          {item.title}
        </h3>
      </div>

      <div className="mt-3 border-t-2 border-border pt-3">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-xl font-black">
            {formatPriceCents(item.priceCents)}
          </span>
          <Badge variant={outOfStock ? "primary" : "default"}>
            {outOfStock ? "SOLD OUT" : `STOCK: ${item.stockCount}`}
          </Badge>
        </div>

        <div className="mt-2.5 flex items-center justify-between font-mono text-[11px] font-bold uppercase text-muted-foreground">
          <span>CLICK CARD TO FLIP</span>
          <span className="text-foreground">LOCK -&gt;</span>
        </div>
      </div>
    </div>
  );

  const back = (
    <div className="flex h-full flex-col justify-between p-4">
      <div>
        <div className="mb-3 flex items-center justify-between gap-2">
          <Badge variant="accent" className="text-[10px]">
            <Lock className="h-3 w-3" />
            PESSIMISTIC_WRITE
          </Badge>
          <Button
            variant="outline"
            size="sm"
            onClick={(e) => {
              e.stopPropagation();
              onFlipToggle();
            }}
            aria-label="Flip back to product overview"
          >
            <RotateCcw className="h-3 w-3" />
            FRONT
          </Button>
        </div>

        <h3 className="text-base font-black uppercase leading-tight">{item.title}</h3>
        <p className="mt-1 font-mono text-lg font-black text-primary">
          {formatPriceCents(item.priceCents)}
        </p>

        <div className="mt-4 space-y-2 border-2 border-border bg-muted p-3 font-mono text-[11px]">
          <div className="flex justify-between">
            <span className="text-muted-foreground">SQL LOCK</span>
            <span className="font-bold">SELECT ... FOR UPDATE</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">ESCROW HOLD</span>
            <span className="font-bold">60.00 SECONDS</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">IDEMPOTENCY</span>
            <span className="font-bold">crypto.randomUUID()</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">AVAILABLE</span>
            <span className={cn("font-black", outOfStock ? "text-destructive" : "text-foreground")}>
              {item.stockCount} UNIT{item.stockCount === 1 ? "" : "S"}
            </span>
          </div>
        </div>
      </div>

      <div className="space-y-2">
        <HoldButton
          holdDurationMs={1500}
          disabled={outOfStock}
          isLoading={isLocking}
          label={outOfStock ? "OUT OF STOCK" : "HOLD 1.5s TO LOCK ESCROW"}
          onComplete={() => onLockEscrow(item)}
        />
        <p className="text-center font-mono text-[10px] font-bold uppercase text-muted-foreground">
          RELEASE EARLY TO ABORT · FULL HOLD FIRES POST /API/ORDERS/ESCROW
        </p>
      </div>
    </div>
  );

  return (
    <CardFlip
      isFlipped={isFlipped}
      onFlipToggle={onFlipToggle}
      front={front}
      back={back}
    />
  );
}
