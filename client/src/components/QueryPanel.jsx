import { useEffect, useRef, useState } from 'react';

function FormattedAnswer({ text, sourceCount, onSelectCitation }) {
  const parts = String(text || '').split(/(\[\d+\])/g);

  return (
    <>
      {parts.map((part, index) => {
        const match = part.match(/^\[(\d+)\]$/);
        if (match) {
          const num = Number(match[1]);
          if (num >= 1 && num <= sourceCount) {
            return (
              <button
                key={`${part}-${index}`}
                type="button"
                className="citation-chip"
                onClick={() => onSelectCitation(num)}
                title={`Highlight source [${num}]`}
              >
                {num}
              </button>
            );
          }
        }
        return <span key={index}>{part}</span>;
      })}
    </>
  );
}

function AssistantIcon({ size = 16 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
      <path d="M8 10h8" />
      <path d="M8 14h5" />
    </svg>
  );
}

export function QueryPanel({
  itemCount,
  mode,
  messages,
  loading,
  onAsk,
  onClear,
  onOpenSourceItem,
}) {
  const [question, setQuestion] = useState('');
  const [highlighted, setHighlighted] = useState(null);
  const bottomRef = useRef(null);
  const sourceRefs = useRef({});

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, loading]);

  async function submitQuestion(text) {
    const trimmed = text.trim();
    if (!trimmed || loading) return;
    setQuestion('');
    setHighlighted(null);
    await onAsk(trimmed);
  }

  function handleSubmit(event) {
    event.preventDefault();
    submitQuestion(question);
  }

  function handleKeyDown(event) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      submitQuestion(question);
    }
  }

  function jumpToSource(msgId, citationNum) {
    const key = `${msgId}-${citationNum}`;
    setHighlighted(key);
    const el = sourceRefs.current[key];
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
    window.setTimeout(() => {
      setHighlighted((current) => (current === key ? null : current));
    }, 1800);
  }

  const statusText = !mode
    ? 'Connecting...'
    : !mode.aiConfigured
      ? 'API key missing — see Settings'
      : `RAG Active · ${mode.chatModel}`;

  return (
    <aside className="chat-pane" aria-label="Ask AI">
      <div className="chat-header">
        <div className="chat-header-left">
          <div className="assistant-avatar" aria-hidden="true">
            <AssistantIcon size={17} />
          </div>
          <div>
            <h2 className="chat-title">Ask AI</h2>
            <p className="chat-status">
              <span
                className={`dot ${mode?.aiConfigured ? 'dot-green' : 'dot-amber'}`}
                aria-hidden="true"
              />
              <span>{statusText}</span>
            </p>
          </div>
        </div>

        <button
          type="button"
          className="icon-btn"
          onClick={onClear}
          title="New conversation"
          aria-label="New conversation"
        >
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
            <line x1="12" y1="5" x2="12" y2="19" />
            <line x1="5" y1="12" x2="19" y2="12" />
          </svg>
        </button>
      </div>

      <div className="chat-messages">
        <div className="msg-row">
          <div className="assistant-avatar-sm" aria-hidden="true">
            <AssistantIcon size={14} />
          </div>
          <div className="msg-content">
            <div className="msg-bubble msg-bubble-assistant">
              {itemCount > 0
                ? `Hi! I've indexed ${itemCount} saved ${itemCount === 1 ? 'item' : 'items'}. Ask anything and I'll answer with cited snippets.`
                : 'Hi! Add a note or URL on the left, then ask questions over everything you save.'}
            </div>
            {itemCount > 0 && messages.length === 0 && (
              <div className="starter-chips">
                <button
                  type="button"
                  className="starter-chip"
                  onClick={() => submitQuestion('Summarize the key points from my saved items')}
                >
                  Summarize key points
                </button>
                <button
                  type="button"
                  className="starter-chip"
                  onClick={() => submitQuestion('What decisions or tradeoffs did I note?')}
                >
                  Decisions & tradeoffs
                </button>
              </div>
            )}
            <div className="msg-meta">Ready</div>
          </div>
        </div>

        {messages.map((msg) => {
          if (msg.role === 'user') {
            return (
              <div key={msg.id} className="msg-row msg-row-user">
                <div className="msg-bubble msg-bubble-user">{msg.text}</div>
              </div>
            );
          }

          if (msg.role === 'error') {
            return (
              <div key={msg.id} className="msg-row">
                <div className="assistant-avatar-sm" aria-hidden="true">
                  <AssistantIcon size={14} />
                </div>
                <div className="msg-content">
                  <div className="msg-bubble msg-bubble-assistant msg-bubble-error">
                    {msg.text}
                  </div>
                  <div className="msg-meta">{msg.time}</div>
                </div>
              </div>
            );
          }

          const sources = msg.sources || [];
          return (
            <div key={msg.id} className="msg-row">
              <div className="assistant-avatar-sm" aria-hidden="true">
                <AssistantIcon size={14} />
              </div>
              <div className="msg-content">
                <div className="msg-bubble msg-bubble-assistant">
                  <FormattedAnswer
                    text={msg.text}
                    sourceCount={sources.length}
                    onSelectCitation={(num) => jumpToSource(msg.id, num)}
                  />
                </div>

                {sources.length > 0 && (
                  <div className="msg-sources">
                    {sources.map((src) => {
                      const key = `${msg.id}-${src.citation}`;
                      return (
                        <div
                          key={key}
                          ref={(el) => {
                            sourceRefs.current[key] = el;
                          }}
                          className={`msg-source-card ${highlighted === key ? 'highlighted' : ''}`}
                        >
                          <div className="msg-source-head">
                            <div className="msg-source-title-wrap">
                              <span className="msg-source-num">{src.citation}</span>
                              <span className="msg-source-title" title={src.title}>
                                {src.title}
                              </span>
                            </div>
                            <span className="msg-source-score">
                              {(src.score * 100).toFixed(0)}%
                            </span>
                          </div>
                          <p className="msg-source-snippet">{src.snippet}</p>
                          <div style={{ display: 'flex', gap: 10 }}>
                            <button
                              type="button"
                              className="link-btn msg-source-link"
                              style={{ padding: 0 }}
                              onClick={() => onOpenSourceItem(src.itemId)}
                            >
                              View full item
                            </button>
                            {src.sourceUrl && (
                              <a
                                className="msg-source-link"
                                href={src.sourceUrl}
                                target="_blank"
                                rel="noreferrer"
                              >
                                Open URL
                              </a>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                <div className="msg-meta">
                  {msg.time}
                  {msg.meta
                    ? ` · ${msg.meta.retrievedCount}/${msg.meta.totalChunksSearched} chunks`
                    : ''}
                </div>
              </div>
            </div>
          );
        })}

        {loading && (
          <div className="msg-row">
            <div className="assistant-avatar-sm" aria-hidden="true">
              <AssistantIcon size={14} />
            </div>
            <div className="msg-bubble msg-bubble-assistant">
              <div className="typing-dots" aria-label="Searching your inbox">
                <span />
                <span />
                <span />
              </div>
            </div>
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      <div className="chat-composer-wrap">
        <form className="chat-composer" onSubmit={handleSubmit}>
          <textarea
            className="chat-input"
            rows={1}
            placeholder="Ask a question about your saved items..."
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={handleKeyDown}
            maxLength={1000}
            disabled={loading}
          />
          <button
            type="submit"
            className="send-btn"
            disabled={loading || !question.trim()}
            aria-label="Send question"
            title="Send (Enter)"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="22" y1="2" x2="11" y2="13" />
              <polygon points="22 2 15 22 11 13 2 9 22 2" />
            </svg>
          </button>
        </form>
        <p className="chat-disclaimer">
          Answers are grounded in chunks retrieved from your saved items.
        </p>
      </div>
    </aside>
  );
}
