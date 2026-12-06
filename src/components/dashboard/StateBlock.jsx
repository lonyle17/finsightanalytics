import { AlertCircle, Inbox, Loader2, RefreshCw } from "lucide-react";

export function LoadingState({ label = "Loading…", rows = 3 }) {
  return (
    <div className="space-y-4" role="status" aria-label={label}>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={index} className="h-28 animate-pulse rounded-2xl border border-slate-800 bg-slate-900/60" />
        ))}
      </div>
      {Array.from({ length: rows }).map((_, index) => (
        <div key={index} className="h-52 animate-pulse rounded-2xl border border-slate-800 bg-slate-900/60" />
      ))}
      <span className="sr-only">{label}</span>
    </div>
  );
}

export function ErrorState({ error, onRetry, label = "This view could not be loaded." }) {
  const detail = error?.message && !error.message.includes("<") ? error.message : null;
  return (
    <div className="rounded-2xl border border-rose-900/60 bg-rose-950/20 p-8 text-center">
      <AlertCircle className="mx-auto h-8 w-8 text-rose-400" aria-hidden="true" />
      <h3 className="mt-3 font-heading text-lg font-semibold text-white">{label}</h3>
      <p className="mx-auto mt-2 max-w-lg text-sm text-slate-400">
        The dashboard data is temporarily unavailable. Try again in a moment.
      </p>
      {detail ? <p className="mt-2 text-xs text-slate-500">{detail}</p> : null}
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="mt-5 inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-500"
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" /> Retry
        </button>
      ) : null}
    </div>
  );
}

export function EmptyState({ label = "No data for this view yet." }) {
  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900/40 p-10 text-center">
      <Inbox className="mx-auto h-8 w-8 text-slate-600" aria-hidden="true" />
      <p className="mt-3 text-sm text-slate-400">{label}</p>
    </div>
  );
}

export function InlineLoading({ label = "Loading…" }) {
  return (
    <div className="flex items-center gap-2 text-sm text-slate-400" role="status">
      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
      {label}
    </div>
  );
}
