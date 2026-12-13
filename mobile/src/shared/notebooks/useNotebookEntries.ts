import { useCallback, useEffect, useRef, useState } from 'react';
import { useIonViewDidLeave, useIonViewWillEnter } from '@ionic/react';
import { useAuth } from '../auth/AuthContext';

/** Shared notebooks refresh on entry/foreground and ignore superseded reads after writes. */
export function useNotebookEntries<T extends { id: string; createdAt: string }>(fetchEntries: (token: string, page?: number) => Promise<T[]>, pageSize = 50) {
  const { token } = useAuth();
  const [entries, setEntries] = useState<T[] | null>(null);
  const [page, setPage] = useState(0);
  const [more, setMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const version = useRef(0);
  const active = useRef(false);
  const pages = useRef(1);
  const load = useCallback(async (next = 0) => {
    if (!token) return;
    const request = ++version.current; setLoading(true);
    try {
      const data = await fetchEntries(token, next);
      if (request === version.current) { setEntries(previous => next ? [...new Map([...(previous ?? []), ...data].map(item => [item.id, item])).values()] : data); setPage(next); pages.current = next + 1; setMore(data.length === pageSize); setError(false); }
    } catch { if (request === version.current) setError(true); }
    finally { if (request === version.current) setLoading(false); }
  }, [token, fetchEntries, pageSize]);
  /** Reloads every page already shown, so deletions refill the list and paging offsets stay correct. */
  const refresh = useCallback(async () => {
    if (!token) return;
    const count = Math.max(pages.current, 1);
    const request = ++version.current; setLoading(true);
    try {
      const results = await Promise.all(Array.from({ length: count }, (_, index) => fetchEntries(token, index)));
      if (request === version.current) {
        setEntries([...new Map(results.flat().map(item => [item.id, item])).values()]);
        setPage(count - 1); setMore(results[count - 1].length === pageSize); setError(false);
      }
    } catch { if (request === version.current) setError(true); }
    finally { if (request === version.current) setLoading(false); }
  }, [token, fetchEntries, pageSize]);
  useIonViewWillEnter(() => { active.current = true; void refresh(); });
  useIonViewDidLeave(() => { active.current = false; });
  useEffect(() => {
    const requests = version;
    // Filters changed: start again from the first page.
    pages.current = 1;
    void load();
    const update = () => { if (active.current && document.visibilityState === 'visible') void refresh(); };
    const interval = window.setInterval(update, 60_000);
    document.addEventListener('visibilitychange', update);
    return () => { ++requests.current; window.clearInterval(interval); document.removeEventListener('visibilitychange', update); };
    // refresh only changes together with load.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load]);
  const saved = (entry: T) => {
    ++version.current; setLoading(false); setError(false);
    setEntries(previous => [entry, ...(previous ?? []).filter(item => item.id !== entry.id)]
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt) || b.id.localeCompare(a.id)));
    // A change can move the entry out of the active filter; resync the loaded pages with the server.
    void refresh();
  };
  const removed = (id: string) => {
    ++version.current; setLoading(false);
    setEntries(previous => (previous ?? []).filter(item => item.id !== id));
    // Pull the next entries up so the shown pages stay full.
    void refresh();
  };
  return { token, entries, loading, error, load: refresh, loadMore: () => load(page + 1), more, saved, removed };
}
