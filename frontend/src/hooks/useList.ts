import { useCallback, useEffect, useRef, useState } from 'react';
import type { PageMeta, Paginated } from '../types';
import { errorMessage } from '../services/api';
import { useDebounce } from './useDebounce';

type Params = Record<string, unknown>;

/** Paginated + filterable list loader used by every table page. */
export function useList<T>(fetcher: (params: Params) => Promise<Paginated<T>>, initial: Params = {}, pageSize = 10) {
  const [filters, setFilters] = useState<Params>(initial);
  const [page, setPage] = useState(1);
  const [data, setData] = useState<T[]>([]);
  const [meta, setMeta] = useState<PageMeta | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const debounced = useDebounce(filters, 350);
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;
  const initialRef = useRef(initial);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetcherRef
      .current({ ...debounced, page, limit: pageSize })
      .then((res) => {
        if (cancelled) return;
        // After deleting the last row of a page, step back one page
        if (res.data.length === 0 && page > 1 && res.meta.total > 0) {
          setPage(Math.max(1, res.meta.totalPages));
          return;
        }
        setData(res.data);
        setMeta(res.meta);
      })
      .catch((e) => !cancelled && setError(errorMessage(e, 'Failed to load data')))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [debounced, page, pageSize, tick]);

  const setFilter = useCallback((key: string, value: unknown) => {
    setFilters((f) => ({ ...f, [key]: value }));
    setPage(1);
  }, []);
  const reset = useCallback(() => {
    setFilters(initialRef.current);
    setPage(1);
  }, []);
  const reload = useCallback(() => setTick((t) => t + 1), []);

  return { data, meta, loading, error, filters, setFilter, reset, page, setPage, reload };
}
