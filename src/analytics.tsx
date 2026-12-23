import { JSX, memo } from "preact/compat";
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useCallback,
} from "preact/hooks";
import { computed } from "@preact/signals";
import { locale } from "./i18n";
import { t } from "./locales/analytics";
import { t as admin } from "./locales/admin";
import { errorMessage, LocalizedError, serverError } from "./serverError";
import { logError } from "./app";
import { mapFields } from "./utils";
import { AnalyticsView, Site } from "./models.tsx";
import { Layout, useAccount } from "./nativeAdmin";
import { useResource, resourceResult } from "./siteFiles";
import { request } from "./siteFilesApi";
import { decoder, encoder } from "./utils.ts";

function Tappable({
  tip,
  children,
  ...props
}: {
  tip: string;
  children: JSX.Element;
} & JSX.HTMLAttributes<HTMLDivElement>) {
  const [show, setShow] = useState(false);
  return (
    <div
      {...props}
      data-tappable
      title={tip}
      onTouchStart={() => setShow(true)}
      onTouchEnd={() => setTimeout(() => setShow(false), 2000)}
    >
      {children}
      {show && <div class="touch-tooltip">{tip}</div>}
    </div>
  );
}

interface AnalyticsFilter {
  column: string;
  in?: string[];
  notIn?: string[];
}

interface AnalyticsRequest {
  siteIDs: number[];
  start: Date;
  end: Date;
  granularity: string;
  filters: AnalyticsFilter[];
  groupBy: string[];
  limit: number;
  minCount: number;
  metric: string; // "hits" or "bytes"
}

interface AnalyticsBucket {
  time: Date;
  groups: any[];
  count: number;
}

interface AnalyticsResponse {
  groupKeys: string[];
  buckets: AnalyticsBucket[];
  strings: string[]; // String interning table
  start?: Date; // Rounded start time for bucket generation
  end?: Date; // Rounded end time for bucket generation
}

interface AnalyticsResult {
  siteIDs: number[];
  data: AnalyticsResponse;
  granularity: string;
  metric: string;
}

// Defaults
const DEFAULT_TIME_RANGE = "7d";
const DEFAULT_GRANULARITY = "day";
const DEFAULT_LIMIT = 10000;
const MS_PER_DAY = 24 * 60 * 60 * 1000;
const CHART_HEIGHT_EM = 30;

const FILTER_COLUMNS = [
  { value: "site", label: () => t("Site") },
  { value: "domain", label: () => t("Domain") },
  { value: "path", label: () => t("Path") },
  { value: "type", label: () => t("Client Type") },
  { value: "referer", label: () => t("Referrer") },
  { value: "status", label: () => t("HTTP Status") },
  { value: "content_type", label: () => t("Content Type") },
  { value: "response_size", label: () => t("Response Size") },
];

function columnLabel(key: string) {
  return FILTER_COLUMNS.find(col => col.value === key)?.label() ?? key;
}

const GROUP_BY_COLUMNS = FILTER_COLUMNS.filter(
  (col) => col.value !== "response_size",
);

const GRANULARITIES = [
  { value: "none", label: () => t("None (totals only)") },
  { value: "hour", label: () => t("Hourly") },
  { value: "day", label: () => t("Daily") },
  { value: "month", label: () => t("Monthly") },
];

const TIME_RANGES = [
  { value: "1d", label: () => t("Last 24 hours"), days: 1 },
  { value: "3d", label: () => t("Last 3 days"), days: 3 },
  { value: "7d", label: () => t("Last 7 days"), days: 7 },
  { value: "30d", label: () => t("Last 30 days"), days: 30 },
  { value: "90d", label: () => t("Last 90 days"), days: 90 },
  { value: "custom", label: () => t("Custom"), days: 0 },
];

function getQueryParams(): URLSearchParams {
  return new URLSearchParams(window.location.search);
}

function buildQueryString(params: Record<string, string | null>): string {
  const p = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== null && value !== "") {
      p.set(key, value);
    }
  }
  const s = p.toString();
  return s ? `?${s}` : "";
}

function encodeFilters(filters: AnalyticsFilter[]): string {
  if (filters.length === 0) return "";
  return JSON.stringify(filters);
}

function decodeFilters(str: string): AnalyticsFilter[] {
  if (!str) return [];
  try {
    return JSON.parse(str);
  } catch {
    return [];
  }
}

function encodeRequest(req: AnalyticsRequest): Uint8Array {
  const filters = req.filters.map((f) => {
    const m = new Map<number, any>();
    m.set(1, f.column);
    if (f.in && f.in.length > 0) m.set(2, f.in);
    if (f.notIn && f.notIn.length > 0) m.set(3, f.notIn);
    return m;
  });

  const m = new Map<number, any>();
  m.set(1, req.siteIDs);
  m.set(2, req.start);
  m.set(3, req.end);
  if (req.granularity && req.granularity !== "none") m.set(4, req.granularity);
  if (filters.length > 0) m.set(5, filters);
  if (req.groupBy.length > 0) m.set(6, req.groupBy);
  if (req.limit > 0) m.set(7, req.limit);
  if (req.minCount > 0) m.set(8, req.minCount);
  if (req.metric && req.metric !== "hits") m.set(9, req.metric);

  return encoder.encode(m);
}

function decodeResponse(data: Uint8Array): AnalyticsResponse {
  if (data.length === 0) {
    return { groupKeys: [], buckets: [], strings: [] };
  }

  const responseMapping = { groupKeys: 1, rawBuckets: 2, strings: 3, rawStart: 4, rawEnd: 5 };
  const bucketMapping = { rawTime: 1, groupIndices: 2, count: 3 };

  const m = decoder.decode(data) as Map<number, any>;
  const fields = mapFields(m, responseMapping);
  const groupKeys = fields.groupKeys ?? [];
  const rawBuckets = fields.rawBuckets ?? [];
  const strings = fields.strings ?? [];
  const { rawStart, rawEnd } = fields;

  const buckets: AnalyticsBucket[] = rawBuckets.map((b: Map<number, any>) => {
    const bucketFields = mapFields(b, bucketMapping);
    const rawTime = bucketFields.rawTime;
    const groupIndices = bucketFields.groupIndices ?? [];
    const count = bucketFields.count ?? 0;
    const time = rawTime instanceof Date ? rawTime : new Date(rawTime * 1000);
    return {
      time,
      groups: groupIndices.map((idx: number) => strings[idx] ?? ""),
      count,
    };
  });

  const start = rawStart instanceof Date ? rawStart : rawStart ? new Date(rawStart * 1000) : undefined;
  const end = rawEnd instanceof Date ? rawEnd : rawEnd ? new Date(rawEnd * 1000) : undefined;

  return { groupKeys, buckets, strings, start, end };
}

