import { ChevronLeft, ChevronRight } from "lucide-react";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface CircularCarouselProps<T> {
  items: T[];
  activeIndex: number;
  onActiveIndexChange: (index: number) => void;
  renderItem: (item: T, index: number, isActive: boolean) => React.ReactNode;
  getKey: (item: T) => string | number;
  className?: string;
}

/**
 * ReactBits-inspired CircularCarousel arranging drop cards along a 3D orbital arc.
 */
export function CircularCarousel<T>({
  items,
  activeIndex,
  onActiveIndexChange,
  renderItem,
  getKey,
  className,
}: CircularCarouselProps<T>) {
  const dragStartX = React.useRef<number | null>(null);
  const count = items.length;

  const step = React.useCallback(
    (delta: number) => {
      if (count === 0) return;
      onActiveIndexChange((activeIndex + delta + count) % count);
    },
    [activeIndex, count, onActiveIndexChange]
  );

  if (count === 0) {
    return null;
  }

  return (
    <div className={cn("relative w-full select-none", className)}>
      <div
        onPointerDown={(e) => {
          if ((e.target as HTMLElement).closest("button")) return;
          dragStartX.current = e.clientX;
        }}
        onPointerUp={(e) => {
          if (dragStartX.current === null) return;
          const dx = e.clientX - dragStartX.current;
          dragStartX.current = null;
          if (Math.abs(dx) > 48) {
            step(dx < 0 ? 1 : -1);
          }
        }}
        className="perspective-1200 relative mx-auto flex h-[475px] w-full max-w-5xl items-center justify-center overflow-hidden"
      >
        {items.map((item, idx) => {
          let offset = idx - activeIndex;
          if (offset > count / 2) offset -= count;
          if (offset < -count / 2) offset += count;

          const absOffset = Math.abs(offset);
          const isVisible = absOffset <= 2;
          const isActive = offset === 0;

          const translateX = offset * 285;
          const translateZ = -absOffset * 150;
          const rotateY = offset * -24;
          const scale = Math.max(0.72, 1 - absOffset * 0.13);
          const opacity = isVisible ? Math.max(0.35, 1 - absOffset * 0.28) : 0;

          return (
            <div
              key={getKey(item)}
              onClick={() => {
                if (!isActive) {
                  onActiveIndexChange(idx);
                }
              }}
              style={{
                transform: `translate3d(${translateX}px, 0px, ${translateZ}px) rotateY(${rotateY}deg) scale(${scale})`,
                opacity,
                zIndex: 30 - absOffset * 5,
                pointerEvents: isVisible ? "auto" : "none",
              }}
              className={cn(
                "absolute flex w-[330px] justify-center transition-all duration-500 ease-out",
                !isActive && "cursor-pointer"
              )}
            >
              {renderItem(item, idx, isActive)}
            </div>
          );
        })}
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-center gap-4">
        <Button
          variant="outline"
          size="default"
          onClick={() => step(-1)}
          aria-label="Previous drop"
        >
          <ChevronLeft className="h-4 w-4" />
          PREV DROP
        </Button>

        <div className="flex items-center gap-1.5 border-2 border-border bg-card px-3 py-2 shadow-sm">
          {items.map((item, idx) => {
            const active = idx === activeIndex;
            return (
              <button
                key={getKey(item)}
                type="button"
                aria-label={`Select drop ${idx + 1}`}
                onClick={() => onActiveIndexChange(idx)}
                className={cn(
                  "h-3 w-3 border-2 border-border transition-colors cursor-pointer",
                  active ? "bg-primary scale-110" : "bg-muted hover:bg-secondary"
                )}
              />
            );
          })}
          <span className="ml-2 font-mono text-xs font-bold">
            {String(activeIndex + 1).padStart(2, "0")} / {String(count).padStart(2, "0")}
          </span>
        </div>

        <Button
          variant="outline"
          size="default"
          onClick={() => step(1)}
          aria-label="Next drop"
        >
          NEXT DROP
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}
