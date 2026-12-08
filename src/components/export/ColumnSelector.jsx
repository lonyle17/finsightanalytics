export default function ColumnSelector({ columns, selected, onChange }) {
  const selectedSet = new Set(selected);

  function toggle(key) {
    const next = selectedSet.has(key)
      ? selected.filter((value) => value !== key)
      : [...selected, key];
    onChange(next);
  }

  return (
    <fieldset className="min-w-0">
      <div className="flex items-center justify-between gap-3">
        <legend className="text-sm font-semibold text-slate-200">Columns</legend>
        <span className="text-[11px] text-slate-500">
          {selected.length} of {columns.length} selected
        </span>
      </div>
      <div className="mt-2 flex gap-2">
        <button
          type="button"
          onClick={() => onChange(columns.map((column) => column.key))}
          className="rounded-md border border-slate-700 px-2 py-1 text-[11px] font-medium text-slate-300 transition hover:border-slate-600 hover:text-white"
        >
          Select all
        </button>
        <button
          type="button"
          onClick={() => onChange([])}
          className="rounded-md border border-slate-700 px-2 py-1 text-[11px] font-medium text-slate-300 transition hover:border-slate-600 hover:text-white"
        >
          Clear
        </button>
      </div>
      <div className="mt-3 grid max-h-[300px] grid-cols-1 gap-1 overflow-y-auto rounded-xl border border-slate-800 bg-slate-900/40 p-2 sm:grid-cols-2">
        {columns.map((column) => (
          <label
            key={column.key}
            className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-xs text-slate-300 transition hover:bg-slate-800/70"
          >
            <input
              type="checkbox"
              checked={selectedSet.has(column.key)}
              onChange={() => toggle(column.key)}
              className="h-3.5 w-3.5 accent-blue-500"
            />
            <span className="truncate">{column.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
