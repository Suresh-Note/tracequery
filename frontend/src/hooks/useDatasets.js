import { useState, useEffect, useCallback } from "react";
import { api } from "../api";

export function useDatasets() {
  const [tables, setTables] = useState([]);
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(() => {
    setLoading(true);
    setError(false);
    return api.datasets()
      .then(ds => {
        setTables(ds.tables || []);
      })
      .catch(() => setError(true))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  return { tables, error, loading, refresh };
}
