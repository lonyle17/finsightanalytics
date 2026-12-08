import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

function monthLabel(monthKey) {
  const [year, month] = monthKey.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function displayCalendarDate(value) {
  if (!value) return "";
  const [year, month, day] = value.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day)).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

export default function DateRangeCalendar({ availableDates, start, end, onRangeChange }) {
  const dates = useMemo(
    () => Array.from(new Set(availableDates || [])).sort(),
    [availableDates],
  );
  const months = useMemo(
    () => Array.from(new Set(dates.map((date) => date.slice(0, 7)))),
    [dates],
  );
  const [month, setMonth] = useState(months[months.length - 1] || "");

  useEffect(() => {
    if (!months.includes(month)) {
      setMonth(months[months.length - 1] || "");
    }
  }, [month, months]);

  if (dates.length === 0) {
    return (
      <p className="rounded-lg border border-slate-800 bg-slate-900/50 p-4 text-xs text-slate-400">
        No dated rows are available. All rows will be exported.
      </p>
    );
  }

  const available = new Set(dates);
  const [year, monthNumber] = month.split("-").map(Number);
  const firstWeekday = new Date(Date.UTC(year, monthNumber - 1, 1)).getUTCDay();
  const daysInMonth = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  const monthIndex = months.indexOf(month);

  const cells = Array.from({ length: firstWeekday }, () => null);
  for (let day = 1; day <= daysInMonth; day += 1) {
    cells.push(`${month}-${String(day).padStart(2, "0")}`);
  }
  while (cells.length % 7 !== 0) cells.push(null);

  function pickDate(date) {
    if (!start || !end) {
      onRangeChange(date, date);
      return;
    }
    if (start === end && date !== start) {
      if (date < start) {
        onRangeChange(date, start);
      } else {
        onRangeChange(start, date);
      }
      return;
    }
    onRangeChange(date, date);
  }

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/40 p-3">
      <div className="flex items-center gap-2">
        <button
          type="button"
          aria-label="Previous available month"
          disabled={monthIndex <= 0}
          onClick={() => setMonth(months[monthIndex - 1])}
          className="rounded-md p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-white disabled:cursor-not-allowed disabled:opacity-30"
        >
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
        </button>
        <select
          aria-label="Available month"
          value={month}
          onChange={(event) => setMonth(event.target.value)}
          className="min-w-0 flex-1 rounded-md border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs font-medium text-slate-200 outline-none focus:border-blue-500"
        >
          {months.map((value) => (
            <option key={value} value={value}>
              {monthLabel(value)}
            </option>
          ))}
        </select>
        <button
          type="button"
          aria-label="Next available month"
          disabled={monthIndex >= months.length - 1}
          onClick={() => setMonth(months[monthIndex + 1])}
          className="rounded-md p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-white disabled:cursor-not-allowed disabled:opacity-30"
        >
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="mt-3 grid grid-cols-7 gap-1 text-center">
        {WEEKDAYS.map((weekday) => (
          <span key={weekday} className="py-1 text-[10px] font-semibold uppercase text-slate-600">
            {weekday}
          </span>
        ))}
        {cells.map((date, index) => {
          if (!date) return <span key={`empty-${index}`} />;
          const enabled = available.has(date);
          const isStart = date === start;
          const isEnd = date === end;
          const inRange = start && end && date >= start && date <= end;
          return (
            <button
              key={date}
              type="button"
              disabled={!enabled}
              aria-label={`${displayCalendarDate(date)}${enabled ? "" : " — no data"}`}
              aria-pressed={isStart || isEnd}
              onClick={() => pickDate(date)}
              title={enabled ? undefined : "No data on this date"}
              className={`mx-auto flex h-8 w-8 items-center justify-center rounded-md text-xs transition ${
                isStart || isEnd
                  ? "bg-blue-600 font-semibold text-white"
                  : inRange
                    ? "bg-blue-600/20 text-blue-200"
                    : enabled
                      ? "text-slate-200 hover:bg-slate-700"
                      : "cursor-not-allowed text-slate-700"
              }`}
            >
              {Number(date.slice(8, 10))}
            </button>
          );
        })}
      </div>
    </div>
  );
}