async function fetchAnalytics(
  req: AnalyticsRequest,
  signal?: AbortSignal,
): Promise<AnalyticsResponse> {
  const response = await fetch("/api/web/analytics", {
    method: "POST",
    body: encodeRequest(req) as BodyInit,
    signal,
  });

  if (!response.ok) {
    const text = (await response.text()).trim();
    throw new LocalizedError(() => text ? serverError(text) : t("Analytics request failed ({status})", {
      status: response.status,
    }));
  }

  return decodeResponse(new Uint8Array(await response.arrayBuffer()));
}

interface FilterRowProps {
  idx: number;
  filter: AnalyticsFilter;
  filters: AnalyticsFilter[];
  onUpdate: (idx: number, filter: AnalyticsFilter) => void;
  onRemove: (idx: number) => void;
  siteIDs: number[];
  timeRange: { start: Date; end: Date };
  siteNames: Map<string, string>;
}

const FilterRow = memo(function FilterRow({
  idx,
  filter,
  filters,
  onUpdate,
  onRemove,
  siteIDs,
  timeRange,
  siteNames,
}: FilterRowProps) {
  const [inputValue, setInputValue] = useState("");
  const [excludeMode, setExcludeMode] = useState(false);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const suggestionRequest = useRef<AbortController | null>(null);
  const listId = `filter-${filter.column}-suggestions`;

  useLayoutEffect(() => {
    setSuggestions([]);
    return () => suggestionRequest.current?.abort();
  }, [siteIDs, filter.column]);

  const onChange = (f: AnalyticsFilter) => onUpdate(idx, f);

  const fetchSuggestions = async () => {
    if (suggestions.length > 0 || !siteIDs.length) return;
    suggestionRequest.current?.abort();
    const controller = new AbortController();
    suggestionRequest.current = controller;
    try {
      const otherFilters = filters.filter((_, i) => i !== idx);
      const validFilters = otherFilters.filter(
        (f) =>
          f.column &&
          ((f.in && f.in.length > 0) || (f.notIn && f.notIn.length > 0)),
      );
      const result = await fetchAnalytics({
        siteIDs,
        start: timeRange.start,
        end: timeRange.end,
        granularity: "none",
        filters: validFilters,
        groupBy: [filter.column],
        limit: 100,
        minCount: 1,
        metric: "hits",
      }, controller.signal);
      if (controller.signal.aborted) return;
      setSuggestions(
        result.buckets.map((b) => b.groups[0] || "").filter((v) => v !== ""),
      );
    } catch {
      // Ignore errors
    }
  };

  const isExclude = excludeMode || (filter.notIn && filter.notIn.length > 0);
  const values = filter.in || filter.notIn || [];

  const addValue = () => {
    if (!inputValue.trim()) return;
    const newValues = [...values, inputValue.trim()];
    if (isExclude) {
      onChange({ ...filter, notIn: newValues, in: undefined });
    } else {
      onChange({ ...filter, in: newValues, notIn: undefined });
    }
    setInputValue("");
  };

  const removeValue = (vidx: number) => {
    const newValues = values.filter((_, i) => i !== vidx);
    if (isExclude) {
      onChange({
        ...filter,
        notIn: newValues.length > 0 ? newValues : undefined,
        in: undefined,
      });
    } else {
      onChange({
        ...filter,
        in: newValues.length > 0 ? newValues : undefined,
        notIn: undefined,
      });
    }
  };

  const toggleMode = () => {
    const newExclude = !isExclude;
    setExcludeMode(newExclude);
    if (values.length > 0) {
      if (newExclude) {
        onChange({ ...filter, notIn: values, in: undefined });
      } else {
        onChange({ ...filter, in: values, notIn: undefined });
      }
    }
  };

  return (
    <div class="filter-row">
      <select
        aria-label={t("Filter column")}
        value={filter.column}
        onChange={(e) =>
          onChange({ ...filter, column: (e.target as HTMLSelectElement).value })
        }
      >
        {FILTER_COLUMNS.map((col) => (
          <option key={col.value} value={col.value}>
            {col.label()}
          </option>
        ))}
      </select>
      <button
        type="button"
        class={isExclude ? "filter-mode exclude" : "filter-mode include"}
        onClick={toggleMode}
      >
        {isExclude ? t("excludes") : t("includes")}
      </button>
      <div class="filter-values">
        {values.map((v, vidx) => (
          <span key={vidx} class="filter-tag">
            {v === "" ? <em>{t("empty")}</em> : groupValue(v, filter.column, siteNames)}
            <button
              type="button"
              class="tag-remove"
              aria-label={t("Remove value")}
              onClick={() => removeValue(vidx)}
            >
              ×
            </button>
          </span>
        ))}
        <input
          type="text"
          value={inputValue}
          placeholder={t("Add value…")}
          list={listId}
          onFocus={fetchSuggestions}
          onInput={(e) => setInputValue((e.target as HTMLInputElement).value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              addValue();
            } else if (e.key === "Backspace" && !inputValue) {
              if (values.length > 0) {
                removeValue(values.length - 1);
              } else {
                onRemove(idx);
              }
            }
          }}
        />
        <datalist id={listId}>
          {suggestions
            .filter((s) => !values.includes(s))
            .map((s) => {
              const label = groupValue(s, filter.column, siteNames);
              return <option key={s} value={s} label={label} />;
            })}
        </datalist>
        {!values.includes("") && (
          <button
            type="button"
            class="add-empty"
            onClick={() => {
              const newValues = [...values, ""];
              if (isExclude) {
                onChange({ ...filter, notIn: newValues, in: undefined });
              } else {
                onChange({ ...filter, in: newValues, notIn: undefined });
              }
            }}
          >
            {t("+ empty")}
          </button>
        )}
      </div>
      <button type="button" class="delete" aria-label={t("Remove filter")} onClick={() => onRemove(idx)}>
        ×
      </button>
    </div>
  );
});

const GROUP_COLORS = [
  "#0f0",
  "#0af",
  "#f0f",
  "#fa0",
  "#f55",
  "#5ff",
  "#ff5",
  "#a5f",
];

// Bucket boundaries are in UTC. Keep machine-readable dates in exported CSVs.
function csvDate(date: Date, granularity: string) {
  const iso = date.toISOString();
  if (granularity === "hour") return iso.replace(/\.\d{3}Z$/, "Z");
  return iso.slice(0, granularity === "month" ? 7 : 10);
}

