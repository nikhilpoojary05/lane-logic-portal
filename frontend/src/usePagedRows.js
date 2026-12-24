import { useCallback, useEffect, useRef, useState } from 'react';
import api from './api';
import apiErrorMessage from './apiError';
import { useNotify } from './Component/Feedback';

const SEARCH_DELAY_MS = 300;

/* Loads one page at a time of a table from the API, for <PagedGrid>.
   path:    the list endpoint, e.g. '/vehicles'
   toRow:   optional function turning an API record into a grid row; define it outside the component
   Returns { rows, reload, grid }: `reload` after a change, `grid` goes to <PagedGrid table={...}>. */
const usePagedRows = (path, { toRow, errorMessage }) => {
  const notify = useNotify();
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [paging, setPaging] = useState({ page: 0, pageSize: 25 });
  const [sortModel, setSortModel] = useState([]);
  const [search, setSearch] = useState('');
  const [q, setQ] = useState(''); // `search` once typing pauses
  const latest = useRef(0); // ignore answers to a request that has been superseded

  useEffect(() => {
    if (search === q) return undefined;
    const timer = setTimeout(() => {
      setQ(search);
      setPaging((p) => ({ ...p, page: 0 }));
    }, SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [search, q]);

  const reload = useCallback(async () => {
    const request = ++latest.current;
    setLoading(true);
    const params = { ...paging };
    if (sortModel[0]) Object.assign(params, { sort: sortModel[0].field, dir: sortModel[0].sort });
    if (q.trim()) params.q = q.trim();
    try {
      const { data } = await api.get(path, { params });
      if (request !== latest.current) return;
      if (!data.rows.length && data.total > 0 && paging.page > 0) {
        // The last row of the last page was deleted: step back to the new last page
        setPaging((p) => ({ ...p, page: Math.ceil(data.total / p.pageSize) - 1 }));
        return;
      }
      setRows(toRow ? data.rows.map(toRow) : data.rows);
      setTotal(data.total);
    } catch (error) {
      if (request !== latest.current) return;
      notify.error(apiErrorMessage(error, errorMessage));
    }
    setLoading(false);
  }, [path, toRow, errorMessage, paging, sortModel, q, notify]);

  useEffect(() => {
    reload();
  }, [reload]);

  return { rows, reload, grid: { rows, total, loading, paging, setPaging, sortModel, setSortModel, search, setSearch } };
};

export default usePagedRows;
