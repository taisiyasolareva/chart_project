'use client';

interface SearchBarProps {
  value: string;
  onChange: (v: string) => void;
  onClear: () => void;
  matchCount: number;
  onZoomToResults: () => void;
}

export function SearchBar({
  value,
  onChange,
  onClear,
  matchCount,
  onZoomToResults,
}: SearchBarProps) {
  return (
    <div className="flex items-center gap-2 rounded-lg bg-white/10 px-3 py-2 backdrop-blur">
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Search by name…"
        className="w-48 rounded bg-white/20 px-2 py-1 text-sm text-white placeholder-white/60 focus:outline-none focus:ring-1 focus:ring-pink-500"
      />
      {value.trim() && (
        <>
          <span className="text-xs text-white/70">
            {matchCount} match{matchCount !== 1 ? 'es' : ''}
          </span>
          {matchCount > 0 && (
            <button
              type="button"
              onClick={onZoomToResults}
              className="rounded bg-pink-600/80 px-2 py-1 text-xs font-medium text-white hover:bg-pink-500/80"
            >
              Zoom to results
            </button>
          )}
          <button
            type="button"
            onClick={onClear}
            title="Clear search"
            className="rounded p-1 text-white/70 hover:bg-white/10 hover:text-white"
          >
            ✕
          </button>
        </>
      )}
    </div>
  );
}
