import { useEffect, useRef, useState } from "react";
import { Minimize2, X } from "lucide-react";

export interface ContextBreakdown {
  system_tokens: number;
  conversation_tokens: number;
  tool_tokens: number;
  masked_saved_tokens: number;
}

interface OceanContextGaugeProps {
  tokensEst: number;
  limitTokens: number;
  messageCount?: number;
  breakdown?: ContextBreakdown;
  onCompact: () => void;
}

function formatTokens(n: number): string {
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`;
  return String(n);
}

/**
 * Poseidon-themed liquid ocean gauge showing context window depth.
 * Clicking opens a detailed breakdown popover with an explicit Compact button.
 */
export function OceanContextGauge({
  tokensEst,
  limitTokens,
  messageCount = 0,
  breakdown,
  onCompact,
}: OceanContextGaugeProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("mousedown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const safeLimit = Math.max(1000, limitTokens || 32000);
  const rawPct = Math.round((Math.max(0, tokensEst) / safeLimit) * 100);
  const clampedPct = Math.max(0, Math.min(100, rawPct));
  const visualHeight = clampedPct === 0 ? 18 : Math.max(20, Math.min(100, clampedPct));

  const isCritical = clampedPct >= 88;
  const isWarm = clampedPct >= 70 && !isCritical;

  const backWaveColor = isCritical
    ? "#9f1239"
    : isWarm
      ? "#b45309"
      : "#0369a1";
  const frontWaveColor = isCritical
    ? "#fb7185"
    : isWarm
      ? "#fbbf24"
      : "#22d3ee";
  const textTone = isCritical
    ? "text-rose-300"
    : isWarm
      ? "text-amber-300"
      : "text-cyan-300";

  const sysTok = breakdown?.system_tokens ?? 0;
  const convTok = breakdown?.conversation_tokens ?? tokensEst;
  const toolTok = breakdown?.tool_tokens ?? 0;
  const maskedSaved = breakdown?.masked_saved_tokens ?? 0;

  const sysWidth = Math.min(100, (sysTok / safeLimit) * 100);
  const convWidth = Math.min(100 - sysWidth, (convTok / safeLimit) * 100);
  const toolWidth = Math.min(100 - sysWidth - convWidth, (toolTok / safeLimit) * 100);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={`Context window ${clampedPct}% — inspect usage`}
        title={`Context window: ${formatTokens(tokensEst)} / ${formatTokens(safeLimit)} tokens (${clampedPct}%)`}
        className={`flex h-8 items-center gap-2 rounded-lg border px-2.5 text-xs transition ${
          open
            ? "border-cyan-400/45 bg-[#12161E]"
            : "border-white/[0.08] bg-[#09090B] hover:border-cyan-400/35"
        }`}
      >
        {/* Obsidian Ocean Orb */}
        <span className="relative h-5 w-5 overflow-hidden rounded-full border border-white/[0.16] bg-[#06090F] shadow-inner">
          <span
            className="absolute inset-x-0 bottom-0 transition-all duration-700 ease-out"
            style={{ height: `${visualHeight}%` }}
          >
            <svg
              viewBox="0 0 64 24"
              preserveAspectRatio="none"
              className="animate-ocean-wave-slow absolute -top-[4px] left-0 h-[10px] w-[200%] opacity-65"
            >
              <path
                d="M0 10 Q 8 4, 16 10 T 32 10 T 48 10 T 64 10 L 64 24 L 0 24 Z"
                fill={backWaveColor}
              />
            </svg>
            <svg
              viewBox="0 0 64 24"
              preserveAspectRatio="none"
              className="animate-ocean-wave absolute -top-[3px] left-0 h-[10px] w-[200%] opacity-95"
            >
              <path
                d="M0 10 Q 8 15, 16 10 T 32 10 T 48 10 T 64 10 L 64 24 L 0 24 Z"
                fill={frontWaveColor}
              />
            </svg>
            <span
              className="absolute inset-x-0 bottom-0 top-[4px]"
              style={{
                background: `linear-gradient(180deg, ${frontWaveColor}cc 0%, ${backWaveColor}ee 100%)`,
              }}
            />
          </span>
        </span>

        <span className={`font-mono text-[11.5px] font-medium ${textTone}`}>
          {clampedPct}%
        </span>
      </button>

      {/* Context Window Usage Popover */}
      {open && (
        <div className="absolute bottom-full right-0 z-40 mb-2 w-72 rounded-xl border border-white/[0.11] bg-[#111115] p-3.5 text-xs shadow-2xl">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-zinc-100">Context Window</span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close context popover"
              className="rounded p-0.5 text-zinc-500 hover:bg-white/[0.06] hover:text-zinc-200"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Ocean Depth Progress Bar */}
          <div className="mt-2.5 flex items-baseline justify-between font-mono text-[11px]">
            <span className={textTone}>
              {formatTokens(tokensEst)} / {formatTokens(safeLimit)} tok
            </span>
            <span className="text-zinc-500">{clampedPct}% full</span>
          </div>

          <div className="mt-1.5 flex h-2.5 w-full overflow-hidden rounded-full border border-white/[0.07] bg-[#09090B]">
            {sysWidth > 0 && (
              <div
                style={{ width: `${sysWidth}%` }}
                className="bg-sky-600/90"
                title={`System & Memory: ${formatTokens(sysTok)}`}
              />
            )}
            {convWidth > 0 && (
              <div
                style={{ width: `${convWidth}%` }}
                className="bg-cyan-400/90"
                title={`Conversation: ${formatTokens(convTok)}`}
              />
            )}
            {toolWidth > 0 && (
              <div
                style={{ width: `${toolWidth}%` }}
                className="bg-amber-400/90"
                title={`Tool Outputs: ${formatTokens(toolTok)}`}
              />
            )}
          </div>

          {/* Usage Breakdown Rows */}
          <div className="mt-3 space-y-1.5 border-t border-white/[0.06] pt-2.5 text-[11px]">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-zinc-400">
                <span className="h-2 w-2 rounded-full bg-sky-500" />
                System &amp; Memory
              </span>
              <span className="font-mono text-zinc-300">{formatTokens(sysTok)}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-zinc-400">
                <span className="h-2 w-2 rounded-full bg-cyan-400" />
                Conversation ({messageCount} msgs)
              </span>
              <span className="font-mono text-zinc-300">{formatTokens(convTok)}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-zinc-400">
                <span className="h-2 w-2 rounded-full bg-amber-400" />
                Tool Outputs
              </span>
              <span className="font-mono text-zinc-300">{formatTokens(toolTok)}</span>
            </div>
            {maskedSaved > 0 && (
              <div className="flex items-center justify-between text-emerald-400/90">
                <span>Saved by Compact</span>
                <span className="font-mono">~{formatTokens(maskedSaved)}</span>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              onCompact();
              setOpen(false);
            }}
            className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-lg border border-cyan-500/30 bg-cyan-500/12 px-3 py-1.5 text-xs font-medium text-cyan-200 transition hover:bg-cyan-500/20"
          >
            <Minimize2 className="h-3.5 w-3.5" />
            <span>Compact Context</span>
          </button>
        </div>
      )}
    </div>
  );
}
