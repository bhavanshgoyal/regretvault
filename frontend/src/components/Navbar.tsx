import { Activity, Moon, Sun } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface NavbarProps {
  apiUp: boolean | null;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  telemetryOpen: boolean;
  onToggleTelemetry: () => void;
}

const TICKER_TEXT =
  "PESSIMISTIC_WRITE // SELECT ... FOR UPDATE // REDIS IDEMPOTENCY // 60S REGRET WINDOW // FOR UPDATE SKIP LOCKED // ZERO DOUBLE CHARGES // ";

export function Navbar({
  apiUp,
  darkMode,
  onToggleDarkMode,
  telemetryOpen,
  onToggleTelemetry,
}: NavbarProps) {
  const statusLabel = apiUp === null ? "API: CHECKING" : apiUp ? "API: UP" : "API: DOWN";

  return (
    <header className="sticky top-0 z-40 border-b-2 border-border bg-background">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center border-2 border-border bg-primary font-mono text-lg font-black text-primary-foreground shadow-sm">
            RV
          </div>
          <div>
            <h1 className="font-mono text-base font-black tracking-tight sm:text-xl">
              REGRETVAULT <span className="text-primary">//</span> ESCROW ENGINE
            </h1>
            <p className="font-mono text-[11px] font-bold uppercase tracking-widest text-muted-foreground">
              FLASH-SALE DROP VAULT · 60S BUYER&apos;S REMORSE PROTECTION
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Badge
            variant="outline"
            className="gap-2 bg-card px-3 py-1.5 shadow-xs"
            aria-label={`Backend API status: ${statusLabel}`}
          >
            <span
              className={cn(
                "inline-block h-2.5 w-2.5 border border-border",
                apiUp === null
                  ? "bg-secondary"
                  : apiUp
                    ? "bg-[#00cc66]"
                    : "bg-destructive"
              )}
            />
            <span>[●] {statusLabel}</span>
          </Badge>

          <Button
            variant={telemetryOpen ? "secondary" : "outline"}
            size="sm"
            onClick={onToggleTelemetry}
            aria-pressed={telemetryOpen}
          >
            <Activity className="h-3.5 w-3.5" />
            TELEMETRY
          </Button>

          <Button
            variant="outline"
            size="icon"
            onClick={onToggleDarkMode}
            aria-label={darkMode ? "Switch to light mode" : "Switch to dark mode"}
            title={darkMode ? "Switch to light mode" : "Switch to dark mode"}
          >
            {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </Button>
        </div>
      </div>

      <div className="overflow-hidden border-t-2 border-border bg-secondary py-1.5 text-secondary-foreground">
        <div className="animate-brutalist-marquee flex w-max whitespace-nowrap font-mono text-[11px] font-black uppercase tracking-widest">
          <span>{TICKER_TEXT.repeat(3)}</span>
          <span aria-hidden="true">{TICKER_TEXT.repeat(3)}</span>
        </div>
      </div>
    </header>
  );
}
