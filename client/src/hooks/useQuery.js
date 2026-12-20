import { useCallback, useRef, useState } from 'react';
import { runQuery } from '../api.js';

function timeLabel() {
  try {
    return new Intl.DateTimeFormat(undefined, {
      hour: 'numeric',
      minute: '2-digit',
    }).format(new Date());
  } catch {
    return 'Just now';
  }
}

export function useQuery() {
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(false);
  const messagesRef = useRef([]);
  messagesRef.current = messages;

  const ask = useCallback(async (question, topK = 3) => {
    const trimmed = question.trim();
    if (!trimmed) return null;

    const history = messagesRef.current
      .filter((msg) => msg.role === 'user' || msg.role === 'assistant')
      .slice(-6)
      .map((msg) => ({ role: msg.role, content: msg.text }));

    const now = timeLabel();
    const userMsg = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: trimmed,
      time: now,
    };

    setMessages((prev) => [...prev, userMsg]);
    setLoading(true);

    try {
      const res = await runQuery({ question: trimmed, topK, history });
      const assistantMsg = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        text: res.answer,
        sources: res.sources || [],
        meta: res.meta,
        time: timeLabel(),
      };
      setMessages((prev) => [...prev, assistantMsg]);
      return res;
    } catch (err) {
      const errorMsg = {
        id: `e-${Date.now()}`,
        role: 'error',
        text: err.message || 'Could not answer that question.',
        time: timeLabel(),
      };
      setMessages((prev) => [...prev, errorMsg]);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  const clear = useCallback(() => {
    setMessages([]);
  }, []);

  return {
    messages,
    loading,
    ask,
    clear,
  };
}
