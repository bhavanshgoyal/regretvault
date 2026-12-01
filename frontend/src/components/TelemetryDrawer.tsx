import { BarChart, LineChart } from "echarts/charts";
import { GridComponent, TooltipComponent } from "echarts/components";
import * as echarts from "echarts/core";
import { CanvasRenderer } from "echarts/renderers";
import { Activity, AlertTriangle, Lock, RotateCcw, ShieldCheck } from "lucide-react";
import * as React from "react";
import { Badge } from "@/components/ui/badge";
import { SmoothDrawer } from "@/components/ui/smooth-drawer";
import { StatCard } from "@/components/ui/stat-card";
import { fetchTelemetry } from "@/lib/api";
import type { TelemetryMetrics } from "@/types/escrow";

echarts.use([BarChart, LineChart, GridComponent, TooltipComponent, CanvasRenderer]);

interface TelemetryDrawerProps {
  open: boolean;
  onClose: () => void;
  darkMode: boolean;
}

const SF_MONO_FONT =
  "'SF Mono', 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace";

function readCssVar(name: string, fallback: string): string {
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return value || fallback;
}

export function TelemetryDrawer({ open, onClose, darkMode }: TelemetryDrawerProps) {
  const [telemetry, setTelemetry] = React.useState<TelemetryMetrics | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = React.useState<string>("--:--:--");

  const distributionRef = React.useRef<HTMLDivElement>(null);
  const latencyRef = React.useRef<HTMLDivElement>(null);
  const distributionChart = React.useRef<echarts.ECharts | null>(null);
  const latencyChart = React.useRef<echarts.ECharts | null>(null);

  // Poll GET /api/telemetry every 2 seconds while drawer is open
  React.useEffect(() => {
    if (!open) return;

    let active = true;

    const poll = async () => {
      try {
        const data = await fetchTelemetry();
        if (!active) return;
        setTelemetry(data);
        setError(null);
        setLastUpdated(new Date().toLocaleTimeString("en-GB", { hour12: false }));
      } catch (err) {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Failed to poll /api/telemetry");
      }
    };

    void poll();
    const interval = window.setInterval(() => {
      void poll();
    }, 2000);

    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [open]);

  // Initialize ECharts instances when drawer mounts open
  React.useEffect(() => {
    if (!open || !distributionRef.current || !latencyRef.current) return;

    const dist = echarts.init(distributionRef.current);
    const lat = echarts.init(latencyRef.current);
    distributionChart.current = dist;
    latencyChart.current = lat;

    const resizeObserver = new ResizeObserver(() => {
      dist.resize();
      lat.resize();
    });
    resizeObserver.observe(distributionRef.current);
    resizeObserver.observe(latencyRef.current);

    return () => {
      resizeObserver.disconnect();
      dist.dispose();
      lat.dispose();
      distributionChart.current = null;
      latencyChart.current = null;
    };
  }, [open]);

  // Update both Apache ECharts instances whenever telemetry or darkMode updates
  React.useEffect(() => {
    if (!open || !distributionChart.current || !latencyChart.current) return;

    const fg = readCssVar("--foreground", "#000000");
    const border = readCssVar("--border", "#000000");
    const card = readCssVar("--card", "#ffffff");
    const chart1 = readCssVar("--chart-1", "#ff3333");
    const chart2 = readCssVar("--chart-2", "#00cc66");
    const chart3 = readCssVar("--chart-3", "#ffea00");
    const chart4 = readCssVar("--chart-4", "#0066ff");
    const chart5 = readCssVar("--chart-5", "#000000");

    const locked = telemetry?.locked ?? 0;
    const finalized = telemetry?.finalized ?? 0;
    const rolledBack = telemetry?.rolledBack ?? 0;
    const latencySamples =
      telemetry && telemetry.recentLockLatenciesMs.length > 0
        ? telemetry.recentLockLatenciesMs
        : [0];

    distributionChart.current.setOption({
      animationDuration: 280,
      grid: { left: 42, right: 16, top: 20, bottom: 32 },
      tooltip: {
        trigger: "axis",
        backgroundColor: card,
        borderColor: border,
        borderWidth: 2,
        borderRadius: 0,
        textStyle: { color: fg, fontFamily: SF_MONO_FONT, fontSize: 11 },
      },
      xAxis: {
        type: "category",
        data: ["LOCKED", "FINALIZED", "ROLLED_BACK"],
        axisLine: { lineStyle: { color: border, width: 2 } },
        axisTick: { show: false },
        axisLabel: { color: fg, fontFamily: SF_MONO_FONT, fontSize: 10, fontWeight: "bold" },
      },
      yAxis: {
        type: "value",
        minInterval: 1,
        axisLine: { show: true, lineStyle: { color: border, width: 2 } },
        splitLine: { lineStyle: { color: chart5, opacity: 0.14, type: "dashed" } },
        axisLabel: { color: fg, fontFamily: SF_MONO_FONT, fontSize: 10 },
      },
      series: [
        {
          name: "Orders",
          type: "bar",
          barWidth: "46%",
          data: [
            { value: locked, itemStyle: { color: chart3, borderColor: border, borderWidth: 2, borderRadius: 0 } },
            { value: finalized, itemStyle: { color: chart2, borderColor: border, borderWidth: 2, borderRadius: 0 } },
            { value: rolledBack, itemStyle: { color: chart1, borderColor: border, borderWidth: 2, borderRadius: 0 } },
          ],
        },
      ],
    });

    latencyChart.current.setOption({
      animationDuration: 280,
      grid: { left: 46, right: 16, top: 20, bottom: 28 },
      tooltip: {
        trigger: "axis",
        backgroundColor: card,
        borderColor: border,
        borderWidth: 2,
        borderRadius: 0,
        textStyle: { color: fg, fontFamily: SF_MONO_FONT, fontSize: 11 },
        valueFormatter: (val: unknown) => `${val} ms`,
      },
      xAxis: {
        type: "category",
        data: latencySamples.map((_, idx) => `#${idx + 1}`),
        axisLine: { lineStyle: { color: border, width: 2 } },
        axisTick: { show: false },
        axisLabel: { color: fg, fontFamily: SF_MONO_FONT, fontSize: 10 },
      },
      yAxis: {
        type: "value",
        axisLine: { show: true, lineStyle: { color: border, width: 2 } },
        splitLine: { lineStyle: { color: chart5, opacity: 0.14, type: "dashed" } },
        axisLabel: {
          color: fg,
          fontFamily: SF_MONO_FONT,
          fontSize: 10,
          formatter: "{value}ms",
        },
      },
      series: [
        {
          name: "Lock Latency",
          type: "line",
          smooth: false,
          symbol: "rect",
          symbolSize: 6,
          lineStyle: { color: chart4, width: 2.5 },
          itemStyle: { color: chart4, borderColor: border, borderWidth: 1 },
          areaStyle: { color: chart4, opacity: 0.16 },
          data: latencySamples,
        },
      ],
    });
  }, [open, telemetry, darkMode]);

  const totalOrders =
    (telemetry?.locked ?? 0) + (telemetry?.finalized ?? 0) + (telemetry?.rolledBack ?? 0);
  const rollbackRate =
    totalOrders === 0
      ? "0.0%"
      : `${(((telemetry?.rolledBack ?? 0) / totalOrders) * 100).toFixed(1)}%`;

  return (
    <SmoothDrawer
      open={open}
      onClose={onClose}
      title="LIVE CONCURRENCY TELEMETRY"
      subtitle="POLLING GET /API/TELEMETRY EVERY 2000ms"
    >
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-2 border-border bg-muted px-3 py-2 font-mono text-[11px]">
          <span className="flex items-center gap-2 font-black uppercase">
            <Activity className="h-3.5 w-3.5 text-primary" />
            LAST SYNC: {lastUpdated}
          </span>
          <Badge variant="outline" className="bg-card text-[10px]">
            AVG LOCK: {telemetry ? `${telemetry.avgLockLatencyMs.toFixed(2)} ms` : "--"}
          </Badge>
        </div>

        {error && (
          <div
            role="alert"
            className="flex items-center gap-2 border-2 border-border bg-destructive px-3 py-2 font-mono text-xs font-bold text-destructive-foreground"
          >
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Watermelon UI Stat Cards */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <StatCard
            label="ACTIVE LOCKS"
            value={telemetry?.locked ?? 0}
            sublabel="ESCROW_LOCKED IN DB"
            accentClass="bg-secondary text-secondary-foreground"
            icon={<Lock className="h-3.5 w-3.5" />}
          />
          <StatCard
            label="ROLLBACK RATE %"
            value={rollbackRate}
            sublabel={`${telemetry?.rolledBack ?? 0} OF ${totalOrders} ORDERS`}
            accentClass="bg-primary text-primary-foreground"
            icon={<RotateCcw className="h-3.5 w-3.5" />}
          />
          <StatCard
            label="IDEMPOTENCY SAVED"
            value={telemetry?.idempotencyHits ?? 0}
            sublabel="REDIS CACHE HITS"
            accentClass="bg-accent text-accent-foreground"
            icon={<ShieldCheck className="h-3.5 w-3.5" />}
          />
        </div>

        {/* Chart 1: Outcome Distribution Bar Chart */}
        <div className="border-2 border-border bg-card p-4 shadow-md">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="font-mono text-xs font-black uppercase">
              OUTCOME DISTRIBUTION (POSTGRESQL)
            </h3>
            <span className="font-mono text-[10px] font-bold uppercase text-muted-foreground">
              0PX RADIUS // LIVE
            </span>
          </div>
          <div ref={distributionRef} className="h-52 w-full" />
        </div>

        {/* Chart 2: PostgreSQL Lock Latency Sparkline */}
        <div className="border-2 border-border bg-card p-4 shadow-md">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="font-mono text-xs font-black uppercase">
              POSTGRESQL LOCK LATENCY (MS)
            </h3>
            <span className="font-mono text-[10px] font-bold uppercase text-muted-foreground">
              SELECT ... FOR UPDATE
            </span>
          </div>
          <div ref={latencyRef} className="h-44 w-full" />
        </div>
      </div>
    </SmoothDrawer>
  );
}
