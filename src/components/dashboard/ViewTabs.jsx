import { useEffect } from "react";

export default function ViewTabs({ views, active, onChange }) {
  useEffect(() => {
    const activeTab = document.getElementById(`dashboard-tab-${active}`);
    activeTab?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [active]);

  function handleKeyDown(event) {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    const currentIndex = views.findIndex((view) => view.id === active);
    const offset = event.key === "ArrowRight" ? 1 : -1;
    const nextIndex = (currentIndex + offset + views.length) % views.length;
    const nextId = views[nextIndex].id;
    onChange(nextId);
    requestAnimationFrame(() => {
      document.getElementById(`dashboard-tab-${nextId}`)?.focus();
    });
  }

  return (
    <div
      role="tablist"
      aria-label="Dashboard views"
      onKeyDown={handleKeyDown}
      className="mt-5 flex gap-2 overflow-x-auto pb-1"
    >
      {views.map((view) => {
        const selected = view.id === active;
        return (
          <button
            key={view.id}
            type="button"
            role="tab"
            id={`dashboard-tab-${view.id}`}
            aria-selected={selected}
            aria-controls="dashboard-panel"
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(view.id)}
            className={`shrink-0 rounded-lg border px-4 py-2 text-xs font-semibold transition ${
              selected
                ? "border-blue-500/60 bg-blue-600/20 text-blue-200"
                : "border-slate-800 bg-slate-900/50 text-slate-400 hover:border-slate-700 hover:text-slate-200"
            }`}
          >
            {view.label}
          </button>
        );
      })}
    </div>
  );
}
