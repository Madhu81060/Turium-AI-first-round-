import { useCallback, useEffect, useState } from 'react';
import { deleteItemById, fetchHealth, fetchItems, ingestItem } from '../api.js';

export function useKnowledgeBase() {
  const [items, setItems] = useState([]);
  const [mode, setMode] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState(null);

  const refresh = useCallback(async () => {
    try {
      setLoadError('');
      const [itemsRes, healthRes] = await Promise.all([
        fetchItems(),
        fetchHealth().catch(() => null),
      ]);
      setItems(itemsRes.items || []);
      if (healthRes) {
        setMode(healthRes);
      }
    } catch (err) {
      setLoadError(err.message || 'Could not load saved items.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const addItem = useCallback(async ({ type, title, content }) => {
    setSubmitting(true);
    try {
      const res = await ingestItem({ type, title, content });
      const created = res.item;
      await refresh();
      return created;
    } finally {
      setSubmitting(false);
    }
  }, [refresh]);

  const removeItem = useCallback(async (id) => {
    setDeletingId(id);
    try {
      await deleteItemById(id);
      setItems((prev) => prev.filter((item) => item.id !== id));
    } finally {
      setDeletingId(null);
    }
  }, []);

  return {
    items,
    mode,
    loading,
    loadError,
    submitting,
    deletingId,
    refresh,
    addItem,
    removeItem,
  };
}