// Reuse the formatters across the thousands of buckets in a single query.
const formats = computed(() => {
  const language = locale.value;
  const day = { timeZone: "UTC", year: "numeric", month: "2-digit", day: "2-digit" } as const;
  const unit = (unit: string, digits: number) => new Intl.NumberFormat(language, {
    style: "unit", unit, unitDisplay: "narrow",
    minimumFractionDigits: digits, maximumFractionDigits: digits,
  });
  return {
    month: new Intl.DateTimeFormat(language, { timeZone: "UTC", month: "short", year: "numeric" }),
    day: new Intl.DateTimeFormat(language, day),
    hour: new Intl.DateTimeFormat(language, {
      ...day, hour: "numeric", minute: "2-digit", timeZoneName: "short",
    }),
    number: new Intl.NumberFormat(language),
    bytes: unit("byte", 0),
    kb: unit("kilobyte", 1),
    mb: unit("megabyte", 1),
    gb: unit("gigabyte", 2),
  };
});

function formatChartLabel(date: Date, granularity: string): string {
  const unit = granularity === "hour" || granularity === "month" ? granularity : "day";
  return formats.value[unit].format(date);
}

// Creates a labeler that shows labels at appropriate granularity with deduplication
// Returns { text, visible } - invisible labels maintain consistent height
function createChartLabeler(granularity: string, bucketCount: number) {
  // Use coarser labels when there are many bars
  const labelGranularity = bucketCount < 80 ? granularity
    : granularity === "hour" ? "day"
    : granularity === "day" ? "month"
    : granularity;

  let lastKey = "";

  return (date: Date): { text: string; visible: boolean } => {
    const key = labelGranularity === "hour" ? date.toISOString().slice(0, 13)
      : labelGranularity === "month" ? date.toISOString().slice(0, 7)
      : date.toISOString().slice(0, 10);

    const text = formatChartLabel(date, labelGranularity);
    if (key === lastKey) return { text, visible: false };
    lastKey = key;
    return { text, visible: true };
  };
}

// Localize known display values only. Keep filter, grouping and CSV values unchanged.
function groupValue(value: string, column: string, siteNames: Map<string, string>) {
  if (column === "site" && siteNames.has(value)) return `${value}: ${siteNames.get(value)}`;
  if (column === "type") {
    switch (value) {
      case "desktop": return t("Desktop");
      case "mobile": return t("Mobile");
      case "tablet": return t("Tablet");
      case "bot": return t("Bot");
    }
  }
  return value;
}

function formatGroupLabel(groups: string[], groupKeys: string[], siteNames: Map<string, string>): string {
  return groups.map((value, i) => groupValue(value, groupKeys[i], siteNames) || t("empty"))
    .join(", ") || t("empty");
}

function generateTimeBuckets(
  buckets: AnalyticsBucket[],
  granularity: string,
  start?: Date,
  end?: Date,
): AnalyticsBucket[] {
  if (granularity === "none") {
    return buckets;
  }

  // Use provided start/end or fall back to bucket min/max
  let minTime: number;
  let maxTime: number;

  if (start && end) {
    minTime = start.getTime();
    maxTime = end.getTime();
  } else if (buckets.length > 0) {
    const times = buckets.map((b) => new Date(b.time).getTime());
    minTime = Math.min(...times);
    maxTime = Math.max(...times);
  } else {
    return buckets;
  }

  // Calculate step size based on granularity
  let stepMs: number;
  switch (granularity) {
    case "hour":
      stepMs = 60 * 60 * 1000;
      break;
    case "day":
      stepMs = 24 * 60 * 60 * 1000;
      break;
    case "month":
      // For months, we'll handle specially below
      stepMs = 0;
      break;
    default:
      return buckets;
  }

  // Build a map of existing buckets by time key
  const bucketMap = new Map<string, AnalyticsBucket>();
  for (const bucket of buckets) {
    const timeKey = new Date(bucket.time).toISOString();
    bucketMap.set(timeKey, bucket);
  }

  // Generate all time slots
  const allBuckets: AnalyticsBucket[] = [];

  if (granularity === "month") {
    // For months, iterate month by month
    const startDate = new Date(minTime);
    const endDate = new Date(maxTime);
    const current = new Date(
      Date.UTC(startDate.getUTCFullYear(), startDate.getUTCMonth(), 1),
    );
    const endMonth = new Date(
      Date.UTC(endDate.getUTCFullYear(), endDate.getUTCMonth(), 1),
    );

    while (current < endMonth) {
      const timeKey = current.toISOString();
      const existing = bucketMap.get(timeKey);
      if (existing) {
        allBuckets.push(existing);
      } else {
        allBuckets.push({
          time: new Date(current),
          groups: [],
          count: 0,
        });
      }
      current.setUTCMonth(current.getUTCMonth() + 1);
    }
  } else {
    // For hours and days, use fixed step (end is exclusive)
    for (let t = minTime; t < maxTime; t += stepMs) {
      const date = new Date(t);
      const timeKey = date.toISOString();
      const existing = bucketMap.get(timeKey);
      if (existing) {
        allBuckets.push(existing);
      } else {
        allBuckets.push({
          time: date,
          groups: [],
          count: 0,
        });
      }
    }
  }

  return allBuckets;
}

function formatMetricValue(value: number, metric: string): string {
  const fmt = formats.value;
  if (metric !== "bytes") return fmt.number.format(value);
  // Intl's kilobytes, megabytes and gigabytes are decimal units.
  if (value < 1_000) return fmt.bytes.format(value);
  if (value < 1_000_000) return fmt.kb.format(value / 1_000);
  if (value < 1_000_000_000) return fmt.mb.format(value / 1_000_000);
  return fmt.gb.format(value / 1_000_000_000);
}

interface AnalyticsChartProps {
  result: AnalyticsResult;
  stacked: boolean;
  setStacked: (stacked: boolean) => void;
  siteNames: Map<string, string>;
}

