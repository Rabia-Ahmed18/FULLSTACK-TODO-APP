/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import express, { Request, Response, NextFunction } from "express";
import http from "http";
import path from "path";
import { WebSocketServer, WebSocket } from "ws";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import { createServer as createViteServer } from "vite";
import { db } from "./server/db";
import { Priority, Todo } from "./src/types";

// JWT Secret Key
const JWT_SECRET = process.env.JWT_SECRET || "super-secret-key-todo-app";

// Core App Initialization
const app = express();
const server = http.createServer(app);
const PORT = 3000;

app.use(express.json());

// Type definitions to extend Express Request
interface AuthenticatedRequest extends Request {
  user?: {
    id: string;
    email: string;
  };
}

// Global WebSocket Connections Map (userId -> Set of WebSocket clients)
const activeConnections = new Map<string, Set<WebSocket>>();

const wss = new WebSocketServer({ noServer: true });

// Attach WS Server to the HTTP Server upgrade event
server.on("upgrade", (request, socket, head) => {
  wss.handleUpgrade(request, socket, head, (ws) => {
    wss.emit("connection", ws, request);
  });
});

// Configure WebSocket Server
wss.on("connection", (ws: WebSocket & { userId?: string }) => {
  ws.send(JSON.stringify({ type: "welcome", message: "Connected to real-time sync server" }));

  ws.on("message", (messageStr: string) => {
    try {
      const msg = JSON.parse(messageStr);
      if (msg.type === "auth" && msg.token) {
        // Authenticate the websocket connection
        jwt.verify(msg.token, JWT_SECRET, (err: any, decoded: any) => {
          if (err || !decoded) {
            ws.send(JSON.stringify({ type: "error", message: "Unauthorized WS credentials" }));
            return;
          }

          const userId = decoded.id;
          ws.userId = userId;

          if (!activeConnections.has(userId)) {
            activeConnections.set(userId, new Set());
          }
          activeConnections.get(userId)!.add(ws);
          
          ws.send(JSON.stringify({ type: "authenticated", userId }));
        });
      }
    } catch (err) {
      console.error("Failed to parse websocket message:", err);
    }
  });

  ws.on("close", () => {
    if (ws.userId && activeConnections.has(ws.userId)) {
      const userSockets = activeConnections.get(ws.userId)!;
      userSockets.delete(ws);
      if (userSockets.size === 0) {
        activeConnections.delete(ws.userId);
      }
    }
  });
});

// Helper function to broadcast real-time sync signal to all users of a matching userId
function broadcastSync(userId: string) {
  const userSockets = activeConnections.get(userId);
  if (userSockets) {
    const payload = JSON.stringify({ type: "sync" });
    userSockets.forEach((client) => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(payload);
      }
    });
  }
}

// --- JWT Middleware ---
function authenticateJWT(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    res.status(401).json({ error: "Access denied. Token missing." });
    return;
  }

  const token = authHeader.split(" ")[1];
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as { id: string; email: string };
    req.user = decoded;
    next();
  } catch (error) {
    res.status(401).json({ error: "Invalid or expired token." });
  }
}

// ==================== REST ROUTING ====================

// --- AUTHENTICATION API ---

// 1. Register User
app.post("/api/auth/register", (req: Request, res: Response): void => {
  const { email, password } = req.body;

  if (!email || !password || typeof email !== "string" || typeof password !== "string") {
    res.status(400).json({ error: "Email and password are required fields" });
    return;
  }

  if (password.length < 6) {
    res.status(400).json({ error: "Password must be at least 6 characters long" });
    return;
  }

  const existingUser = db.getUserByEmail(email);
  if (existingUser) {
    res.status(409).json({ error: "An account with that email already exists" });
    return;
  }

  // Hash password & save user
  const passwordHash = bcrypt.hashSync(password, 10);
  const user = db.createUser(email, passwordHash);

  // Sign JWT
  const token = jwt.sign({ id: user.id, email: user.email }, JWT_SECRET, { expiresIn: "30d" });

  res.status(201).json({
    token,
    user: { id: user.id, email: user.email, createdAt: user.createdAt }
  });
});

// 2. Login User
app.post("/api/auth/login", (req: Request, res: Response): void => {
  const { email, password } = req.body;

  if (!email || !password) {
    res.status(400).json({ error: "Email and password are required fields" });
    return;
  }

  const user = db.getUserByEmail(email);
  if (!user || !bcrypt.compareSync(password, user.passwordHash)) {
    res.status(401).json({ error: "Invalid email or password" });
    return;
  }

  // Sign JWT
  const token = jwt.sign({ id: user.id, email: user.email }, JWT_SECRET, { expiresIn: "30d" });

  res.status(200).json({
    token,
    user: { id: user.id, email: user.email, createdAt: user.createdAt }
  });
});

// 3. User verification ('me')
app.get("/api/auth/me", authenticateJWT, (req: AuthenticatedRequest, res: Response): void => {
  if (!req.user) {
    res.status(401).json({ error: "Unauthorized user status" });
    return;
  }
  const user = db.getUserById(req.user.id);
  if (!user) {
    res.status(404).json({ error: "User not found" });
    return;
  }
  res.status(200).json({
    user: { id: user.id, email: user.email, createdAt: user.createdAt }
  });
});

