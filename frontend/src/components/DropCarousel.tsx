import { AlertTriangle, CheckCircle2, RefreshCw } from "lucide-react";
import * as React from "react";
import { ProductFlipCard } from "@/components/ProductFlipCard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CircularCarousel } from "@/components/ui/circular-carousel";
import type { EscrowLockApiResult, Item } from "@/types/escrow";

interface DropCarouselProps {
  items: Item[];
  loading: boolean;
  error: string | null;
  lockingItemId: number | null;
  lastLockResult: EscrowLockApiResult | null;
  lockError: string | null;
  onRetryFetch: () => void;
  onLockEscrow: (item: Item) => void;
}

export function DropCarousel({
  items,
  loading,
  error,
  lockingItemId,
  lastLockResult,
  lockError,
  onRetryFetch,
  onLockEscrow,
}: DropCarouselProps) {
  const [activeIndex, setActiveIndex] = React.useState(0);
  const [flippedItemId, setFlippedItemId] = React.useState<number | null>(null);

  React.useEffect(() => {
    if (lastLockResult?.order.id) {
      setFlippedItemId(null);
    }
  }, [lastLockResult?.order.id]);

  const handleIndexChange = React.useCallback((nextIndex: number) => {
    setActiveIndex(nextIndex);
    setFlippedItemId(null);
  }, []);

  if (loading) {
    return (
      <div className="mx-auto flex h-[475px] max-w-4xl items-center justify-center border-2 border-border bg-card p-8 shadow-lg">
        <p className="font-mono text-sm font-black uppercase tracking-widest">
          LOADING SCARCE INVENTORY FROM POSTGRESQL...
        </p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="mx-auto flex max-w-xl flex-col items-center gap-4 border-2 border-border bg-card p-8 text-center shadow-lg">
        <AlertTriangle className="h-8 w-8 text-destructive" />
        <h2 className="font-mono text-base font-black uppercase">
          CANNOT REACH BACKEND CATALOG
        </h2>
        <p className="font-mono text-xs text-muted-foreground">{error}</p>
        <Button onClick={onRetryFetch} variant="secondary">
          <RefreshCw className="h-4 w-4" />
          RETRY GET /API/ITEMS
        </Button>
      </div>
    );
  }

  return (
    <section aria-label="Limited Drop Carousel" className="space-y-6">
      {lockError && (
        <div
          role="alert"
          className="mx-auto flex max-w-3xl items-center justify-between gap-3 border-2 border-border bg-destructive px-4 py-3 font-mono text-xs font-bold text-destructive-foreground shadow-md"
        >
          <span className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            LOCK REJECTED: {lockError}
          </span>
        </div>
      )}

      {lastLockResult && (
        <div
          role="status"
          className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-3 border-2 border-border bg-secondary px-4 py-3 font-mono text-xs font-bold text-secondary-foreground shadow-md"
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>
              HTTP {lastLockResult.httpStatus} // ORDER #{lastLockResult.order.id} —{" "}
              {lastLockResult.order.status}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline" className="bg-card text-[10px]">
              KEY: {lastLockResult.order.idempotencyKey.slice(0, 13)}...
            </Badge>
            <Badge variant="accent" className="text-[10px]">
              CACHE: {lastLockResult.cacheHeader ?? "MISS"}
            </Badge>
          </div>
        </div>
      )}

      <CircularCarousel
        items={items}
        activeIndex={activeIndex}
        onActiveIndexChange={handleIndexChange}
        getKey={(item) => item.id}
        renderItem={(item, _idx, isActive) => (
          <ProductFlipCard
            item={item}
            isFlipped={isActive && flippedItemId === item.id}
            isLocking={lockingItemId === item.id}
            onFlipToggle={() => {
              if (!isActive) return;
              setFlippedItemId((curr) => (curr === item.id ? null : item.id));
            }}
            onLockEscrow={onLockEscrow}
          />
        )}
      />
    </section>
  );
}
