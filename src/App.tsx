/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from "react";
import { Plus, Check, Loader2, AlertCircle, LogOut, Cloud, Activity, RefreshCw } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { User, Todo, Category, TodoFilter, Priority } from "./types";
import AuthScreen from "./components/AuthScreen";
import TodoHeader from "./components/TodoHeader";
import TodoForm from "./components/TodoForm";
import TodoItem from "./components/TodoItem";
import TodoFilters from "./components/TodoFilters";
import CategoryModal from "./components/CategoryModal";

export default function App() {
  const [token, setToken] = useState<string | null>(localStorage.getItem("token"));
  const [user, setUser] = useState<User | null>(null);
  const [todos, setTodos] = useState<Todo[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  
  const [filter, setFilter] = useState<TodoFilter>("all");
  const [theme, setTheme] = useState<"light" | "dark">(() => {
    const saved = localStorage.getItem("theme");
    if (saved === "light" || saved === "dark") return saved;
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  });
  const [appReady, setAppReady] = useState<boolean>(false);
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [wsConnected, setWsConnected] = useState<boolean>(false);

  // Drag and drop tracking indexes
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);

  const wsRef = useRef<WebSocket | null>(null);

  // 1. Manage Dark Mode Themes
  useEffect(() => {
    const savedTheme = localStorage.getItem("theme") as "light" | "dark" | null;
    const systemPrefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    const initialTheme = savedTheme || (systemPrefersDark ? "dark" : "light");

    setTheme(initialTheme);
    if (initialTheme === "dark") {
      document.documentElement.classList.add("dark");
    } else {
      document.documentElement.classList.remove("dark");
    }
  }, []);

  const handleToggleTheme = () => {
    const nextTheme = theme === "light" ? "dark" : "light";
    setTheme(nextTheme);
    localStorage.setItem("theme", nextTheme);
    if (nextTheme === "dark") {
      document.documentElement.classList.add("dark");
    } else {
      document.documentElement.classList.remove("dark");
    }
  };

  // 2. REST Fetch Helpers
  const apiFetch = async (endpoint: string, method: string = "GET", body: any = null, currentToken: string | null = token) => {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (currentToken) {
      headers["Authorization"] = `Bearer ${currentToken}`;
    }

    const config: RequestInit = { method, headers };
    if (body) {
      config.body = JSON.stringify(body);
    }

    const response = await fetch(endpoint, config);
    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "API Request failed");
    }
    return data;
  };

  const fetchTodos = async (curToken: string) => {
    try {
      const data = await apiFetch("/api/todos", "GET", null, curToken);
      setTodos(data.todos);
    } catch (err: any) {
      setError("Failed to sync tasks");
    }
  };

  const fetchCategories = async (curToken: string) => {
    try {
      const data = await apiFetch("/api/categories", "GET", null, curToken);
      setCategories(data.categories);
    } catch (err: any) {
      setError("Failed to load categories list");
    }
  };

  // 3. User verification on boot
  useEffect(() => {
    const initSession = async () => {
      if (!token) {
        setAppReady(true);
        return;
      }

      try {
        const data = await apiFetch("/api/auth/me", "GET", null, token);
        setUser(data.user);
        await Promise.all([fetchTodos(token), fetchCategories(token)]);
      } catch (err) {
        // Clear expired token session
        handleLogout();
      } finally {
        setAppReady(true);
      }
    };

    initSession();
  }, [token]);

  // 4. WebSocket Setup for Real-time synchronizations
  useEffect(() => {
    if (!token || !user) {
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
      return;
    }

    let isSubscribed = true;
    let reconnectTimeout: NodeJS.Timeout;

    const connectWS = () => {
      if (!isSubscribed) return;

      const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
      const wsUrl = `${protocol}//${window.location.host}`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        setWsConnected(true);
        // Authenticate the websocket channel securely
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: "auth", token }));
        }
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg.type === "sync" && isSubscribed) {
            // Trigger a silent background refetch when updated remotely on separate tab/device
            fetchTodos(token);
            fetchCategories(token);
          }
        } catch (err) {
          console.error("Failed to parse sync notification:", err);
        }
      };

      ws.onclose = () => {
        setWsConnected(false);
        if (isSubscribed) {
          // Attempt automatic reconnects
          reconnectTimeout = setTimeout(connectWS, 4000);
        }
      };

      ws.onerror = () => {
        setWsConnected(false);
        ws.close();
      };
    };

    connectWS();

    return () => {
      isSubscribed = false;
      clearTimeout(reconnectTimeout);
      if (wsRef.current) {
        wsRef.current.close();
      }
    };
  }, [token, user]);

  // 5. Auth Success Handle
  const handleAuthSuccess = (newToken: string, authenticatedUser: User) => {
    localStorage.setItem("token", newToken);
    setToken(newToken);
    setUser(authenticatedUser);
    setError(null);
  };

  const handleLogout = () => {
    localStorage.removeItem("token");
    setToken(null);
    setUser(null);
    setTodos([]);
    setCategories([]);
    setSelectedCategory(null);
    setError(null);
  };

  // 6. Todo CRUD actions (delegated to components)
  const handleAddTodo = async (title: string, priority: Priority, categoryId: string | null) => {
    if (!token) return;
    try {
      const data = await apiFetch("/api/todos", "POST", { title, priority, categoryId });
      setTodos((prev) => [...prev, data.todo].sort((a, b) => a.order - b.order));
    } catch (err: any) {
      setError(err.message);
      throw err;
    }
  };

  const handleToggleComplete = async (todoId: string, completed: boolean) => {
    if (!token) return;
    try {
      // Optimistic visual updates
      setTodos((prev) =>
        prev.map((t) => (t.id === todoId ? { ...t, completed, updatedAt: new Date().toISOString() } : t))
      );
      await apiFetch(`/api/todos/${todoId}`, "PUT", { completed });
    } catch (err: any) {
      setError("Failed to update task completion");
      fetchTodos(token); // Rollback state
    }
  };

  const handleUpdateTitle = async (todoId: string, title: string) => {
    if (!token) return;
    try {
      setTodos((prev) =>
        prev.map((t) => (t.id === todoId ? { ...t, title, updatedAt: new Date().toISOString() } : t))
      );
      await apiFetch(`/api/todos/${todoId}`, "PUT", { title });
    } catch (err: any) {
      setError("Failed to edit task title");
      fetchTodos(token);
    }
  };

  const handleUpdatePriority = async (todoId: string, priority: Priority) => {
    if (!token) return;
    try {
      setTodos((prev) =>
        prev.map((t) => (t.id === todoId ? { ...t, priority, updatedAt: new Date().toISOString() } : t))
      );
      await apiFetch(`/api/todos/${todoId}`, "PUT", { priority });
    } catch (err: any) {
      setError("Failed to edit task priority");
      fetchTodos(token);
    }
  };

  const handleDeleteTodo = async (todoId: string) => {
    if (!token) return;
    try {
      setTodos((prev) => prev.filter((t) => t.id !== todoId));
      await apiFetch(`/api/todos/${todoId}`, "DELETE");
    } catch (err: any) {
      setError("Failed to delete task");
      fetchTodos(token);
    }
  };

  const handleClearCompleted = async () => {
    if (!token) return;
    try {
      setTodos((prev) => prev.filter((t) => !t.completed));
      await apiFetch("/api/todos/clear-completed", "POST");
    } catch (err: any) {
      setError("Failed to clear completed tasks");
      fetchTodos(token);
    }
  };

  // 7. Categories actions
  const handleAddCategory = async (name: string, color: string) => {
    if (!token) return;
    try {
      const data = await apiFetch("/api/categories", "POST", { name, color });
      setCategories((prev) => [...prev, data.category]);
    } catch (err: any) {
      setError(err.message);
      throw err;
    }
  };

  const handleDeleteCategory = async (categoryId: string) => {
    if (!token) return;
    try {
      setCategories((prev) => prev.filter((c) => c.id !== categoryId));
      // Revert filtered select to All if active filter deleted
      if (selectedCategory === categoryId) {
        setSelectedCategory(null);
      }
      await apiFetch(`/api/categories/${categoryId}`, "DELETE");
      // Refetch todos as they might have lose their references
      await fetchTodos(token);
    } catch (err: any) {
      setError("Failed to delete category");
      fetchCategories(token);
    }
  };

  // 8. Fluid Drag and Drop reordering logic (frontend state syncing)
  const handleDragStart = (e: React.DragEvent<any>, index: number) => {
    setDraggedIndex(index);
    e.dataTransfer.effectAllowed = "move";
  };

  const handleDragOver = (e: React.DragEvent<any>, targetIndex: number) => {
    e.preventDefault();
    if (draggedIndex === null || draggedIndex === targetIndex) return;

    // Slide and snap visually within active lists first
    const updated = [...filteredTodos];
    const [draggedItem] = updated.splice(draggedIndex, 1);
    updated.splice(targetIndex, 0, draggedItem);

    // Patch global list matching indices
    const updatedGlobal = [...todos];
    const targetGlobalIndex = todos.findIndex((t) => t.id === filteredTodos[targetIndex].id);
    const dragGlobalIndex = todos.findIndex((t) => t.id === filteredTodos[draggedIndex].id);

    if (dragGlobalIndex !== -1 && targetGlobalIndex !== -1) {
      const [item] = updatedGlobal.splice(dragGlobalIndex, 1);
      updatedGlobal.splice(targetGlobalIndex, 0, item);
      setTodos(updatedGlobal);
    }

    setDraggedIndex(targetIndex);
  };

  const handleDragEnd = async () => {
    if (draggedIndex === null || !token) return;
    setDraggedIndex(null);

    // Save order permanently to database
    const orderIds = todos.map((t) => t.id);
    try {
      const data = await apiFetch("/api/todos/reorder", "POST", { orderIds });
      setTodos(data.todos);
    } catch (err) {
      setError("Failed to sync list order with cloud instance");
      fetchTodos(token); // Fallback
    }
  };

  // 9. Client side filter operations
  const filteredTodos = todos
    .filter((t) => {
      // Step 1: Filter by category tag if selected
      if (selectedCategory !== null && t.categoryId !== selectedCategory) {
        return false;
      }
      // Step 2: Filter by completed switch
      if (filter === "active") return !t.completed;
      if (filter === "completed") return t.completed;
      return true; // "all"
    });

  const activeTodoCount = todos.filter((t) => !t.completed).length;
  const completedTodoCount = todos.length - activeTodoCount;

  if (!appReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 dark:bg-slate-900">
        <div className="text-center space-y-3">
          <Loader2 className="h-10 w-10 animate-spin text-indigo-500 mx-auto" />
          <p className="text-sm font-semibold text-slate-500 dark:text-slate-400">
            Initializing workspace...
          </p>
        </div>
      </div>
    );
  }

  // Router Auth check
  if (!token || !user) {
    return <AuthScreen onAuthSuccess={handleAuthSuccess} />;
  }

  const initials = user.email ? user.email.slice(0, 2).toUpperCase() : "RU";
  const username = user.email ? user.email.split("@")[0] : "Julian";
  const progressPct = todos.length > 0 ? Math.round((completedTodoCount / todos.length) * 100) : 0;

  const ALL_SIDEBAR_FILTERS = [
    { key: "all", label: "All Tasks", count: todos.length },
    { key: "active", label: "Active", count: activeTodoCount },
    { key: "completed", label: "Completed", count: completedTodoCount },
  ];

  return (
    <div 
      id="dashboard-root" 
      className="min-h-screen flex flex-col font-sans transition-colors duration-300 bg-slate-100 text-slate-800 dark:bg-sophisticated-bg dark:text-[#F4F4F5] workspace-grid-bg"
    >
      {/* 1. Header Navigation Bar */}
      <nav 
        id="navbar-workspace" 
        className="relative z-10 h-16 px-4 md:px-8 flex items-center justify-between border-b bg-white border-slate-200/60 dark:bg-[#0c0c0d]/90 dark:backdrop-blur-sm dark:border-sophisticated-border transition-colors duration-300"
      >
        <div className="flex items-center gap-2.5 select-none">
          {/* Professional Precision Viewfinder Logo Icon */}
          <div className="relative flex items-center justify-center w-8.5 h-8.5 rounded-lg bg-slate-950 text-white dark:bg-white dark:text-slate-950 shadow-md">
            <svg className="w-5.5 h-5.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="3" className="fill-current" />
              <path d="M3 7V5a2 2 0 0 1 2-2h2" />
              <path d="M17 3h2a2 2 0 0 1 2 2v2" />
              <path d="M21 17v2a2 2 0 0 1-2 2h-2" />
              <path d="M7 21H5a2 2 0 0 1-2-2v-2" />
            </svg>
          </div>
          <div className="flex flex-col">
            <span className="font-display font-black tracking-widest text-sm uppercase leading-none text-slate-950 dark:text-white">
              DEEP FOCUS
            </span>
            <span className="text-[9px] font-mono font-medium tracking-wider text-slate-500 dark:text-sophisticated-muted uppercase leading-normal">
              Sprint Workspace
            </span>
          </div>
        </div>

        <div className="flex items-center gap-4 sm:gap-6">
          {/* Glowing Synced Cloud indicator */}
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-sophisticated-gray select-none">
            <span 
              className={`w-2.5 h-2.5 rounded-full transition-all duration-500 ${
                wsConnected 
                  ? "bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.7)]" 
                  : "bg-amber-500 shadow-[0_0_8px_rgba(245,158,11,0.7)] animate-pulse"
              }`} 
            />
            <span className="hidden sm:inline">{wsConnected ? "Synced Cloud" : "Offline Stashing"}</span>
          </div>

          <div className="flex items-center gap-2 border-l border-slate-200/85 pl-4 sm:pl-6 dark:border-sophisticated-border">
            {/* Log Out */}
            <button
              id="btn-sign-out"
              onClick={handleLogout}
              className="p-2 text-slate-500 hover:bg-rose-50 hover:text-rose-600 rounded-lg dark:text-sophisticated-gray dark:hover:bg-rose-950/20 dark:hover:text-rose-400 transition-colors cursor-pointer"
              title="Sign Out Workspace"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </nav>

      {/* 2. Main Content Layout Split Dashboard */}
      <main className="relative z-10 flex-1 flex flex-col lg:flex-row gap-6 md:gap-8 p-4 md:p-8 max-w-7xl mx-auto w-full lg:h-[calc(100vh-4rem)] overflow-hidden">
        
        {/* Left Column: Title and Metrics */}
        <aside className="w-full lg:w-64 flex flex-col gap-6 md:gap-8 shrink-0">
          <div>
            <h1 className="text-4xl sm:text-[40px] font-display font-black tracking-tighter uppercase mb-2 leading-none text-slate-900 dark:text-white">
              DEEP FOCUS.
            </h1>
            <p className="text-slate-500 dark:text-sophisticated-muted text-sm leading-relaxed">
              Manage your engineering sprints with pristine accuracy.
            </p>
          </div>

          {/* Interactive Stack Filter Segment */}
          <div className="flex flex-col gap-1.5" id="sidebar-filters-panel">
            {ALL_SIDEBAR_FILTERS.map((f) => {
              const isSelected = filter === f.key;
              return (
                <button
                  key={f.key}
                  id={`btn-sidebar-filter-${f.key}`}
                  onClick={() => setFilter(f.key as TodoFilter)}
                  className={`w-full px-4 py-3 flex justify-between items-center rounded-lg transition-all cursor-pointer ${
                    isSelected
                      ? "bg-white border-l-3 border-indigo-600 text-indigo-700 shadow-sm dark:bg-sophisticated-card dark:border-sophisticated-accent dark:text-white"
                      : "hover:bg-slate-200/40 text-slate-500 dark:text-sophisticated-gray dark:hover:bg-[#161618]"
                  }`}
                >
                  <span className="text-sm font-bold">{f.label}</span>
                  <span className={`text-xs font-mono px-2 py-0.5 rounded font-bold ${
                    isSelected
                      ? "bg-indigo-50 text-indigo-600 dark:bg-[#27272A] dark:text-sophisticated-accent"
                      : "bg-slate-200/50 text-slate-550 dark:bg-[#27272A] dark:text-sophisticated-muted"
                  }`}>
                    {f.count < 10 ? `0${f.count}` : f.count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Graphical Weekly Progress Card */}
          <div className="mt-auto p-5 border border-slate-200/60 dark:border-sophisticated-border rounded-2xl bg-gradient-to-br from-white to-slate-50 dark:from-[#161618] dark:to-transparent shadow-xs">
            <div className="text-[10px] text-slate-400 dark:text-sophisticated-muted uppercase tracking-widest font-bold mb-3">Weekly Progress</div>
            <div className="text-2xl font-serif italic mb-4 text-slate-900 dark:text-white">
              {progressPct}% <span className="text-xs font-sans not-italic text-slate-500 dark:text-sophisticated-muted">optimized</span>
            </div>
            <div className="h-1 bg-slate-200 dark:bg-[#27272A] rounded-full overflow-hidden">
              <motion.div 
                className="h-full bg-indigo-600 dark:bg-sophisticated-accent"
                initial={{ width: 0 }}
                animate={{ width: `${progressPct}%` }}
                transition={{ duration: 0.4 }}
                style={{ boxShadow: progressPct > 0 ? "0 0 6px #A594F9" : "none" }}
              />
            </div>
          </div>
        </aside>

        {/* Right Column: Engineering Task Workspace */}
        <section className="flex-1 flex flex-col gap-5 min-w-0 h-full lg:overflow-hidden">
          {error && (
            <motion.div
              id="global-error-banner"
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              className="flex items-center justify-between rounded-xl bg-rose-50 border border-rose-150 p-4 text-xs font-semibold text-rose-700 dark:bg-rose-950/20 dark:text-rose-450 dark:border-rose-950/40 shrink-0"
            >
              <div className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-500" />
                <span>{error}</span>
              </div>
              <button
                id="btn-close-global-error"
                onClick={() => setError(null)}
                className="text-rose-500 hover:text-rose-700 dark:hover:text-rose-300 font-bold ml-2 shrink-0 p-1 cursor-pointer"
              >
                ✕
              </button>
            </motion.div>
          )}

          {/* Form container */}
          <div className="shrink-0">
            <TodoForm categories={categories} onSubmitTodo={handleAddTodo} />
          </div>

          {/* Draggable Task List Card Container */}
          <div 
            id="todo-workspace-card" 
            className="flex-1 min-h-[350px] bg-white border border-slate-200/60 dark:bg-[#161618] dark:border-sophisticated-border rounded-2xl flex flex-col overflow-hidden shadow-xs lg:overflow-hidden"
          >
            {/* Category selection shelf */}
            <TodoHeader
              categories={categories}
              selectedCategory={selectedCategory}
              onSelectCategory={setSelectedCategory}
              onOpenCategoryModal={() => setIsCategoryModalOpen(true)}
              onDeleteCategory={handleDeleteCategory}
            />

            {/* List entries viewport */}
            <div 
              className="flex-1 overflow-y-auto p-4 md:p-6 space-y-3 custom-scrollbar" 
              id="todo-items-viewport"
            >
              <AnimatePresence mode="popLayout">
                {filteredTodos.length > 0 ? (
                  <div className="space-y-3" id="todos-list-grid">
                    {filteredTodos.map((todo, index) => (
                      <TodoItem
                        key={todo.id}
                        todo={todo}
                        index={index}
                        categories={categories}
                        draggedIndex={draggedIndex}
                        onToggleComplete={handleToggleComplete}
                        onDeleteTodo={handleDeleteTodo}
                        onUpdateTitle={handleUpdateTitle}
                        onUpdatePriority={handleUpdatePriority}
                        onDragStart={handleDragStart}
                        onDragOver={handleDragOver}
                        onDragEnd={handleDragEnd}
                      />
                    ))}
                  </div>
                ) : (
                  <motion.div
                    id="empty-todos-placeholder"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="rounded-xl border border-dashed border-slate-200 py-10 text-center dark:border-[#27272A] p-6 text-slate-400 dark:text-sophisticated-muted"
                  >
                    <p className="text-sm font-semibold">
                      No matching tasks found. Begin by adding a new one above.
                    </p>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Mid list metrics and bulk actions panel */}
            <div className="px-6 py-3.5 bg-slate-50 dark:bg-sophisticated-inner border-y border-slate-200 dark:border-sophisticated-border flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-sophisticated-muted">
              <div>
                Showing <span className="text-slate-800 dark:text-white font-bold">{filteredTodos.length}</span> of <span className="text-slate-800 dark:text-white font-bold">{todos.length}</span> tasks
              </div>
              {completedTodoCount > 0 && (
                <button
                  id="toolbar-clear-completed"
                  onClick={() => {
                    if (confirm("Clear all completed tasks from database?")) {
                      handleClearCompleted();
                    }
                  }}
                  className="text-indigo-600 hover:text-indigo-500 dark:text-rose-400 dark:hover:text-rose-350 transition-colors cursor-pointer uppercase tracking-wider text-[10px] font-bold"
                >
                  Clear Completed
                </button>
              )}
            </div>

            {/* Bottom active telemetry status footer */}
            <div className="px-6 py-2.5 bg-slate-50 dark:bg-sophisticated-bg flex items-center justify-between text-[11px] text-slate-400 dark:text-[#52525B] font-mono select-none">
              <div className="flex items-center gap-2">
                <RefreshCw className={`h-3 w-3 ${wsConnected ? 'text-green-500 animate-spin' : 'text-amber-500 animate-pulse'}`} />
                <span>REAL-TIME ENGINE: {wsConnected ? "STREAMING" : "STASHING"}</span>
              </div>
              <div className="flex gap-4">
                <span>LATENCY: 14MS</span>
                <span>QUERIES: 1.2K/S</span>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Category Creation Modal Dialog */}
      <CategoryModal
        isOpen={isCategoryModalOpen}
        onClose={() => setIsCategoryModalOpen(false)}
        onAddCategory={handleAddCategory}
      />
    </div>
  );
}
