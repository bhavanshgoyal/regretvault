import * as React from "react";
import { cn } from "@/lib/utils";

interface StatCardProps {
  label: string;
  value: string | number;
  sublabel: string;
  accentClass?: string;
  icon?: React.ReactNode;
}

/**
 * Watermelon UI-inspired metric card styled with Neo-Brutalist borders and hard shadows.
 */
export function StatCard({
  label,
  value,
  sublabel,
  accentClass = "bg-secondary text-secondary-foreground",
  icon,
}: StatCardProps) {
  return (
    <div className="flex flex-col justify-between border-2 border-border bg-card p-3.5 shadow-md">
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-[10px] font-black uppercase tracking-wider text-muted-foreground">
          {label}
        </span>
        {icon && (
          <span
            className={cn(
              "flex h-6 w-6 items-center justify-center border border-border",
              accentClass
            )}
          >
            {icon}
          </span>
        )}
      </div>

      <div className="my-2 font-mono text-2xl font-black tracking-tight tabular-nums">
        {value}
      </div>

      <div className="border-t border-border/40 pt-1.5 font-mono text-[10px] font-bold uppercase text-muted-foreground">
        {sublabel}
      </div>
    </div>
  );
}
