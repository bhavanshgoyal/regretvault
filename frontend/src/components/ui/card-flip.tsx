import { motion } from "motion/react";
import * as React from "react";
import { cn } from "@/lib/utils";

interface CardFlipProps {
  isFlipped: boolean;
  onFlipToggle: () => void;
  front: React.ReactNode;
  back: React.ReactNode;
  className?: string;
}

/**
 * Kokonut UI CardFlip styled with Neo-Brutalist sharp corners, 2px borders, and 3px offset shadows.
 */
export function CardFlip({
  isFlipped,
  onFlipToggle,
  front,
  back,
  className,
}: CardFlipProps) {
  return (
    <div className={cn("perspective-1200 relative h-[430px] w-full max-w-[330px]", className)}>
      <motion.div
        animate={{ rotateY: isFlipped ? 180 : 0 }}
        transition={{ duration: 0.55, type: "spring", stiffness: 220, damping: 24 }}
        className="transform-style-3d relative h-full w-full"
      >
        <div
          onClick={onFlipToggle}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              onFlipToggle();
            }
          }}
          aria-label="Flip card to inspect lock controls"
          className={cn(
            "backface-hidden absolute inset-0 flex flex-col justify-between rounded-none border-2 border-border bg-card text-card-foreground shadow-md cursor-pointer",
            isFlipped && "pointer-events-none"
          )}
        >
          {front}
        </div>

        <div
          className={cn(
            "backface-hidden rotate-y-180 absolute inset-0 flex flex-col justify-between rounded-none border-2 border-border bg-card text-card-foreground shadow-md",
            !isFlipped && "pointer-events-none"
          )}
        >
          {back}
        </div>
      </motion.div>
    </div>
  );
}
