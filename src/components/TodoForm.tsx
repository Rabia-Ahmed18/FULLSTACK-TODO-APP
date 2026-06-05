/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from "react";
import { Plus, Tag, AlertTriangle } from "lucide-react";
import { motion } from "motion/react";
import { Category, Priority } from "../types";

interface TodoFormProps {
  categories: Category[];
  onSubmitTodo: (title: string, priority: Priority, categoryId: string | null) => Promise<void>;
}

export default function TodoForm({ categories, onSubmitTodo }: TodoFormProps) {
  const [title, setTitle] = useState<string>("");
  const [priority, setPriority] = useState<Priority>("medium");
  const [categoryId, setCategoryId] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setError("Please write what needs to be done");
      return;
    }

    if (cleanTitle.length > 100) {
      setError("Task description is too long (max 100 characters)");
      return;
    }

    setLoading(true);
    try {
      await onSubmitTodo(cleanTitle, priority, categoryId || null);
      setTitle(""); // Clear input on success
    } catch (err: any) {
      setError(err?.message || "Failed to add task");
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4" id="todo-form">
      {/* Input Row */}
      <div className="relative flex items-center">
        <input
          id="input-todo-title"
          type="text"
          maxLength={100}
          placeholder="Capture a new engineering task..."
          value={title}
          onChange={(e) => {
            setTitle(e.target.value);
            if (error) setError(null);
          }}
          className="w-full rounded-xl border border-slate-200 bg-slate-50 py-4.5 pl-5 pr-14 text-sm outline-none transition-all placeholder:italic placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white dark:border-sophisticated-border dark:bg-sophisticated-card dark:text-white dark:focus:border-sophisticated-accent dark:focus:bg-sophisticated-card dark:placeholder:text-zinc-600 font-medium"
          disabled={loading}
        />
        <button
          id="btn-submit-todo"
          type="submit"
          disabled={loading}
          className="absolute right-3.5 top-1/2 -translate-y-1/2 flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-md shadow-indigo-600/10 hover:bg-indigo-500 dark:bg-sophisticated-accent dark:text-sophisticated-bg dark:hover:bg-sophisticated-accent-hover transition-all active:scale-95 disabled:opacity-50 cursor-pointer"
          title="Add Task"
        >
          {loading ? (
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-white dark:border-sophisticated-bg border-t-transparent" />
          ) : (
            <Plus className="h-5 w-5 stroke-[2.5]" />
          )}
        </button>
      </div>

      {/* Row containing selectors */}
      <div className="flex flex-col sm:flex-row gap-4">
        {/* Priority Segment Controller */}
        <div className="flex-1">
          <label className="block text-[10px] font-bold uppercase tracking-widest text-slate-450 dark:text-sophisticated-muted mb-1.5">
            TASK PRIORITY
          </label>
          <div className="flex rounded-xl bg-slate-100 p-1 dark:bg-sophisticated-card border dark:border-sophisticated-border">
            {(["low", "medium", "high"] as Priority[]).map((p) => {
              const isActive = priority === p;
              let activeColors = "bg-white text-emerald-600 dark:bg-sophisticated-inner dark:text-emerald-400";
              if (p === "medium") activeColors = "bg-white text-amber-600 dark:bg-sophisticated-inner dark:text-amber-400";
              if (p === "high") activeColors = "bg-white text-rose-600 dark:bg-sophisticated-inner dark:text-rose-450";

              return (
                <button
                  key={p}
                  id={`btn-select-priority-${p}`}
                  type="button"
                  onClick={() => setPriority(p)}
                  className={`flex-1 rounded-lg py-1.5 text-xs font-bold capitalize transition-all cursor-pointer ${
                    isActive
                      ? `${activeColors} shadow-xs border dark:border-sophisticated-border`
                      : "text-slate-500 hover:text-slate-800 dark:text-sophisticated-muted dark:hover:text-white"
                  }`}
                >
                  {p}
                </button>
              );
            })}
          </div>
        </div>

        {/* Category Dropdown Selection */}
        <div className="sm:w-48">
          <label className="block text-[10px] font-bold uppercase tracking-widest text-slate-450 dark:text-sophisticated-muted mb-1.5">
            TAG CATEGORY
          </label>
          <div className="relative">
            <span className="absolute inset-y-0 left-0 flex items-center pl-3.5 text-slate-400 dark:text-sophisticated-muted pointer-events-none">
              <Tag className="h-3.5 w-3.5" />
            </span>
            <select
              id="select-todo-category"
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="w-full appearance-none rounded-xl border border-slate-200 bg-slate-100 dark:bg-sophisticated-card dark:border-sophisticated-border py-2.5 pl-10 pr-6 text-xs font-semibold outline-none transition-all focus:border-indigo-500 dark:text-slate-350 dark:focus:border-sophisticated-accent cursor-pointer"
            >
              <option value="" className="text-slate-500">None</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id} className="dark:bg-sophisticated-card dark:text-white">
                  {cat.name}
                </option>
              ))}
            </select>
            {/* Custom arrow decoration */}
            <span className="absolute inset-y-0 right-0 flex items-center pr-3 text-slate-400 dark:text-sophisticated-muted pointer-events-none text-[8px]">
              ▼
            </span>
          </div>
        </div>
      </div>

      {error && (
        <motion.div
          id="todo-form-error"
          initial={{ opacity: 0, y: -5 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex items-center gap-1.5 text-xs text-rose-500 dark:text-rose-400 font-medium"
        >
          <AlertTriangle className="h-3.5 w-3.5" />
          {error}
        </motion.div>
      )}
    </form>
  );
}