// --- TODOS REST ENDPOINTS ---

// 1. Get all todos for user
app.get("/api/todos", authenticateJWT, (req: AuthenticatedRequest, res: Response): void => {
  const userId = req.user!.id;
  const todos = db.getTodos(userId);
  res.status(200).json({ todos });
});

// 2. Create todo
app.post("/api/todos", authenticateJWT, (req: AuthenticatedRequest, res: Response): void => {
  const userId = req.user!.id;
  const { title, priority, categoryId } = req.body;

  if (!title || typeof title !== "string" || title.trim() === "") {
    res.status(400).json({ error: "Todo title is required" });
    return;
  }

  const activePriority: Priority = (priority === "medium" || priority === "high" || priority === "low") 
    ? priority 
    : "medium";

  const todo = db.createTodo(userId, title, activePriority, categoryId || null);
  
  // Real-time synchronization broadcast
  broadcastSync(userId);

  res.status(201).json({ todo });
});

// 3. Update Todo (e.g., toggle complete, update title, list category, priority)
app.put("/api/todos/:id", authenticateJWT, (req: AuthenticatedRequest, res: Response): void => {
  const userId = req.user!.id;
  const todoId = req.params.id;
  const { title, completed, priority, categoryId } = req.body;

  const updates: Partial<Omit<Todo, "id" | "userId" | "createdAt">> = {};
  if (title !== undefined && typeof title === "string") updates.title = title;
  if (completed !== undefined && typeof completed === "boolean") updates.completed = completed;
  if (priority !== undefined && (priority === "low" || priority === "medium" || priority === "high")) updates.priority = priority;
  if (categoryId !== undefined) updates.categoryId = categoryId;

  const todo = db.updateTodo(userId, todoId, updates);
  if (!todo) {
    res.status(404).json({ error: "Todo not found or unauthorized editing" });
    return;
  }

  // Real-time synchronization broadcast
  broadcastSync(userId);

  res.status(200).json({ todo });
});

// 4. Delete Todo
app.delete("/api/todos/:id", authenticateJWT, (req: AuthenticatedRequest, res: Response): void => {
  const userId = req.user!.id;
  const todoId = req.params.id;

  const success = db.deleteTodo(userId, todoId);
  if (!success) {
    res.status(404).json({ error: "Todo not found or unauthorized deletion" });
    return;
  }

  // Real-time synchronization broadcast
  broadcastSync(userId);

  res.status(200).json({ success: true });
});

// 5. Clear all Completed Todos
app.post("/api/todos/clear-completed", authenticateJWT, (req: AuthenticatedRequest, res: Response): void => {
  const userId = req.user!.id;
  const count = db.clearCompletedTodos(userId);

  // Real-time synchronization broadcast if changes occurred
  if (count > 0) {
    broadcastSync(userId);
  }

  res.status(200).json({ success: true, clearedCount: count });
});

// 6. Persist drag-and-drop reordered todos
app.post("/api/todos/reorder", authenticateJWT, (req: AuthenticatedRequest, res: Response): void => {
  const userId = req.user!.id;
  const { orderIds } = req.body; // Array of UUID strings in the new sequence

  if (!Array.isArray(orderIds)) {
    res.status(400).json({ error: "orderIds must be a sequence array" });
    return;
  }

  const todos = db.reorderTodos(userId, orderIds);

  // Real-time synchronization broadcast
  broadcastSync(userId);

  res.status(200).json({ todos });
});


// --- CATEGORIES REST ENDPOINTS ---

// 1. Get all categories
app.get("/api/categories", authenticateJWT, (req: AuthenticatedRequest, res: Response): void => {
  const userId = req.user!.id;
  const categories = db.getCategories(userId);
  res.status(200).json({ categories });
});

// 2. Create Category
app.post("/api/categories", authenticateJWT, (req: AuthenticatedRequest, res: Response): void => {
  const userId = req.user!.id;
  const { name, color } = req.body;

  if (!name || typeof name !== "string" || name.trim() === "") {
    res.status(400).json({ error: "Category name is required" });
    return;
  }

  const validColor = (color && typeof color === "string" && color.startsWith("#")) ? color : "#64748b";

  const category = db.createCategory(userId, name, validColor);

  // Real-time synchronization broadcast
  broadcastSync(userId);

  res.status(201).json({ category });
});

// 3. Delete Category
app.delete("/api/categories/:id", authenticateJWT, (req: AuthenticatedRequest, res: Response): void => {
  const userId = req.user!.id;
  const categoryId = req.params.id;

  const success = db.deleteCategory(userId, categoryId);
  if (!success) {
    res.status(404).json({ error: "Category not found or unauthorized deletion" });
    return;
  }

  // Real-time synchronization broadcast
  broadcastSync(userId);

  res.status(200).json({ success: true });
});


// ==================== FRONTEND BINDING ====================

// Vite Middleware for development vs Static static serving in production
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  server.listen(PORT, "0.0.0.0", () => {
    console.log(`Server bound and running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
