/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { Trash2, Filter } from "lucide-react";
import { TodoFilter } from "../types";

interface TodoFiltersProps {
  activeCount: number;
  completedCount: number;
  filter: TodoFilter;
  onFilterChange: (filter: TodoFilter) => void;
  onClearCompleted: () => Promise<void>;
}

export default function TodoFilters({
  activeCount,
  completedCount,
  filter,
  onFilterChange,
  onClearCompleted,
}: TodoFiltersProps) {
  return (
    <div
      id="todo-filters-container"
      className="flex flex-col sm:flex-row items-center justify-between gap-3 rounded-2xl border border-slate-200/60 bg-slate-50 p-4 dark:border-slate-800/80 dark:bg-slate-900/40"
    >
      {/* Remaining Tasks Count */}
      <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 font-mono" id="tasks-remaining-badge">
        {activeCount === 0
          ? "No remaining tasks"
          : activeCount === 1
          ? "1 task left"
          : `${activeCount} tasks left`}
      </span>

      {/* Filter Options */}
      <div className="flex rounded-xl bg-slate-100 p-1 dark:bg-slate-800" id="filter-switches-panel">
        {(["all", "active", "completed"] as TodoFilter[]).map((f) => (
          <button
            key={f}
            id={`btn-filter-${f}`}
            onClick={() => onFilterChange(f)}
            className={`rounded-lg px-3 py-1.5 text-xs font-bold capitalize transition-all ${
              filter === f
                ? "bg-slate-900 text-white dark:bg-slate-700 dark:text-white shadow-xs"
                : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
            }`}
          >
            {f}
          </button>
        ))}
      </div>

      {/* Clear Completed Tasks Trigger */}
      {completedCount > 0 && (
        <button
          id="btn-clear-completed"
          type="button"
          onClick={() => {
            if (confirm("Are you sure you want to delete all completed tasks?")) {
              onClearCompleted();
            }
          }}
          className="flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold text-slate-500 hover:bg-red-50 hover:text-red-650 dark:text-slate-400 dark:hover:bg-red-950/20 dark:hover:text-red-400 transition-colors"
        >
          <Trash2 className="h-3.5 w-3.5" />
          Clear Completed
        </button>
      )}
    </div>
  );
}
