"use client";

import { useState } from "react";
import type { AnalyticsGranularity, AnalyticsTrendPoint } from "@/lib/analytics/admin-analytics";

export interface DonutSlice {
  key: string;
  label: string;
  count: number;
  color: string;
}

export interface ComparisonSeriesBar {
  id: string;
  label: string;
  sublabel?: string;
  total: number;
  segments: Array<{
    key: string;
    label: string;
    value: number;
    color: string;
  }>;
  badgeText?: string;
}

const UTC_MONTH_DAY = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

const UTC_MONTH_YEAR = new Intl.DateTimeFormat("en-US", {
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

function formatBucketLabel(
  isoDate: string,
  granularity: AnalyticsGranularity
): string {
  const dt = new Date(`${isoDate}T00:00:00.000Z`);
  if (Number.isNaN(dt.getTime())) return isoDate;
  if (granularity === "month") {
    return UTC_MONTH_YEAR.format(dt);
  }
  if (granularity === "week") {
    return `Wk ${UTC_MONTH_DAY.format(dt)}`;
  }
  return UTC_MONTH_DAY.format(dt);
}

interface ComplaintTrendLineChartProps {
  points: AnalyticsTrendPoint[];
  granularity: AnalyticsGranularity;
  emptyMessage: string;
}

export function ComplaintTrendLineChart({
  points,
  granularity,
  emptyMessage,
}: ComplaintTrendLineChartProps) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  const totalInSeries = points.reduce((sum, pt) => sum + pt.createdCount, 0);

  if (points.length === 0 || totalInSeries === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-light-grey bg-ivory/70 px-6 py-12 text-center">
        <p className="text-sm font-semibold text-charcoal">
          No trend data in this date range
        </p>
        <p className="mt-1 text-xs text-charcoal-muted">{emptyMessage}</p>
      </div>
    );
  }

  const width = 760;
  const height = 280;
  const padLeft = 52;
  const padRight = 24;
  const padTop = 24;
  const padBottom = 50;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const rawMax = Math.max(...points.map((p) => p.createdCount), 1);
  const yStep = Math.max(1, Math.ceil(rawMax / 4));
  const yMax = yStep * 4;
  const yTicks = [0, yStep, yStep * 2, yStep * 3, yMax];

  const coords = points.map((pt, idx) => {
    const x =
      points.length === 1
        ? padLeft + plotW / 2
        : padLeft + (idx / (points.length - 1)) * plotW;
    const y = padTop + plotH - (pt.createdCount / yMax) * plotH;
    return { x, y, pt, idx };
  });

  const polylinePoints = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(" ");
  const areaPath =
    coords.length > 0
      ? `M ${coords[0].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} ` +
        coords.map((c) => `L ${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(" ") +
        ` L ${coords[coords.length - 1].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`
      : "";

  const maxXTicks = 7;
  const tickStep = Math.max(1, Math.ceil(points.length / maxXTicks));
  const xTickIndices = coords
    .filter((_, idx) => idx === 0 || idx === coords.length - 1 || idx % tickStep === 0)
    .map((c) => c.idx);

  const selectedCoord =
    activeIndex !== null && coords[activeIndex] ? coords[activeIndex] : null;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-charcoal-muted">
        <span>
          Total created in view:{" "}
          <strong className="font-mono text-charcoal">{totalInSeries}</strong>{" "}
          across {points.length}{" "}
          {granularity === "day"
            ? "day(s)"
            : granularity === "week"
              ? "week(s)"
              : "month(s)"}
        </span>
        <span className="rounded-full border border-light-grey bg-ivory px-3 py-1 font-mono text-[11px] text-charcoal">
          {selectedCoord
            ? `${formatBucketLabel(selectedCoord.pt.bucketStart, granularity)} (UTC): ${selectedCoord.pt.createdCount} created`
            : "Hover or focus a data point for exact counts"}
        </span>
      </div>

      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label={`Complaints created over time (${granularity} view, total ${totalInSeries})`}
          className="h-auto min-w-[540px] w-full select-none"
        >
          <title>Complaints created over time ({granularity} UTC)</title>

          {/* Horizontal Y gridlines & labels */}
          {yTicks.map((tick) => {
            const y = padTop + plotH - (tick / yMax) * plotH;
            return (
              <g key={tick}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={padLeft + plotW}
                  y2={y}
                  stroke="#EEF0ED"
                  strokeWidth="1"
                />
                <text
                  x={padLeft - 10}
                  y={y + 4}
                  textAnchor="end"
                  fontSize="11"
                  fill="#525B54"
                  fontFamily="ui-monospace, SFMono-Regular, monospace"
                >
                  {tick}
                </text>
              </g>
            );
          })}

          {/* Y axis label */}
          <text
            x={16}
            y={padTop + plotH / 2}
            textAnchor="middle"
            fontSize="11"
            fill="#525B54"
            transform={`rotate(-90 16 ${padTop + plotH / 2})`}
          >
            Complaints Created
          </text>

          {/* X axis baseline */}
          <line
            x1={padLeft}
            y1={padTop + plotH}
            x2={padLeft + plotW}
            y2={padTop + plotH}
            stroke="#D6DBD5"
            strokeWidth="1"
          />

          {/* Area tint & main trend line */}
          {areaPath && <path d={areaPath} fill="#E4F0E5" opacity="0.55" />}
          {coords.length > 1 && (
            <polyline
              fill="none"
              stroke="#4B6648"
              strokeWidth="2.5"
              strokeLinejoin="round"
              strokeLinecap="round"
              points={polylinePoints}
            />
          )}

          {/* X axis labels */}
          {xTickIndices.map((idx) => {
            const c = coords[idx];
            if (!c) return null;
            return (
              <text
                key={`x-${idx}`}
                x={c.x}
                y={padTop + plotH + 20}
                textAnchor="middle"
                fontSize="11"
                fill="#525B54"
                fontFamily="ui-monospace, SFMono-Regular, monospace"
              >
                {formatBucketLabel(c.pt.bucketStart, granularity)}
              </text>
            );
          })}

          {/* X axis title */}
          <text
            x={padLeft + plotW / 2}
            y={height - 6}
            textAnchor="middle"
            fontSize="11"
            fill="#525B54"
          >
            Time Period (UTC · {granularity === "day" ? "Daily" : granularity === "week" ? "Weekly" : "Monthly"})
          </text>

          {/* Interactive guide line */}
          {selectedCoord && (
            <line
              x1={selectedCoord.x}
              y1={padTop}
              x2={selectedCoord.x}
              y2={padTop + plotH}
              stroke="#A8BFA3"
              strokeDasharray="4 4"
              strokeWidth="1"
            />
          )}

          {/* Interactive data points */}
          {coords.map((c) => {
            const isSelected = activeIndex === c.idx;
            return (
              <g key={c.pt.bucketStart}>
                <circle
                  cx={c.x}
                  cy={c.y}
                  r={isSelected ? 5.5 : points.length <= 35 ? 3.5 : 2.5}
                  fill={isSelected ? "#232824" : "#4B6648"}
                  stroke="#FFFFFF"
                  strokeWidth="1.5"
                />
                <circle
                  cx={c.x}
                  cy={c.y}
                  r={12}
                  fill="transparent"
                  tabIndex={0}
                  role="button"
                  aria-label={`${formatBucketLabel(c.pt.bucketStart, granularity)}: ${c.pt.createdCount} complaints`}
                  onMouseEnter={() => setActiveIndex(c.idx)}
                  onMouseLeave={() => setActiveIndex(null)}
                  onFocus={() => setActiveIndex(c.idx)}
                  onBlur={() => setActiveIndex(null)}
                  className="cursor-pointer focus:outline-none"
                />
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

interface DistributionDonutChartProps {
  title: string;
  subtitle: string;
  denominatorNote: string;
  slices: DonutSlice[];
  emptyMessage: string;
}

export function DistributionDonutChart({
  title,
  subtitle,
  denominatorNote,
  slices,
  emptyMessage,
}: DistributionDonutChartProps) {
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const total = slices.reduce((sum, s) => sum + s.count, 0);

  const nonZeroSlices = slices.filter((s) => s.count > 0);
  const activeSlice =
    nonZeroSlices.find((s) => s.key === activeKey) ?? null;

  const size = 188;
  const center = size / 2;
  const radius = 68;
  const strokeWidth = 26;
  const circumference = 2 * Math.PI * radius;

  const segments = nonZeroSlices.reduce<
    Array<
      DonutSlice & {
        pct: number;
        dashLength: number;
        dashOffset: number;
        nextOffsetPct: number;
      }
    >
  >((acc, slice) => {
    const startPct = acc.length > 0 ? acc[acc.length - 1].nextOffsetPct : 0;
    const pct = total > 0 ? slice.count / total : 0;
    const dashLength = pct * circumference;
    const dashOffset = -startPct * circumference;
    return [
      ...acc,
      {
        ...slice,
        pct,
        dashLength,
        dashOffset,
        nextOffsetPct: startPct + pct,
      },
    ];
  }, []);

  return (
    <section className="rounded-3xl border border-light-grey bg-white p-6 shadow-[0_10px_28px_-18px_rgba(35,40,36,0.08)]">
      <div className="border-b border-light-grey pb-4">
        <h2 className="text-base font-semibold text-charcoal">{title}</h2>
        <p className="mt-1 text-xs text-charcoal-muted">{subtitle}</p>
      </div>

      {total === 0 ? (
        <div className="mt-5 rounded-2xl border border-dashed border-light-grey bg-ivory/70 px-4 py-10 text-center text-sm text-charcoal-muted">
          {emptyMessage}
        </div>
      ) : (
        <div className="mt-5 grid grid-cols-1 items-center gap-6 sm:grid-cols-[200px_1fr]">
          <div className="flex flex-col items-center">
            <svg
              width={size}
              height={size}
              viewBox={`0 0 ${size} ${size}`}
              role="img"
              aria-label={`${title}: ${total} total records`}
              className="shrink-0"
            >
              <title>{title}</title>
              <circle
                cx={center}
                cy={center}
                r={radius}
                fill="none"
                stroke="#EEF0ED"
                strokeWidth={strokeWidth}
              />
              <g transform={`rotate(-90 ${center} ${center})`}>
                {segments.map((seg) => {
                  const isActive = activeKey === seg.key;
                  return (
                    <circle
                      key={seg.key}
                      cx={center}
                      cy={center}
                      r={radius}
                      fill="none"
                      stroke={seg.color}
                      strokeWidth={isActive ? strokeWidth + 4 : strokeWidth}
                      strokeDasharray={`${seg.dashLength} ${circumference - seg.dashLength}`}
                      strokeDashoffset={seg.dashOffset}
                      tabIndex={0}
                      role="button"
                      aria-label={`${seg.label}: ${seg.count} (${Math.round(seg.pct * 100)}%)`}
                      onMouseEnter={() => setActiveKey(seg.key)}
                      onMouseLeave={() => setActiveKey(null)}
                      onFocus={() => setActiveKey(seg.key)}
                      onBlur={() => setActiveKey(null)}
                      className="cursor-pointer focus:outline-none"
                    />
                  );
                })}
              </g>
              <text
                x={center}
                y={center - 4}
                textAnchor="middle"
                fontSize="24"
                fontWeight="600"
                fill="#232824"
              >
                {activeSlice ? activeSlice.count : total}
              </text>
              <text
                x={center}
                y={center + 16}
                textAnchor="middle"
                fontSize="11"
                fill="#525B54"
              >
                {activeSlice
                  ? `${Math.round((activeSlice.count / total) * 100)}% of total`
                  : "Total Tickets"}
              </text>
            </svg>
            <p className="mt-2 text-center text-[11px] text-charcoal-subtle">
              {denominatorNote}
            </p>
          </div>

          <ul className="space-y-2.5">
            {slices.map((slice) => {
              const share = total > 0 ? ((slice.count / total) * 100).toFixed(1) : "0.0";
              const isActive = activeKey === slice.key;
              return (
                <li
                  key={slice.key}
                  onMouseEnter={() => slice.count > 0 && setActiveKey(slice.key)}
                  onMouseLeave={() => setActiveKey(null)}
                  className={`flex items-center justify-between gap-3 rounded-xl border px-3 py-2 text-xs transition-colors ${
                    isActive
                      ? "border-sage bg-pale-mint/45"
                      : "border-light-grey bg-ivory/45"
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="h-3 w-3 shrink-0 rounded-full border border-black/10"
                      style={{ backgroundColor: slice.color }}
                      aria-hidden="true"
                    />
                    <span className="truncate font-medium text-charcoal">
                      {slice.label}
                    </span>
                  </div>
                  <span className="shrink-0 font-mono text-charcoal-muted">
                    {slice.count} ({share}%)
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}

interface ComparisonBarChartProps {
  title: string;
  subtitle: string;
  bars: ComparisonSeriesBar[];
  legend: Array<{ key: string; label: string; color: string }>;
  emptyMessage: string;
}

export function ComparisonBarChart({
  title,
  subtitle,
  bars,
  legend,
  emptyMessage,
}: ComparisonBarChartProps) {
  const maxBarTotal = Math.max(
    ...bars.map((b) =>
      Math.max(
        b.total,
        b.segments.reduce((s, seg) => s + seg.value, 0)
      )
    ),
    1
  );

  const hasAnyCount = bars.some(
    (b) => b.total > 0 || b.segments.some((s) => s.value > 0)
  );

  return (
    <section className="rounded-3xl border border-light-grey bg-white p-6 shadow-[0_10px_28px_-18px_rgba(35,40,36,0.08)]">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-light-grey pb-4">
        <div>
          <h2 className="text-base font-semibold text-charcoal">{title}</h2>
          <p className="mt-1 text-xs text-charcoal-muted">{subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[11px] text-charcoal-muted">
          {legend.map((item) => (
            <span key={item.key} className="inline-flex items-center gap-1.5">
              <span
                className="h-2.5 w-2.5 rounded-sm border border-black/10"
                style={{ backgroundColor: item.color }}
                aria-hidden="true"
              />
              {item.label}
            </span>
          ))}
        </div>
      </div>

      {bars.length === 0 || !hasAnyCount ? (
        <div className="mt-5 rounded-2xl border border-dashed border-light-grey bg-ivory/70 px-4 py-8 text-center text-sm text-charcoal-muted">
          {emptyMessage}
        </div>
      ) : (
        <div className="mt-5 space-y-4">
          {bars.map((bar) => {
            const sumSegments = bar.segments.reduce((s, seg) => s + seg.value, 0);
            const denominator = Math.max(maxBarTotal, 1);
            return (
              <div key={bar.id} className="space-y-1.5">
                <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <span className="font-semibold text-charcoal">
                      {bar.label}
                    </span>
                    {bar.sublabel && (
                      <span className="ml-2 text-charcoal-subtle">
                        {bar.sublabel}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 font-mono text-charcoal-muted">
                    {bar.badgeText && (
                      <span className="rounded-full bg-ivory px-2 py-0.5 text-[11px] border border-light-grey">
                        {bar.badgeText}
                      </span>
                    )}
                    <span className="font-semibold text-charcoal">
                      {bar.total}
                    </span>
                  </div>
                </div>

                <div
                  role="img"
                  aria-label={`${bar.label}: ${bar.segments
                    .map((s) => `${s.label} ${s.value}`)
                    .join(", ")}`}
                  className="flex h-3.5 w-full overflow-hidden rounded-full bg-light-grey"
                >
                  {sumSegments > 0 &&
                    bar.segments.map((seg) => {
                      const pct = (seg.value / denominator) * 100;
                      if (seg.value <= 0) return null;
                      return (
                        <div
                          key={seg.key}
                          title={`${seg.label}: ${seg.value}`}
                          style={{
                            width: `${Math.max(pct, 2)}%`,
                            backgroundColor: seg.color,
                          }}
                          className="h-full border-r border-white/50 last:border-r-0"
                        />
                      );
                    })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
