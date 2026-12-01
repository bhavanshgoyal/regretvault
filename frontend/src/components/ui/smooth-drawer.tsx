import { X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface SmoothDrawerProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  className?: string;
}

/**
 * Kokonut UI-inspired SmoothDrawer adapted for Neo-Brutalist panels.
 */
export function SmoothDrawer({
  open,
  onClose,
  title,
  subtitle,
  children,
  className,
}: SmoothDrawerProps) {
  React.useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label={title}
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/50 backdrop-blur-[2px]"
          />

          <motion.aside
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", stiffness: 320, damping: 32 }}
            className={cn(
              "relative z-10 flex h-full w-full max-w-xl flex-col border-l-2 border-border bg-background text-foreground shadow-xl",
              className
            )}
          >
            <div className="flex items-start justify-between gap-4 border-b-2 border-border bg-card px-5 py-4">
              <div>
                <h2 className="font-mono text-base font-black uppercase tracking-tight">
                  {title}
                </h2>
                {subtitle && (
                  <p className="mt-0.5 font-mono text-[11px] font-bold uppercase text-muted-foreground">
                    {subtitle}
                  </p>
                )}
              </div>
              <Button
                variant="outline"
                size="icon"
                onClick={onClose}
                aria-label="Close telemetry drawer"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>

            <div className="flex-1 overflow-y-auto p-5">{children}</div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
