import { useEffect, useRef, useState } from "react";
import { Download, Loader2, X } from "lucide-react";
import { api } from "../../api.js";
import { buildCsv, csvFilename, downloadBlob, exportErrorMessage } from "../../lib/csv.js";
import { displayCalendarDate, default as DateRangeCalendar } from "./DateRangeCalendar.jsx";
import ColumnSelector from "./ColumnSelector.jsx";

export default function ExportCsvDialog({ dataset, viewLabel, onClose }) {
  const [options, setOptions] = useState(null);
  const [loading, setLoading] = useState(true);
  const [optionsError, setOptionsError] = useState(null);
  const [loadNonce, setLoadNonce] = useState(0);
  const [start, setStart] = useState(null);
  const [end, setEnd] = useState(null);
  const [selected, setSelected] = useState([]);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState(null);
  const [truncated, setTruncated] = useState(false);
  const closeRef = useRef(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setOptionsError(null);
    api.exportOptions(dataset)
      .then((data) => {
        if (!active) return;
        setOptions(data);
        setSelected(data.columns.map((column) => column.key));
        setStart(null);
        setEnd(null);
        setExportError(null);
        setTruncated(false);
      })
      .catch((error) => {
        if (active) setOptionsError(exportErrorMessage(error));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [dataset, loadNonce]);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();

    function handleKeyDown(event) {
      if (event.key === "Escape" && !exporting) onClose();
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [exporting, onClose]);

  const hasDates =
    Boolean(options?.date_field) && (options?.available_dates?.length || 0) > 0;
  const rangeLabel =
    start && end
      ? start === end
        ? displayCalendarDate(start)
        : `${displayCalendarDate(start)} – ${displayCalendarDate(end)}`
      : "All available dates";
  const canDownload =
    Boolean(options) &&
    options.row_count > 0 &&
    selected.length > 0 &&
    !exporting;

  async function handleDownload() {
    if (!canDownload) return;
    setExporting(true);
    setExportError(null);
    setTruncated(false);

    try {
      const data = await api.exportData({
        dataset,
        start,
        end,
        columns: selected,
      });
      if (!data.row_count) {
        setExportError("No rows match the selected filters.");
        return;
      }
      const content = buildCsv(data.columns, data.rows);
      downloadBlob(csvFilename(viewLabel, start, end), content);
      if (data.truncated) {
        setTruncated(true);
      } else {
        onClose();
      }
    } catch (error) {
      setExportError(exportErrorMessage(error));
    } finally {
      setExporting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      onClick={() => {
        if (!exporting) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="export-csv-title"
        className="relative max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-3xl border border-slate-700/80 bg-[#0f172a] p-5 shadow-2xl sm:p-7"
        onClick={(event) => event.stopPropagation()}
      >
        <button
          ref={closeRef}
          type="button"
          onClick={onClose}
          disabled={exporting}
          aria-label="Close CSV export"
          className="absolute right-4 top-4 rounded-full p-1 text-slate-400 transition hover:bg-slate-800 hover:text-white disabled:opacity-40"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>

        <span className="inline-flex rounded-full border border-blue-800/60 bg-blue-950/70 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-widest text-blue-400">
          Analyst export
        </span>
        <h2 id="export-csv-title" className="mt-3 font-heading text-2xl font-black text-white">
          Export {viewLabel} to CSV
        </h2>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-400">
          Export the row-level data behind this view. Choose a date range and the columns you
          need; the date filter applies only to this download.
        </p>

        {loading ? (
          <div className="mt-8 flex items-center justify-center gap-2 py-10 text-sm text-slate-400" role="status">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Loading export options…
          </div>
        ) : optionsError ? (
          <div className="mt-6 rounded-xl border border-rose-900/60 bg-rose-950/20 p-5" role="alert">
            <p className="text-sm text-rose-300">{optionsError}</p>
            <button
              type="button"
              onClick={() => setLoadNonce((value) => value + 1)}
              className="mt-3 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-blue-500"
            >
              Retry
            </button>
          </div>
        ) : options ? (
          <div className="mt-6 space-y-5">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-400">
              <span>{options.label}</span>
              <span>{options.row_count.toLocaleString()} rows available</span>
              {options.date_label ? <span>Date field: {options.date_label}</span> : null}
            </div>
            {options.row_count === 0 ? (
              <p className="rounded-lg border border-slate-800 bg-slate-900/50 p-3 text-xs text-slate-400">
                There are no rows available for this dataset yet.
              </p>
            ) : null}

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              <section>
                <div className="flex items-center justify-between gap-3">
                  <h3 className="text-sm font-semibold text-slate-200">Date range</h3>
                  <button
                    type="button"
                    onClick={() => {
                      setStart(null);
                      setEnd(null);
                    }}
                    className="text-[11px] font-medium text-blue-400 transition hover:text-blue-300"
                  >
                    All dates
                  </button>
                </div>
                <p className="mt-1 text-xs text-slate-500">{rangeLabel}</p>
                <div className="mt-3">
                  {hasDates ? (
                    <DateRangeCalendar
                      availableDates={options.available_dates}
                      start={start}
                      end={end}
                      onRangeChange={(nextStart, nextEnd) => {
                        setStart(nextStart);
                        setEnd(nextEnd);
                      }}
                    />
                  ) : (
                    <p className="rounded-lg border border-slate-800 bg-slate-900/50 p-4 text-xs text-slate-400">
                      No dated rows are available. All rows will be exported.
                    </p>
                  )}
                </div>
                {options.dates_truncated ? (
                  <p className="mt-2 text-[11px] text-amber-400">
                    The available-date list was capped; later dates may not be selectable.
                  </p>
                ) : null}
                <p className="mt-2 text-[11px] text-slate-500">
                  Only dates with data can be selected. The range is inclusive.
                </p>
              </section>

              <section>
                <ColumnSelector
                  columns={options.columns}
                  selected={selected}
                  onChange={setSelected}
                />
                {selected.length === 0 ? (
                  <p className="mt-2 text-xs text-rose-400" role="alert">
                    Select at least one column.
                  </p>
                ) : null}
                <p className="mt-3 text-[11px] text-slate-500">
                  Up to {options.max_rows.toLocaleString()} rows per export.
                </p>
              </section>
            </div>

            {exportError ? (
              <p className="rounded-lg border border-rose-900/60 bg-rose-950/20 p-3 text-xs text-rose-300" role="alert">
                {exportError}
              </p>
            ) : null}

            {truncated ? (
              <p className="rounded-lg border border-amber-900/60 bg-amber-950/20 p-3 text-xs text-amber-300" role="status">
                Export limited to the first {options.max_rows.toLocaleString()} rows. Close this
                dialog when you have saved the file.
              </p>
            ) : null}

            <div className="flex flex-col-reverse gap-2 border-t border-slate-800 pt-4 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={onClose}
                disabled={exporting}
                className="rounded-lg border border-slate-700 px-4 py-2 text-sm font-semibold text-slate-300 transition hover:border-slate-600 hover:text-white disabled:opacity-40"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDownload}
                disabled={!canDownload}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {exporting ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Download className="h-4 w-4" aria-hidden="true" />
                )}
                {exporting ? "Preparing CSV…" : "Download CSV"}
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
