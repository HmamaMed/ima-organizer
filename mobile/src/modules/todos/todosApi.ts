import { apiRequest } from '../../shared/api/client';

export interface Todo {
  id: string;
  ownerId: string;
  title: string;
  details: string | null;
  createdAt: string;
  completedAt: string | null;
}
export type TodoOwner = 'mine' | 'partner';
export type TodoStatus = 'all' | 'open' | 'done';
export const TODOS_PAGE_SIZE = 5;
export const fetchTodos = (token: string, owner: TodoOwner, status: TodoStatus, page = 0) =>
  apiRequest<Todo[]>(`/api/todos?owner=${owner}&status=${status}&page=${page}&size=${TODOS_PAGE_SIZE}`, { token });
export const saveTodo = (token: string, body: Pick<Todo, 'title' | 'details'>, key: string, id?: string) =>
  apiRequest<Todo>(id ? `/api/todos/${id}` : '/api/todos', { token, method: id ? 'PUT' : 'POST', body, headers: { 'Idempotency-Key': key } });
export const completeTodo = (token: string, id: string, completed: boolean) =>
  apiRequest<Todo>(`/api/todos/${id}/completion`, { token, method: 'PATCH', body: { completed } });
export const deleteTodo = (token: string, id: string) => apiRequest<void>(`/api/todos/${id}`, { token, method: 'DELETE' });
