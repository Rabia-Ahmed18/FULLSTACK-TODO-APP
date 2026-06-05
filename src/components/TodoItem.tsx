/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect } from "react";
import { GripVertical, Trash2, Edit2, Check, X, Calendar } from "lucide-react";
import { motion } from "motion/react";
import { Todo, Category, Priority } from "../types";

interface TodoItemProps {
  key?: any;
  todo: Todo;
  index: number;
  categories: Category[];
  draggedIndex: number | null;
  onToggleComplete: (id: string, completed: boolean) => any;
  onDeleteTodo: (id: string) => any;
  onUpdateTitle: (id: string, newTitle: string) => any;
  onUpdatePriority: (id: string, priority: Priority) => any;
  // Drag and Drop callbacks
  onDragStart: (e: React.DragEvent<any>, index: number) => void;
  onDragOver: (e: React.DragEvent<any>, index: number) => void;
  onDragEnd: () => any;
}

export default function TodoItem({
  todo,
  index,
  categories,
  draggedIndex,
  onToggleComplete,
  onDeleteTodo,
  onUpdateTitle,
  onUpdatePriority,
  onDragStart,
  onDragOver,
  onDragEnd,
}: TodoItemProps): any {
  const [isEditing, setIsEditing] = useState<boolean>(false);
  const [editTitle, setEditTitle] = useState<string>(todo.title);
  const [editingPriority, setEditingPriority] = useState<boolean>(false);
  const editInputRef = useRef<HTMLInputElement>(null);

  const matchedCategory = categories.find((c) => c.id === todo.categoryId);

  // Focus inline editor on mount
  useEffect(() => {
    if (isEditing && editInputRef.current) {
      editInputRef.current.focus();
      editInputRef.current.select();
    }
  }, [isEditing]);

  const handleSaveTitle = async () => {
    const cleanTitle = editTitle.trim();
    if (cleanTitle && cleanTitle !== todo.title) {
      try {
        await onUpdateTitle(todo.id, cleanTitle);
      } catch (err) {
        setEditTitle(todo.title); // rollback on error
      }
    } else {
      setEditTitle(todo.title);
    }
    setIsEditing(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") handleSaveTitle();
    if (e.key === "Escape") {
      setEditTitle(todo.title);
      setIsEditing(false);
    }
  };

  // Get color accents based on priority
  const getPriorityBadgeStyles = (p: Priority) => {
    switch (p) {
      case "high":
        return "bg-rose-50 text-rose-700 dark:bg-rose-950/20 dark:text-rose-400 border-rose-200/50 dark:border-rose-900/30";
      case "medium":
        return "bg-amber-50 text-amber-700 dark:bg-amber-950/20 dark:text-amber-400 border-amber-200/50 dark:border-amber-900/30";
      case "low":
      default:
        return "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/20 dark:text-emerald-400 border-emerald-200/50 dark:border-emerald-900/30";
    }
  };

  const formattedDate = new Date(todo.createdAt).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });

  const isCurrentDragged = draggedIndex === index;

  return (
    <motion.div
      id={`todo-card-${todo.id}`}
      layoutId={`card-${todo.id}`}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: isCurrentDragged ? 0.4 : 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.95 }}
      transition={{ duration: 0.2 }}
      draggable
      onDragStart={(e) => onDragStart(e, index)}
      onDragOver={(e) => onDragOver(e, index)}
      onDragEnd={onDragEnd}
      className={`group flex items-center justify-between gap-3 rounded-xl border border-slate-200/60 bg-white p-4 shadow-xs hover:bg-slate-50/50 dark:border-sophisticated-border dark:bg-sophisticated-card dark:hover:bg-[#1c1c1f] transition-all ${
        isCurrentDragged ? "cursor-grabbing border-indigo-400 ring-2 ring-indigo-500/10 dark:border-sophisticated-accent" : ""
      }`}
    >
      {/* Left controls side */}
      <div className="flex flex-1 items-center gap-3.5 min-w-0">
        {/* Grip Drag Handle */}
        <div
          id={`drag-handle-${todo.id}`}
          className="cursor-grab p-0.5 text-slate-300 hover:text-slate-500 active:cursor-grabbing dark:text-[#3F3F46] dark:hover:text-sophisticated-accent"
          title="Drag to Reorder"
        >
          <GripVertical className="h-4.5 w-4.5" />
        </div>

        {/* Square-to-Circle Custom Checkbox */}
        <button
          id={`btn-todo-checkbox-${todo.id}`}
          type="button"
          onClick={() => onToggleComplete(todo.id, !todo.completed)}
          className={`flex h-5 w-5 shrink-0 items-center justify-center transition-all duration-250 cursor-pointer ${
            todo.completed
              ? "rounded-full bg-indigo-600 text-white dark:bg-sophisticated-accent dark:text-sophisticated-bg scale-105"
              : "rounded border border-slate-300 hover:border-indigo-500 hover:bg-indigo-50/20 dark:border-[#3F3F46] dark:hover:border-sophisticated-accent dark:hover:bg-transparent"
          }`}
        >
          {todo.completed && <Check className="h-3.5 w-3.5 stroke-[3.5px]" />}
        </button>

        {/* Title and Badge Container */}
        <div className="flex-1 min-w-0 space-y-1">
          {isEditing ? (
            <input
              ref={editInputRef}
              id={`input-editing-title-${todo.id}`}
              type="text"
              maxLength={100}
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
              onBlur={handleSaveTitle}
              onKeyDown={handleKeyDown}
              className="w-full bg-slate-50 dark:bg-sophisticated-inner text-sm font-medium border border-indigo-400 dark:border-sophisticated-accent outline-none rounded-lg px-2.5 py-1 text-slate-800 dark:text-white"
            />
          ) : (
            <span
              id={`todo-title-${todo.id}`}
              onDoubleClick={() => setIsEditing(true)}
              className={`block text-sm font-medium truncate select-none leading-relaxed transition-all ${
                todo.completed
                  ? "text-slate-400 line-through decoration-slate-400/80 dark:text-[#52525B]"
                  : "text-slate-800 dark:text-slate-200 cursor-pointer"
              }`}
              title="Double click to edit title"
            >
              {todo.title}
            </span>
          )}

          {/* Subtags Row (Date, Class/Category tags, Priority tag) */}
          <div className="flex flex-wrap items-center gap-1.5 min-w-0 pt-0.5 text-[10px]">
            {/* Formatted Date */}
            <span className="flex items-center gap-1 text-slate-400 dark:text-sophisticated-muted font-mono tracking-tight font-semibold bg-slate-50 dark:bg-sophisticated-inner border border-slate-100 dark:border-sophisticated-border rounded-md px-1.5 py-0.5">
              <Calendar className="h-2.5 w-2.5" />
              {formattedDate}
            </span>

            {/* Custom Category Tag */}
            {matchedCategory && (
              <span
                className="inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 font-semibold transition-all text-slate-650 border-slate-200/50 dark:text-sophisticated-gray dark:border-sophisticated-border bg-slate-100/30 dark:bg-[#27272A]/40"
                style={{ borderLeftColor: matchedCategory.color, borderLeftWidth: "3px" }}
              >
                {matchedCategory.name}
              </span>
            )}

            {/* Priority Status Badge */}
            <div className="relative">
              <button
                id={`btn-todo-priority-badge-${todo.id}`}
                onClick={() => setEditingPriority(!editingPriority)}
                className={`inline-flex items-center rounded-md border px-1.5 py-0.5 capitalize font-semibold transition-all hover:scale-103 active:scale-97 cursor-pointer ${getPriorityBadgeStyles(
                  todo.priority
                )}`}
              >
                {todo.priority}
              </button>

              {/* Priority Quick Switch Menu */}
              {editingPriority && (
                <>
                  <div
                    className="fixed inset-0 z-30"
                    onClick={() => setEditingPriority(false)}
                  />
                  <div className="absolute left-0 bottom-full mb-1.5 z-40 flex flex-col gap-1 rounded-lg border border-slate-200 p-1 shadow-lg bg-white dark:bg-sophisticated-inner dark:border-sophisticated-border w-24">
                    {(["low", "medium", "high"] as Priority[]).map((p) => (
                      <button
                        key={p}
                        id={`btn-patch-priority-${todo.id}-${p}`}
                        type="button"
                        onClick={async (e) => {
                          e.stopPropagation();
                          setEditingPriority(false);
                          if (p !== todo.priority) {
                            await onUpdatePriority(todo.id, p);
                          }
                        }}
                        className={`rounded-md px-2 py-1 text-left text-xs font-bold capitalize hover:bg-slate-100 dark:hover:bg-sophisticated-card cursor-pointer ${
                          todo.priority === p ? "text-indigo-600 dark:text-sophisticated-accent bg-slate-50 dark:bg-sophisticated-border" : "text-slate-600 dark:text-sophisticated-muted"
                        }`}
                      >
                        {p}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Action buttons side */}
      <div className="flex items-center gap-1 opacity-100 sm:opacity-0 group-hover:opacity-100 transition-opacity">
        <button
          id={`btn-edit-todo-${todo.id}`}
          onClick={() => setIsEditing(!isEditing)}
          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:text-sophisticated-muted dark:hover:bg-[#27272A] dark:hover:text-white transition-colors cursor-pointer"
          title="Edit Task"
        >
          <Edit2 className="h-3.5 w-3.5" />
        </button>
        <button
          id={`btn-delete-todo-${todo.id}`}
          onClick={() => onDeleteTodo(todo.id)}
          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:text-sophisticated-muted dark:hover:bg-rose-950/20 dark:hover:text-rose-400 transition-colors cursor-pointer"
          title="Delete Task"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>
    </motion.div>
  );
}