const AnalyticsChart = memo(function AnalyticsChart({
  result,
  stacked,
  setStacked,
  siteNames,
}: AnalyticsChartProps) {
  const { data, granularity, metric } = result;
  if (data.buckets.length === 0) {
    return null;
  }

  if (granularity === "none") {
    const hasGroups = data.groupKeys.length > 0;
    const canStack = data.groupKeys.length > 1;
    const stackColumn = data.groupKeys[data.groupKeys.length - 1];

    if (stacked && canStack) {
      const rowMap = new Map<string, Map<string, number>>();
      const allSegments = new Set<string>();

      for (const bucket of data.buckets) {
        const rowKey = JSON.stringify(bucket.groups.slice(0, -1));
        const segmentKey = bucket.groups[bucket.groups.length - 1];
        allSegments.add(segmentKey);

        if (!rowMap.has(rowKey)) {
          rowMap.set(rowKey, new Map());
        }
        rowMap.get(rowKey)!.set(segmentKey, bucket.count);
      }

      const segmentLabel = (segment: string) =>
        groupValue(segment, stackColumn, siteNames) || t("empty");
      const segments = Array.from(allSegments);
      const segmentColors = new Map(
        segments.map((s, i) => [s, GROUP_COLORS[i % GROUP_COLORS.length]]),
      );

      const rows = Array.from(rowMap.keys()).sort((a, b) => {
        const totalA = Array.from(rowMap.get(a)!.values()).reduce(
          (sum, c) => sum + c,
          0,
        );
        const totalB = Array.from(rowMap.get(b)!.values()).reduce(
          (sum, c) => sum + c,
          0,
        );
        return totalB - totalA;
      });

      let maxTotal = 1;
      for (const counts of rowMap.values()) {
        let total = 0;
        for (const count of counts.values()) {
          total += count;
        }
        maxTotal = Math.max(maxTotal, total);
      }

      const countWidth = `${formatMetricValue(maxTotal, metric).length + 2}ch`;

      return (
        <>
          <label class="stack-toggle">
            <input
              type="checkbox"
              checked={stacked}
              onChange={(e) =>
                setStacked((e.target as HTMLInputElement).checked)
              }
            />{" "}
            {t("Stack by {column}", { column: columnLabel(stackColumn) })}
          </label>
          <div class="hbar-chart">
            {rows.map((rowKey) => {
              const counts = rowMap.get(rowKey)!;
              const rowLabel = formatGroupLabel(JSON.parse(rowKey), data.groupKeys, siteNames);
              let total = 0;
              for (const c of counts.values()) total += c;

              return (
                <div key={rowKey} class="hbar-row">
                  <span class="hbar-label" title={rowLabel}>
                    {rowLabel}
                  </span>
                  <div class="hbar-track">
                    {segments.map((seg) => {
                      const count = counts.get(seg) || 0;
                      const width = (count / maxTotal) * 100;
                      return (
                        <Tappable
                          key={seg}
                          class="hbar-fill"
                          style={{
                            width: `${width}%`,
                            backgroundColor: segmentColors.get(seg),
                          }}
                          tip={`${segmentLabel(seg)}: ${formatMetricValue(count, metric)}`}
                        >
                          <></>
                        </Tappable>
                      );
                    })}
                  </div>
                  <span class="hbar-count" style={{ width: countWidth }}>
                    {formatMetricValue(total, metric)}
                  </span>
                </div>
              );
            })}
          </div>
          <div class="chart-legend">
            {segments.map((seg) => (
              <span key={seg} class="legend-item" title={segmentLabel(seg)}>
                <span
                  class="legend-color"
                  style={{ backgroundColor: segmentColors.get(seg) }}
                />
                <span class="legend-text">{segmentLabel(seg)}</span>
              </span>
            ))}
          </div>
        </>
      );
    }

    const maxCount = Math.max(...data.buckets.map((b) => b.count), 1);
    const countWidth = `${formatMetricValue(maxCount, metric).length + 2}ch`;

    return (
      <>
        {canStack && (
          <label class="stack-toggle">
            <input
              type="checkbox"
              checked={stacked}
              onChange={(e) =>
                setStacked((e.target as HTMLInputElement).checked)
              }
            />{" "}
            {t("Stack by {column}", { column: columnLabel(stackColumn) })}
          </label>
        )}
        <div class="hbar-chart">
          {data.buckets.map((bucket, idx) => {
            const width = (bucket.count / maxCount) * 100;
            const label = hasGroups ? formatGroupLabel(bucket.groups, data.groupKeys, siteNames) : t("Total");
            return (
              <div key={idx} class="hbar-row">
                <span class="hbar-label" title={label}>
                  {label}
                </span>
                <div class="hbar-track">
                  <Tappable
                    class="hbar-fill"
                    style={{ width: `${width}%` }}
                    tip={formatMetricValue(bucket.count, metric)}
                  >
                    <></>
                  </Tappable>
                </div>
                <span class="hbar-count" style={{ width: countWidth }}>
                  {formatMetricValue(bucket.count, metric)}
                </span>
              </div>
            );
          })}
        </div>
      </>
    );
  }

  const hasGroups = data.groupKeys.length > 0;

  if (!hasGroups) {
    const filledBuckets = generateTimeBuckets(data.buckets, granularity, data.start, data.end);
    const maxCount = Math.max(...filledBuckets.map((b) => b.count), 1);
    const getLabel = createChartLabeler(granularity, filledBuckets.length);
    return (
      <div class="analytics-chart">
        <div class="chart-container">
          <div class="chart-y-axis" style={{ height: `${CHART_HEIGHT_EM}em` }}>
            {formatMetricValue(maxCount, metric)}
          </div>
          <div class="chart-bars">
            {filledBuckets.map((bucket, idx) => {
              const date = new Date(bucket.time);
              const height = `${(bucket.count / maxCount) * CHART_HEIGHT_EM}em`;
              const tip = formatChartLabel(date, granularity);
              const label = getLabel(date);
              return (
                <Tappable
                  key={idx}
                  class="chart-bar-wrapper"
                  tip={`${tip}: ${formatMetricValue(bucket.count, metric)}`}
                >
                  <>
                    <div class="chart-bar" style={{ height }} />
                    <span class="chart-label" style={{ visibility: label.visible ? "visible" : "hidden" }}>{label.text}</span>
                  </>
                </Tappable>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  const timeMap = new Map<string, Map<string, number>>();
  const groupTotals = new Map<string, number>();

  for (const bucket of data.buckets) {
    const timeKey = new Date(bucket.time).toISOString();
    const groupKey = JSON.stringify(bucket.groups);
    groupTotals.set(groupKey, (groupTotals.get(groupKey) || 0) + bucket.count);

    if (!timeMap.has(timeKey)) {
      timeMap.set(timeKey, new Map());
    }
    timeMap.get(timeKey)!.set(groupKey, bucket.count);
  }

  // Fill in missing time slots
  const filledBuckets = generateTimeBuckets(data.buckets, granularity, data.start, data.end);
  for (const bucket of filledBuckets) {
    const timeKey = new Date(bucket.time).toISOString();
    if (!timeMap.has(timeKey)) {
      timeMap.set(timeKey, new Map());
    }
  }

  const times = Array.from(timeMap.keys()).sort();
  const groups = Array.from(groupTotals.keys()).sort(
    (a, b) => (groupTotals.get(b) || 0) - (groupTotals.get(a) || 0),
  );
  const groupColors = new Map(
    groups.map((g, i) => [g, GROUP_COLORS[i % GROUP_COLORS.length]]),
  );

  let maxTotal = 1;
  for (const counts of timeMap.values()) {
    let total = 0;
    for (const count of counts.values()) {
      total += count;
    }
    maxTotal = Math.max(maxTotal, total);
  }

  const getLabel = createChartLabeler(granularity, times.length);

  return (
    <div class="analytics-chart">
      <div class="chart-container">
        <div class="chart-y-axis" style={{ height: `${CHART_HEIGHT_EM}em` }}>
          {formatMetricValue(maxTotal, metric)}
        </div>
        <div class="chart-bars">
          {times.map((timeKey, idx) => {
            const counts = timeMap.get(timeKey)!;
            const date = new Date(timeKey);
            const tip = formatChartLabel(date, granularity);
            const label = getLabel(date);

            return (
              <div key={idx} class="chart-bar-wrapper">
                <div
                  class="chart-bar-stack"
                  style={{ height: `${CHART_HEIGHT_EM}em` }}
                >
                  {groups.map((g) => {
                    const count = counts.get(g) || 0;
                    const height = `${(count / maxTotal) * CHART_HEIGHT_EM}em`;
                    return (
                      <Tappable
                        key={g}
                        class="chart-bar-segment"
                        style={{
                          height,
                          backgroundColor: groupColors.get(g),
                        }}
                        tip={`${tip}\n${formatGroupLabel(JSON.parse(g), data.groupKeys, siteNames)}: ${formatMetricValue(count, metric)}`}
                      >
                        <></>
                      </Tappable>
                    );
                  })}
                </div>
                <span class="chart-label" style={{ visibility: label.visible ? "visible" : "hidden" }}>{label.text}</span>
              </div>
            );
          })}
        </div>
      </div>
      <div class="chart-legend">
        {groups.slice(0, 100).map((g) => (
          <span
            key={g}
            class="legend-item"
            title={formatGroupLabel(JSON.parse(g), data.groupKeys, siteNames)}
          >
            <span
              class="legend-color"
              style={{ backgroundColor: groupColors.get(g) }}
            />
            <span class="legend-text">{formatGroupLabel(JSON.parse(g), data.groupKeys, siteNames)}</span>
          </span>
        ))}
        {groups.length > 100 && <span class="legend-item">…</span>}
      </div>
    </div>
  );
});

function downloadCSV({ data, granularity, metric }: AnalyticsResult) {
  const hasTime = granularity !== "none";
  const headers = [
    ...(hasTime ? [t("Time")] : []),
    ...data.groupKeys.map(columnLabel),
    metric === "bytes" ? t("Bytes") : t("Requests"),
  ];
  const rows = data.buckets.map((b) => [
    ...(hasTime ? [csvDate(new Date(b.time), granularity)] : []),
    ...b.groups.map((g) => g || ""),
    String(b.count),
  ]);
  const csv = [headers, ...rows]
    .map((row) => row.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(","))
    .join("\n");
  const blob = new Blob([csv], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "analytics.csv";
  a.click();
  URL.revokeObjectURL(url);
}

interface AnalyticsTableProps {
  result: AnalyticsResult;
  siteNames: Map<string, string>;
}

const AnalyticsTable = memo(function AnalyticsTable({
  result,
  siteNames,
}: AnalyticsTableProps) {
  const { data, granularity, metric } = result;
  if (data.buckets.length === 0) {
    return (
      <p>
        <em>{t("No data for the selected time range and filters.")}</em>
      </p>
    );
  }

  const hasTime = granularity !== "none";

  // Calculate distinct counts per dimension and total count
  const distinctTimes = hasTime
    ? new Set(data.buckets.map((b) => new Date(b.time).toISOString())).size
    : 0;
  const distinctCounts = data.groupKeys.map((_, idx) => {
    const values = new Set(data.buckets.map((b) => b.groups[idx]));
    return values.size;
  });
  const totalCount = data.buckets.reduce((sum, b) => sum + b.count, 0);

  return (
    <div class="analytics-table">
      <table>
        <thead>
          <tr>
            {hasTime && <th>{t("Time")} ({formats.value.number.format(distinctTimes)})</th>}
            {data.groupKeys.map((key, idx) => (
              <th key={key}>
                {columnLabel(key)} ({formats.value.number.format(distinctCounts[idx])})
              </th>
            ))}
            <th>
              {metric === "bytes" ? t("Bytes") : t("Requests")} (
              {formatMetricValue(totalCount, metric)})
            </th>
          </tr>
        </thead>
        <tbody>
          {data.buckets.map((b, idx) => (
            <tr key={idx}>
              {hasTime && b.time && (
                <td>{formatChartLabel(new Date(b.time), granularity)}</td>
              )}
              {b.groups.map((g, gidx) => {
                const displayValue = groupValue(g, data.groupKeys[gidx], siteNames);
                return (
                  <td key={gidx} title={displayValue || ""}>
                    {displayValue || <em>{t("empty")}</em>}
                  </td>
                );
              })}
              <td class="count">{formatMetricValue(b.count, metric)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
});

interface SavedViews {
  entries: Map<string, AnalyticsView>;
  change: (name: string, view?: Map<number, unknown>) => Promise<void>;
}

function AnalyticsBody({ allSites, views }: { allSites: Pick<Site, "id" | "name">[]; views: SavedViews }) {
  const viewEntries = views.entries;

  // Create a map of site ID -> name for display
  const siteNames = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of allSites) {
      const id = s.id ?? 0;
      map.set(String(id), s.name || admin("Site #{id}", { id }));
    }
    return map;
  }, [allSites, locale.value]);

  const params = getQueryParams();
  const initialTimeRange = params.get("range") || DEFAULT_TIME_RANGE;
  const initialGranularity = params.get("granularity") || DEFAULT_GRANULARITY;
  const initialGroupBy =
    params.get("groupBy")?.split(",").filter(Boolean) || [];
  const initialFilters = decodeFilters(params.get("filters") || "");
  const initialLimit = Number(params.get("limit")) || DEFAULT_LIMIT;
  const initialMinCount = Number(params.get("minCount")) || 0;
  const initialStart = params.get("start") || "";
  const initialEnd = params.get("end") || "";
  const initialStacked = params.get("stacked") === "1";
  const initialViewMode = params.get("view") === "table" ? "table" : "chart";
  const initialMetric = params.get("metric") === "bytes" ? "bytes" : "hits";

  // An unrestricted selection follows new sites. A subset stays explicit.
  const [siteFilter, setSiteFilter] = useState<number[] | null>(() => {
    const ids = params.get("sites");
    return ids ? ids.split(",").map(Number) : null;
  });
  const [timeRange, setTimeRange] = useState(initialTimeRange);
  const [granularity, setGranularity] = useState(initialGranularity);
  const [groupBy, setGroupBy] = useState<string[]>(initialGroupBy);
  const [filters, setFilters] = useState<AnalyticsFilter[]>(initialFilters);
  const [limit, setLimit] = useState(initialLimit);
  const [minCount, setMinCount] = useState(initialMinCount);
  const [customStart, setCustomStart] = useState(initialStart);
  const [customEnd, setCustomEnd] = useState(initialEnd);
  const [stacked, setStacked] = useState(initialStacked);
  const [viewMode, setViewMode] = useState<"chart" | "table">(initialViewMode);
  const [metric, setMetric] = useState(initialMetric);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<AnalyticsResult | null>(null);
  const queryRef = useRef<{
    controller: AbortController;
    siteIDs: number[];
  } | null>(null);
  const [saveViewName, setSaveViewName] = useState("");
  const [showSaveDialog, setShowSaveDialog] = useState(false);

  const selectedSiteIDs = useMemo(() => {
    const ids = allSites.map((s) => s.id ?? 0);
    if (!siteFilter) return ids;
    const selected = new Set(siteFilter);
    return ids.filter((id) => selected.has(id));
  }, [allSites, siteFilter]);

  // Results may cover a different selection than the form currently shows.
  useLayoutEffect(() => {
    const inaccessible = (id: number) => !siteNames.has(String(id));
    const query = queryRef.current;
    if (query?.siteIDs.some(inaccessible)) query.controller.abort();
    setResult((previous) =>
      previous?.siteIDs.some(inaccessible) ? null : previous,
    );
  }, [siteNames]);

  const updateUrl = () => {
    // Only include sites param if not all sites are selected
    const sitesParam = selectedSiteIDs.length === allSites.length
      ? null
      : selectedSiteIDs.join(",");

    const query = buildQueryString({
      sites: sitesParam,
      range: timeRange !== DEFAULT_TIME_RANGE ? timeRange : null,
      granularity: granularity !== DEFAULT_GRANULARITY ? granularity : null,
      groupBy: groupBy.length > 0 ? groupBy.join(",") : null,
      filters: encodeFilters(filters) || null,
      limit: limit !== DEFAULT_LIMIT ? String(limit) : null,
      minCount: minCount > 0 ? String(minCount) : null,
      start: timeRange === "custom" && customStart ? customStart : null,
      end: timeRange === "custom" && customEnd ? customEnd : null,
      stacked: stacked ? "1" : null,
      view: viewMode !== "chart" ? viewMode : null,
      metric: metric !== "hits" ? metric : null,
    });
    window.history.replaceState(null, "", `/analytics${query}`);
  };

  useEffect(() => {
    updateUrl();
  }, [
    selectedSiteIDs,
    timeRange,
    granularity,
    groupBy,
    filters,
    limit,
    minCount,
    customStart,
    customEnd,
    stacked,
    viewMode,
    metric,
  ]);

  const getTimeRangeDates = useCallback(() => {
    let start: Date;
    let end: Date;
    if (timeRange === "custom" && customStart && customEnd) {
      start = new Date(customStart);
      // The API uses an exclusive end and groups by UTC days.
      end = new Date(Date.parse(customEnd) + MS_PER_DAY);
    } else {
      const range =
        TIME_RANGES.find((r) => r.value === timeRange) || TIME_RANGES[1];
      end = new Date();
      start = new Date(end.getTime() - range.days * MS_PER_DAY);
    }
    return { start, end };
  }, [timeRange, customStart, customEnd]);

  const runQuery = async () => {
    if (selectedSiteIDs.length === 0) {
      logError(new LocalizedError(() => t("No sites selected")));
      return;
    }

    queryRef.current?.controller.abort();
    const controller = new AbortController();
    queryRef.current = { controller, siteIDs: selectedSiteIDs };

    setLoading(true);

    const { start, end } = getTimeRangeDates();

    const validFilters = filters.filter(
      (f) =>
        f.column &&
        ((f.in && f.in.length > 0) || (f.notIn && f.notIn.length > 0)),
    );

    try {
      const data = await fetchAnalytics(
        {
          siteIDs: selectedSiteIDs,
          start,
          end,
          granularity,
          filters: validFilters,
          groupBy,
          limit,
          minCount,
          metric,
        },
        controller.signal,
      );
      if (!controller.signal.aborted)
        setResult({ data, granularity, metric, siteIDs: selectedSiteIDs });
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        return; // Cancelled, don't update state
      }
      logError(err instanceof Error ? err : String(err));
    } finally {
      if (queryRef.current?.controller === controller) {
        queryRef.current = null;
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    if (selectedSiteIDs.length) void runQuery();
    return () => queryRef.current?.controller.abort();
  }, []);

  const addFilter = useCallback(() => {
    setFilters((f) => [...f, { column: "path", in: [] }]);
  }, []);

  const updateFilter = useCallback((idx: number, filter: AnalyticsFilter) => {
    setFilters((f) => {
      const newFilters = [...f];
      newFilters[idx] = filter;
      return newFilters;
    });
  }, []);

  const removeFilter = useCallback((idx: number) => {
    setFilters((f) => f.filter((_, i) => i !== idx));
  }, []);

  const savedViews = useMemo(
    () =>
      viewEntries
        ? Array.from(viewEntries.entries()).sort((a, b) =>
            a[0].localeCompare(b[0], locale.value),
          )
        : [],
    [viewEntries, locale.value],
  );

  const saveView = async (name: string) => {
    if (!name.trim()) return;
    const view = new Map<number, any>();
    view.set(2, timeRange);
    view.set(3, granularity);
    if (groupBy.length > 0) view.set(4, groupBy);
    if (filters.length > 0) view.set(5, encodeFilters(filters));
    view.set(6, limit);
    if (stacked) view.set(7, true);
    if (timeRange === "custom") {
      // For custom ranges, save start/end as part of filters JSON
      const filtersWithDates = {
        filters,
        customStart,
        customEnd,
      };
      view.set(5, JSON.stringify(filtersWithDates));
    }
    // Save site selection (key 9)
    view.set(9, selectedSiteIDs);
    {
      try { await views.change(name.trim(), view); }
      catch (error) { logError(error instanceof Error ? error : String(error)); return; }
    }
    setShowSaveDialog(false);
    setSaveViewName("");
  };

  const loadView = (view: AnalyticsView) => {
    if (view.range) setTimeRange(view.range);
    if (view.granularity) setGranularity(view.granularity);
    if (view.groupBy) setGroupBy(view.groupBy);
    if (view.limit) setLimit(view.limit);
    if (view.stacked !== undefined) setStacked(view.stacked);
    if (view.filters) {
      try {
        const parsed = JSON.parse(view.filters);
        if (parsed.filters) {
          // Custom range with dates
          setFilters(parsed.filters);
          if (parsed.customStart) setCustomStart(parsed.customStart);
          if (parsed.customEnd) setCustomEnd(parsed.customEnd);
        } else if (Array.isArray(parsed)) {
          setFilters(parsed);
        }
      } catch {
        setFilters([]);
      }
    } else {
      setFilters([]);
    }
    // Restore site selection, defaulting to all sites for old bookmarks
    setSiteFilter(view.siteIDs?.length ? view.siteIDs : null);
  };

  const deleteView = (name: string) => {
    void views.change(name).catch((error) => logError(error instanceof Error ? error : String(error)));
  };

  const toggleSite = (siteId: number) => {
    const ids = selectedSiteIDs.includes(siteId)
      ? selectedSiteIDs.filter((id) => id !== siteId)
      : [...selectedSiteIDs, siteId];
    setSiteFilter(ids.length === allSites.length ? null : ids);
  };

  const selectAllSites = () => setSiteFilter(null);
  const selectNoSites = () => setSiteFilter([]);

  return (
    <>
      <h1>
        <span class="icon">📊</span>{t("Analytics")}
      </h1>

      <section>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            runQuery();
          }}
        >
          <h2>
            <span class="icon">🔍</span>{t("Query")}
            {loading && <span class="spinner query-spinner">⟳</span>}
          </h2>
          <details class="query-details">
            <summary>{t("Bookmarks ({count})", { count: formats.value.number.format(savedViews.length) })}</summary>
            <div class="bookmarks-list">
              {savedViews.map(([name, view]) => (
                <div key={name} class="bookmark-item">
                  <a
                    href="#"
                    onClick={(e) => {
                      e.preventDefault();
                      loadView(view);
                    }}
                  >
                    {name}
                  </a>
                  <button
                    type="button"
                    class="update"
                    title={t("Replace with current query")}
                    onClick={() => saveView(name)}
                  >
                    ↻
                  </button>
                  <button
                    type="button"
                    class="delete"
                    aria-label={t("Delete bookmark")}
                    onClick={() => deleteView(name)}
                  >
                    ×
                  </button>
                </div>
              ))}
              {showSaveDialog ? (
                <div class="bookmark-item">
                  <input
                    type="text"
                    value={saveViewName}
                    placeholder={t("Bookmark name")}
                    ref={(e) => {
                      e?.focus();
                    }}
                    onInput={(e) =>
                      setSaveViewName((e.target as HTMLInputElement).value)
                    }
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        saveView(saveViewName);
                      } else if (e.key === "Escape") {
                        setShowSaveDialog(false);
                        setSaveViewName("");
                      }
                    }}
                  />
                  <button type="button" onClick={() => saveView(saveViewName)}>
                    {t("Save")}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowSaveDialog(false);
                      setSaveViewName("");
                    }}
                  >
                    {t("Cancel")}
                  </button>
                </div>
              ) : (
                <div class="bookmark-item">
                  <button
                    type="button"
                    class="add"
                    onClick={() => setShowSaveDialog(true)}
                  >
                    {t("+ New bookmark")}
                  </button>
                </div>
              )}
            </div>
          </details>
          <details class="query-details">
            <summary>{t("Sites ({selected} of {total})", {
              selected: formats.value.number.format(selectedSiteIDs.length),
              total: formats.value.number.format(allSites.length),
            })}</summary>
            <div class="site-selector-controls">
              <button type="button" onClick={selectAllSites}>{t("All")}</button>
              <button type="button" onClick={selectNoSites}>{t("None")}</button>
            </div>
            <div class="site-checkboxes">
              {allSites.map((s) => {
                const id = s.id ?? 0;
                return (
                  <label key={id}>
                    <input
                      type="checkbox"
                      checked={selectedSiteIDs.includes(id)}
                      onChange={() => toggleSite(id)}
                    />{" "}
                    #{id}: {s.name || t("unnamed")}
                  </label>
                );
              })}
            </div>
          </details>
          <div class="query-row">
            <span class="query-label">{t("Range")}</span>
            <select
              aria-label={t("Range")}
              value={timeRange}
              onChange={(e) => {
                const value = (e.target as HTMLSelectElement).value;
                if (value === "custom" && !customStart && !customEnd) {
                  const today = new Date().toISOString().split("T")[0];
                  setCustomStart(today);
                  setCustomEnd(today);
                }
                setTimeRange(value);
              }}
            >
              {TIME_RANGES.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label()}
                </option>
              ))}
            </select>
            {timeRange === "custom" && (
              <>
                <input
                  type="date"
                  aria-label={t("Start date")}
                  value={customStart}
                  onChange={(e) =>
                    setCustomStart((e.target as HTMLInputElement).value)
                  }
                />
                <span>{t("to")}</span>
                <input
                  type="date"
                  aria-label={t("End date")}
                  value={customEnd}
                  onChange={(e) =>
                    setCustomEnd((e.target as HTMLInputElement).value)
                  }
                />
              </>
            )}
          </div>
          <div class="query-row">
            <span class="query-label">{t("Granularity")}</span>
            <select
              aria-label={t("Granularity")}
              value={granularity}
              onChange={(e) =>
                setGranularity((e.target as HTMLSelectElement).value)
              }
            >
              {GRANULARITIES.map((g) => (
                <option key={g.value} value={g.value}>
                  {g.label()}
                </option>
              ))}
            </select>
          </div>
          <div class="query-row">
            <span class="query-label">{t("Metric")}</span>
            <select
              aria-label={t("Metric")}
              value={metric}
              onChange={(e) => setMetric((e.target as HTMLSelectElement).value)}
            >
              <option value="hits">{t("Hits (request count)")}</option>
              <option value="bytes">{t("Bytes (response size)")}</option>
            </select>
          </div>
          <div class="query-row">
            <span class="query-label">{t("Limit")}</span>
            <input
              type="number"
              aria-label={t("Limit")}
              value={limit}
              min={1}
              max={10000}
              class="limit-input"
              onInput={(e) =>
                setLimit(Number((e.target as HTMLInputElement).value) || 100)
              }
            />
          </div>
          <div class="query-row">
            <span class="query-label">{t("Skip below")}</span>
            <input
              type="number"
              aria-label={t("Skip below")}
              value={minCount}
              min={0}
              class="limit-input"
              onInput={(e) =>
                setMinCount(Number((e.target as HTMLInputElement).value) || 0)
              }
            />
          </div>
          <div class="query-row query-row-top">
            <span class="query-label">{t("Filters")}</span>
            <div class="filters-container">
              {filters.length === 0 ? (
                <em>{t("None")}</em>
              ) : (
                <div class="filters-list">
                  {filters.map((filter, idx) => (
                    <FilterRow
                      key={idx}
                      idx={idx}
                      filter={filter}
                      filters={filters}
                      onUpdate={updateFilter}
                      onRemove={removeFilter}
                      siteIDs={selectedSiteIDs}
                      timeRange={getTimeRangeDates()}
                      siteNames={siteNames}
                    />
                  ))}
                </div>
              )}
              <button type="button" class="add" onClick={addFilter}>
                {t("+ Add filter")}
              </button>
            </div>
          </div>
          <div class="query-row">
            <span class="query-label">{t("Group by")}</span>
            <div class="group-by-options">
              {GROUP_BY_COLUMNS.map((col) => (
                <label key={col.value}>
                  <input
                    type="checkbox"
                    checked={groupBy.includes(col.value)}
                    onChange={(e) => {
                      if ((e.target as HTMLInputElement).checked) {
                        setGroupBy([...groupBy, col.value]);
                      } else {
                        setGroupBy(groupBy.filter((c) => c !== col.value));
                      }
                    }}
                  />{" "}
                  {col.label()}
                </label>
              ))}
            </div>
          </div>
          {groupBy.length > 1 && (
            <div class="query-row">
              <span class="query-label">{t("Groups order")}</span>
              {groupBy.map((col, idx) => (
                <span key={col} class="order-item">
                  {idx > 0 && (
                    <button
                      type="button"
                      class="order-btn"
                      aria-label={t("Move {column} left", { column: columnLabel(col) })}
                      onClick={() => {
                        const newOrder = [...groupBy];
                        [newOrder[idx - 1], newOrder[idx]] = [
                          newOrder[idx],
                          newOrder[idx - 1],
                        ];
                        setGroupBy(newOrder);
                      }}
                    >
                      ↔
                    </button>
                  )}
                  <span class="order-tag">
                    {columnLabel(col)}
                  </span>
                </span>
              ))}
            </div>
          )}
          <div class="run-query-row">
            <button type="submit" class="run-query">
              <span class="icon">▶</span>{t("Run query")}
            </button>
            {result && result.data.buckets.length >= limit && (
              <span class="limit-warning">
                {t("Limit of {limit} reached", { limit: formats.value.number.format(limit) })}
              </span>
            )}
          </div>
        </form>
      </section>

      {result && (
        <section class="analytics-results">
          <div class="analytics-results-actions">
            <div class="tabs">
              <button
                type="button"
                class={viewMode === "chart" ? "active" : ""}
                onClick={() => setViewMode("chart")}
              >
                <span class="icon">📊</span>{t("Chart")}
              </button>
              <button
                type="button"
                class={viewMode === "table" ? "active" : ""}
                onClick={() => setViewMode("table")}
              >
                <span class="icon">📋</span>{t("Table")}
              </button>
            </div>
            {viewMode === "table" && (
              <button
                class="download-csv"
                onClick={() => downloadCSV(result)}
              >
                {t("Download CSV")}
              </button>
            )}
          </div>
          {viewMode === "chart" ? (
            <AnalyticsChart
              result={result}
              stacked={stacked}
              setStacked={setStacked}
              siteNames={siteNames}
            />
          ) : (
            <AnalyticsTable result={result} siteNames={siteNames} />
          )}
        </section>
      )}
    </>
  );
}

