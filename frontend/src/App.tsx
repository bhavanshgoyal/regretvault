import gsap from "gsap";
import Lenis from "lenis";
import * as React from "react";
import { DropCarousel } from "@/components/DropCarousel";
import { Navbar } from "@/components/Navbar";
import { RegretOverlay } from "@/components/RegretOverlay";
import { Badge } from "@/components/ui/badge";
import { fetchHealth, fetchItems, lockEscrowOrder } from "@/lib/api";
import type { EscrowLockApiResult, EscrowOrder, Item } from "@/types/escrow";

interface ActiveEscrowSession {
  order: EscrowOrder;
  item: Item;
}

export function App() {
  const [items, setItems] = React.useState<Item[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [apiUp, setApiUp] = React.useState<boolean | null>(null);
  const [lockingItemId, setLockingItemId] = React.useState<number | null>(null);
  const [lastLockResult, setLastLockResult] = React.useState<EscrowLockApiResult | null>(null);
  const [activeSession, setActiveSession] = React.useState<ActiveEscrowSession | null>(null);
  const [lockError, setLockError] = React.useState<string | null>(null);
  const [telemetryOpen, setTelemetryOpen] = React.useState(false);

  const [darkMode, setDarkMode] = React.useState<boolean>(() => {
    return localStorage.getItem("regretvault-theme") === "dark";
  });

  // Sync Tailwind .dark class on <html>
  React.useEffect(() => {
    document.documentElement.classList.toggle("dark", darkMode);
    localStorage.setItem("regretvault-theme", darkMode ? "dark" : "light");
  }, [darkMode]);

  // Initialize Lenis synced to GSAP's single animation ticker
  React.useEffect(() => {
    const lenis = new Lenis({
      autoRaf: false,
      smoothWheel: true,
    });

    const update = (timeSeconds: number) => {
      lenis.raf(timeSeconds * 1000);
    };

    gsap.ticker.add(update);
    gsap.ticker.lagSmoothing(0);

    return () => {
      gsap.ticker.remove(update);
      lenis.destroy();
    };
  }, []);

  const loadItems = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchItems();
      setItems(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load drops");
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void loadItems();
  }, [loadItems]);

  React.useEffect(() => {
    let active = true;
    const checkHealth = async () => {
      const healthy = await fetchHealth();
      if (active) setApiUp(healthy);
    };

    void checkHealth();
    const timer = window.setInterval(() => {
      void checkHealth();
    }, 10_000);

    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  const handleLockEscrow = React.useCallback(async (item: Item) => {
    const idempotencyKey = crypto.randomUUID();
    setLockingItemId(item.id);
    setLockError(null);

    try {
      const result = await lockEscrowOrder(item.id, idempotencyKey);
      setLastLockResult(result);
      setItems((prev) =>
        prev.map((entry) =>
          entry.id === item.id
            ? { ...entry, stockCount: Math.max(0, entry.stockCount - 1) }
            : entry
        )
      );
      setActiveSession({ order: result.order, item });
    } catch (err) {
      setLockError(err instanceof Error ? err.message : "Escrow lock failed");
      void loadItems();
    } finally {
      setLockingItemId(null);
    }
  }, [loadItems]);

  const handleRolledBack = React.useCallback((itemId: number, updatedOrder: EscrowOrder) => {
    setItems((prev) =>
      prev.map((entry) =>
        entry.id === itemId ? { ...entry, stockCount: entry.stockCount + 1 } : entry
      )
    );
    setLastLockResult((prev) => (prev ? { ...prev, order: updatedOrder } : prev));
    void fetchItems()
      .then((fresh) => setItems(fresh))
      .catch(() => {});
  }, []);

  const handleFinalized = React.useCallback((updatedOrder: EscrowOrder) => {
    setLastLockResult((prev) => (prev ? { ...prev, order: updatedOrder } : prev));
    void fetchItems()
      .then((fresh) => setItems(fresh))
      .catch(() => {});
  }, []);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar
        apiUp={apiUp}
        darkMode={darkMode}
        onToggleDarkMode={() => setDarkMode((prev) => !prev)}
        telemetryOpen={telemetryOpen}
        onToggleTelemetry={() => setTelemetryOpen((prev) => !prev)}
      />

      {telemetryOpen && (
        <div className="border-b-2 border-border bg-muted px-4 py-3 font-mono text-xs">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
            <span className="font-black uppercase">
              TELEMETRY DRAWER // MODULE 6 HOOK ARMED
            </span>
            <span className="text-muted-foreground">
              LIVE ECHARTS METRICS + SMOOTH DRAWER WILL STREAM FROM GET /API/TELEMETRY IN MODULE 6.
            </span>
          </div>
        </div>
      )}

      <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
        <section className="mb-10 flex flex-col justify-between gap-6 border-2 border-border bg-card p-6 shadow-lg md:flex-row md:items-end">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="primary">DROP SHELF LIVE</Badge>
              <Badge variant="outline">POSTGRESQL 16 + REDIS 7</Badge>
              <Badge variant="default">60S REGRET ESCROW</Badge>
            </div>
            <h2 className="text-3xl font-black uppercase tracking-tight sm:text-5xl">
              IMPULSE LOCK. <span className="bg-secondary px-2 text-secondary-foreground">60s TO REGRET.</span>
            </h2>
            <p className="max-w-2xl font-mono text-xs leading-relaxed text-muted-foreground sm:text-sm">
              Spin the 3D drop shelf, flip any limited-stock unit, and hold for 1.5 seconds to acquire
              a pessimistic row lock (`SELECT ... FOR UPDATE`) backed by a browser-minted
              `crypto.randomUUID()` idempotency key.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 font-mono text-xs">
            <div className="border-2 border-border bg-muted p-3 shadow-xs">
              <div className="text-[10px] font-bold text-muted-foreground">LIVE DROPS</div>
              <div className="mt-1 text-xl font-black">{items.length}</div>
            </div>
            <div className="border-2 border-border bg-muted p-3 shadow-xs">
              <div className="text-[10px] font-bold text-muted-foreground">LOCK MODE</div>
              <div className="mt-1 text-sm font-black">PESSIMISTIC</div>
            </div>
          </div>
        </section>

        <DropCarousel
          items={items}
          loading={loading}
          error={error}
          lockingItemId={lockingItemId}
          lastLockResult={lastLockResult}
          lockError={lockError}
          onRetryFetch={() => void loadItems()}
          onLockEscrow={(item) => void handleLockEscrow(item)}
        />

        <section className="mt-14 grid gap-4 md:grid-cols-3">
          <div className="border-2 border-border bg-card p-5 shadow-md">
            <p className="font-mono text-[11px] font-black uppercase text-primary">
              01 // SINGLE-FLIGHT TICKER
            </p>
            <h3 className="mt-2 text-lg font-black uppercase">LENIS + GSAP RAF</h3>
            <p className="mt-2 font-mono text-xs leading-relaxed text-muted-foreground">
              Lenis smooth scrolling disables its own RAF loop (`autoRaf: false`) and runs inside
              `gsap.ticker`, eliminating frame drift across animations and scrolling.
            </p>
          </div>
          <div className="border-2 border-border bg-card p-5 shadow-md">
            <p className="font-mono text-[11px] font-black uppercase text-accent">
              02 // ROW-LEVEL MUTEX
            </p>
            <h3 className="mt-2 text-lg font-black uppercase">PESSIMISTIC_WRITE</h3>
            <p className="mt-2 font-mono text-xs leading-relaxed text-muted-foreground">
              Holding 1.5s fires `POST /api/orders/escrow`. PostgreSQL serializes competing buyers
              on that exact row so scarce stock never goes negative.
            </p>
          </div>
          <div className="border-2 border-border bg-card p-5 shadow-md">
            <p className="font-mono text-[11px] font-black uppercase text-foreground">
              03 // CLIENT IDEMPOTENCY
            </p>
            <h3 className="mt-2 text-lg font-black uppercase">CRYPTO.RANDOMUUID()</h3>
            <p className="mt-2 font-mono text-xs leading-relaxed text-muted-foreground">
              Every checkout intent generates a fresh CSPRNG v4 UUID in the browser and binds it to
              the `Idempotency-Key` header for safe mobile-network retries.
            </p>
          </div>
        </section>
      </main>

      {activeSession && (
        <RegretOverlay
          order={activeSession.order}
          item={activeSession.item}
          onRolledBack={handleRolledBack}
          onFinalized={handleFinalized}
          onClose={() => setActiveSession(null)}
        />
      )}
    </div>
  );
}

export default App;
