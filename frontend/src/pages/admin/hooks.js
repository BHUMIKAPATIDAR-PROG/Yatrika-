import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../../api';

/** Paged list loader: const { items, page, pages, total, loading, error, query, setQuery, setPage, reload } = useList('/admin/buses') */
export function useList(path, initial = {}) {
  const [query, setQueryState] = useState(initial);
  const [page, setPage] = useState(1);
  const [state, setState] = useState({ items: [], pages: 1, total: 0, loading: true, error: '' });
  const seq = useRef(0);

  const load = useCallback(() => {
    const id = ++seq.current;
    setState((s) => ({ ...s, loading: true, error: '' }));
    api.get(path, { ...query, page }).then((r) => {
      if (id === seq.current) setState({ items: r.items, pages: r.pages, total: r.total, loading: false, error: '' });
    }).catch((e) => id === seq.current && setState((s) => ({ ...s, loading: false, error: e.message })));
  }, [path, query, page]);

  useEffect(() => { load(); }, [load]);
  const setQuery = (q) => { setPage(1); setQueryState((old) => ({ ...old, ...q })); };
  return { ...state, page, setPage, query, setQuery, reload: load };
}