export function Analytics() {
  const accountResource = useAccount().account;
  const account = resourceResult(accountResource);
  const [revision, reload] = useState(0);
  const sites = resourceResult(useResource(account.data ? accountResource?.key : undefined, async (signal): Promise<{ id: number; name: string }[]> =>
    (await request("/api/web/analytics/sites", { signal })).json()
  ));
  const endpoint = "/api/web/account/analytics/views";
  const saved = resourceResult(useResource(account.data ? String(revision) : undefined, async signal => {
    const raw = decoder.decode(new Uint8Array(await (await request(endpoint, { signal })).arrayBuffer()));
    const result = new Map<string, AnalyticsView>();
    for (const [name, value] of raw as Map<string, Map<number, unknown>>) {
      result.set(name, {name, range:value.get(2), granularity:value.get(3), groupBy:value.get(4), filters:value.get(5),
        limit:value.get(6), stacked:value.get(7), sortByCount:value.get(8), siteIDs:value.get(9)} as AnalyticsView);
    }
    return result;
  }));
  // Keep the chart mounted while a saved-view change reloads its menu.
  const entries = useRef(new Map<string, AnalyticsView>());
  if (saved.data) entries.current = saved.data;
  else if (!account.data || saved.error) entries.current = new Map();
  const change = async (name: string, view?: Map<number, unknown>) => {
    await request(endpoint + "/" + encodeURIComponent(name), {method: view ? "PUT" : "DELETE",
      body: view ? encoder.encode(view) as BodyInit : undefined});
    reload(n => n + 1);
  };
  const error = account.error || sites.error || saved.error;
  return <Layout>{error && <p role="alert">{errorMessage(error)}</p>}
    {account.data === null ? <p><a href="/admin">{t("Sign in to view analytics")}</a></p> : sites.data?.length ?
      <AnalyticsBody allSites={sites.data} views={{entries:entries.current,change}} /> : <p>{sites.data ? t("No sites available.") : t("Loading…")}</p>}
  </Layout>;
}
