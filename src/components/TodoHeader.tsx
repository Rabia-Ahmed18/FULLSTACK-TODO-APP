/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { Plus, Tag, Trash2 } from "lucide-react";
import { Category } from "../types";

interface TodoHeaderProps {
  categories: Category[];
  selectedCategory: string | null;
  onSelectCategory: (categoryId: string | null) => void;
  onOpenCategoryModal: () => void;
  onDeleteCategory: (categoryId: string) => Promise<void>;
}

export default function TodoHeader({
  categories,
  selectedCategory,
  onSelectCategory,
  onOpenCategoryModal,
  onDeleteCategory,
}: TodoHeaderProps) {
  return (
    <div
      id="category-toolbar-container"
      className="px-6 py-3 flex items-center justify-between border-b bg-slate-50 border-slate-200/60 dark:bg-sophisticated-inner dark:border-sophisticated-border transition-colors duration-300"
    >
      {/* Category Selection Filter Pills */}
      <div className="flex items-center gap-1.5 overflow-x-auto max-w-[70%] sm:max-w-[75%] no-scrollbar py-1" id="category-scroller">
        {/* All / Default switch */}
        <button
          id="btn-category-all"
          onClick={() => onSelectCategory(null)}
          className={`px-3 py-1 text-xs font-semibold transition-all duration-250 cursor-pointer rounded-md ${
            selectedCategory === null
              ? "text-indigo-600 bg-indigo-50/50 border border-indigo-100 dark:text-sophisticated-accent dark:bg-transparent dark:border-b dark:border-sophisticated-accent pb-1 rounded-none border-t-0 border-x-0"
              : "text-slate-550 hover:text-slate-900 border border-transparent dark:text-sophisticated-muted dark:hover:text-white"
          }`}
        >
          All Categories
        </button>

        {/* Dynamic Items */}
        {categories.map((cat) => {
          const isSelected = selectedCategory === cat.id;
          const isSystem = cat.userId === "system";

          return (
            <div key={cat.id} className="relative group/tag flex items-center shrink-0">
              <button
                id={`btn-category-${cat.id}`}
                onClick={() => onSelectCategory(cat.id)}
                className={`flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded-md transition-all duration-250 cursor-pointer ${
                  isSelected
                    ? "text-indigo-600 bg-indigo-50/50 border border-indigo-100 dark:text-sophisticated-accent dark:bg-transparent dark:border-b dark:border-sophisticated-accent pb-1 rounded-none border-t-0 border-x-0"
                    : "text-slate-550 hover:text-slate-900 border border-transparent dark:text-sophisticated-muted dark:hover:text-white"
                }`}
              >
                <span
                  className="h-1.5 w-1.5 rounded-full"
                  style={{ backgroundColor: cat.color }}
                />
                <span>{cat.name}</span>
              </button>

              {/* Tag Delete button (never delete system ones) */}
              {!isSystem && (
                <button
                  id={`btn-delete-cat-${cat.id}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (confirm(`Do you want to delete category "${cat.name}"? Existing tasks will remain but lose this category tag.`)) {
                      onDeleteCategory(cat.id);
                    }
                  }}
                  className="ml-1 opacity-0 group-hover/tag:opacity-100 flex items-center justify-center rounded-full text-slate-400 hover:text-rose-500 hover:bg-slate-100/80 dark:hover:bg-slate-800 transition-all h-4.5 w-4.5"
                  title="Delete Category"
                >
                  <Trash2 className="h-2.5 w-2.5" />
                </button>
              )}
            </div>
          );
        })}
      </div>

      {/* New Category Trigger */}
      <button
        id="btn-create-category-trigger"
        onClick={onOpenCategoryModal}
        className="flex items-center gap-1 text-[11px] font-bold text-indigo-600 hover:text-indigo-500 dark:text-sophisticated-accent dark:hover:text-sophisticated-accent-hover tracking-wider uppercase"
      >
        <Plus className="h-3.5 w-3.5" />
        <span className="hidden sm:inline">Add Tag</span>
      </button>
    </div>
  );
}
