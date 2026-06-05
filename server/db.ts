/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import fs from "fs";
import path from "path";
import crypto from "crypto";
import { Todo, Category, Priority } from "../src/types";

export interface StoredUser {
  id: string;
  email: string;
  passwordHash: string;
  createdAt: string;
}

interface DatabaseSchema {
  users: StoredUser[];
  todos: Todo[];
  categories: Category[];
}

const DB_DIR = path.resolve(process.cwd(), "data");
const DB_FILE = path.join(DB_DIR, "db.json");

// Ensure data folder and db.json exist
function ensureDatabase() {
  if (!fs.existsSync(DB_DIR)) {
    fs.mkdirSync(DB_DIR, { recursive: true });
  }
  if (!fs.existsSync(DB_FILE)) {
    const initialSchema: DatabaseSchema = {
      users: [],
      todos: [],
      categories: [
        {
          id: "cat-work",
          userId: "system",
          name: "Work",
          color: "#3b82f6", // blue
          createdAt: new Date().toISOString(),
        },
        {
          id: "cat-personal",
          userId: "system",
          name: "Personal",
          color: "#10b981", // green
          createdAt: new Date().toISOString(),
        },
        {
          id: "cat-shopping",
          userId: "system",
          name: "Shopping",
          color: "#f59e0b", // yellow
          createdAt: new Date().toISOString(),
        }
      ],
    };
    fs.writeFileSync(DB_FILE, JSON.stringify(initialSchema, null, 2), "utf8");
  }
}

// Thread-safe read and write helper
function readDB(): DatabaseSchema {
  ensureDatabase();
  try {
    const raw = fs.readFileSync(DB_FILE, "utf8");
    return JSON.parse(raw);
  } catch (error) {
    console.error("Failed to read database file, returning empty schema:", error);
    return { users: [], todos: [], categories: [] };
  }
}

function writeDB(data: DatabaseSchema) {
  ensureDatabase();
  // Safe atomic writing: write to temp file first, then rename
  const tempFile = DB_FILE + ".tmp";
  fs.writeFileSync(tempFile, JSON.stringify(data, null, 2), "utf8");
  fs.renameSync(tempFile, DB_FILE);
}

// Database Helpers
export const db = {
  // --- USER API ---
  getUserById(id: string): StoredUser | undefined {
    const schema = readDB();
    return schema.users.find(u => u.id === id);
  },

  getUserByEmail(email: string): StoredUser | undefined {
    const schema = readDB();
    const queryEmail = email.toLowerCase().trim();
    return schema.users.find(u => u.email.toLowerCase().trim() === queryEmail);
  },

  createUser(email: string, passwordHash: string): StoredUser {
    const schema = readDB();
    const newUser: StoredUser = {
      id: crypto.randomUUID(),
      email: email.toLowerCase().trim(),
      passwordHash,
      createdAt: new Date().toISOString(),
    };
    schema.users.push(newUser);
    writeDB(schema);
    return newUser;
  },

  // --- CATEGORIES API ---
  getCategories(userId: string): Category[] {
    const schema = readDB();
    // Return system categories AND user-specific categories
    return schema.categories.filter(c => c.userId === userId || c.userId === "system");
  },

  createCategory(userId: string, name: string, color: string): Category {
    const schema = readDB();
    const newCategory: Category = {
      id: crypto.randomUUID(),
      userId,
      name: name.trim(),
      color,
      createdAt: new Date().toISOString(),
    };
    schema.categories.push(newCategory);
    writeDB(schema);
    return newCategory;
  },

  deleteCategory(userId: string, categoryId: string): boolean {
    const schema = readDB();
    const initialLen = schema.categories.length;
    // Don't let users delete systems categories, only delete their own
    schema.categories = schema.categories.filter(c => !(c.id === categoryId && c.userId === userId));
    
    if (schema.categories.length !== initialLen) {
      // Set categoryId to null on any todos with this deleted category
      schema.todos = schema.todos.map(t => {
        if (t.categoryId === categoryId && t.userId === userId) {
          return { ...t, categoryId: null, updatedAt: new Date().toISOString() };
        }
        return t;
      });
      writeDB(schema);
      return true;
    }
    return false;
  },

  // --- TODOS API ---
  getTodos(userId: string): Todo[] {
    const schema = readDB();
    // Return todos for this user, sorted by 'order' ascending
    return schema.todos
      .filter(t => t.userId === userId)
      .sort((a, b) => a.order - b.order);
  },

  createTodo(userId: string, title: string, priority: Priority, categoryId: string | null): Todo {
    const schema = readDB();
    const userTodos = schema.todos.filter(t => t.userId === userId);
    // New todos are placed at the end of the lists (highest order number)
    const maxOrder = userTodos.reduce((max, t) => (t.order > max ? t.order : max), 0);

    const newTodo: Todo = {
      id: crypto.randomUUID(),
      userId,
      title: title.trim(),
      completed: false,
      order: maxOrder + 1,
      priority,
      categoryId,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    schema.todos.push(newTodo);
    writeDB(schema);
    return newTodo;
  },

  updateTodo(userId: string, todoId: string, updates: Partial<Omit<Todo, "id" | "userId" | "createdAt">>): Todo | null {
    const schema = readDB();
    const todoIndex = schema.todos.findIndex(t => t.id === todoId && t.userId === userId);
    if (todoIndex === -1) return null;

    const existing = schema.todos[todoIndex];
    const updatedTodo: Todo = {
      ...existing,
      ...updates,
      updatedAt: new Date().toISOString(),
    };

    schema.todos[todoIndex] = updatedTodo;
    writeDB(schema);
    return updatedTodo;
  },

  deleteTodo(userId: string, todoId: string): boolean {
    const schema = readDB();
    const initialLen = schema.todos.length;
    schema.todos = schema.todos.filter(t => !(t.id === todoId && t.userId === userId));
    
    if (schema.todos.length !== initialLen) {
      writeDB(schema);
      return true;
    }
    return false;
  },

  clearCompletedTodos(userId: string): number {
    const schema = readDB();
    const initialLen = schema.todos.length;
    schema.todos = schema.todos.filter(t => !(t.userId === userId && t.completed));
    const clearedCount = initialLen - schema.todos.length;
    if (clearedCount > 0) {
      writeDB(schema);
    }
    return clearedCount;
  },

  reorderTodos(userId: string, todoIds: string[]): Todo[] {
    const schema = readDB();
    
    // Assign new order sequence based on the active sequence passed down (touching only user's items)
    const orderMap = new Map<string, number>();
    todoIds.forEach((id, index) => {
      orderMap.set(id, index);
    });

    schema.todos = schema.todos.map(t => {
      if (t.userId === userId && orderMap.has(t.id)) {
        return {
          ...t,
          order: orderMap.get(t.id)!,
          updatedAt: new Date().toISOString(),
        };
      }
      return t;
    });

    writeDB(schema);
    return schema.todos
      .filter(t => t.userId === userId)
      .sort((a, b) => a.order - b.order);
  }
};
