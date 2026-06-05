/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface User {
  id: string;
  email: string;
  createdAt: string;
}

export type Priority = 'low' | 'medium' | 'high';

export interface Category {
  id: string;
  userId: string;
  name: string;
  color: string;
  createdAt: string;
}

export interface Todo {
  id: string;
  userId: string;
  title: string;
  completed: boolean;
  order: number;
  priority: Priority;
  categoryId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AuthState {
  token: string | null;
  user: User | null;
  loading: boolean;
}

export type TodoFilter = 'all' | 'active' | 'completed';

export interface SyncMessage {
  type: 'sync' | 'welcome';
  userId?: string;
  payload?: any;
}
