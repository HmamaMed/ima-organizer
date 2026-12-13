import { apiRequest } from '../shared/api/client';

export const UNREAD_CHANGED = 'couples:unread-changed';

export function notifyUnreadChanged() {
  window.dispatchEvent(new Event(UNREAD_CHANGED));
}

/** Clears a module's unread notifications on the server, then asks the home badges to refresh. */
export function markRead(token: string | null | undefined, kind: 'NOTE' | 'MEMORY') {
  if (!token) return;
  void apiRequest(`/api/inbox/read/${kind}`, { token, method: 'POST' }).then(notifyUnreadChanged, () => {});
}
