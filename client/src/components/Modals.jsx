function formatFullDate(iso) {
  try {
    return new Intl.DateTimeFormat(undefined, {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function ItemPreviewModal({ item, onClose, onDelete, deleting }) {
  if (!item) return null;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3 className="modal-title">{item.title}</h3>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        <div className="modal-body">
          <div className="meta-row">
            <span className="status-pill">{item.sourceType.toUpperCase()}</span>
            <span className="status-pill status-pill-indexed">Indexed</span>
            <span>{formatFullDate(item.createdAt)}</span>
            <span>
              {item.chunkCount} {item.chunkCount === 1 ? 'chunk' : 'chunks'}
            </span>
          </div>

          {item.sourceUrl && (
            <p style={{ margin: '0 0 12px', fontSize: 12.5 }}>
              <a href={item.sourceUrl} target="_blank" rel="noreferrer">
                {item.sourceUrl}
              </a>
            </p>
          )}

          <pre className="modal-pre">{item.rawContent}</pre>
        </div>

        <div className="modal-footer">
          <button
            type="button"
            className="btn-ghost btn-danger-ghost"
            disabled={deleting}
            onClick={async () => {
              await onDelete(item.id);
              onClose();
            }}
          >
            {deleting ? 'Removing...' : 'Delete item'}
          </button>
          <button type="button" className="btn-primary" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
}

export function SettingsModal({ open, mode, onClose }) {
  if (!open) return null;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3 className="modal-title">RAG Settings & Status</h3>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        <div className="modal-body">
          <div className="kv-list">
            <div className="kv-row">
              <span className="kv-key">Active provider</span>
              <span className="kv-val">
                {!mode?.aiConfigured
                  ? 'Not configured'
                  : mode.provider === 'gemini'
                    ? 'Google Gemini API'
                    : 'OpenAI-compatible API'}
              </span>
            </div>
            <div className="kv-row">
              <span className="kv-key">Embedding model</span>
              <span className="kv-val">{mode?.embeddingModel || '—'}</span>
            </div>
            <div className="kv-row">
              <span className="kv-key">Chat model</span>
              <span className="kv-val">{mode?.chatModel || '—'}</span>
            </div>
            <div className="kv-row">
              <span className="kv-key">Storage</span>
              <span className="kv-val">SQLite (local file)</span>
            </div>
            <div className="kv-row">
              <span className="kv-key">Chunking</span>
              <span className="kv-val">
                {mode?.chunkMaxChars ?? 2000} chars (~500 tokens) · {mode?.chunkOverlapChars ?? 200} overlap
              </span>
            </div>
            <div className="kv-row">
              <span className="kv-key">Retrieval</span>
              <span className="kv-val">Top {mode?.retrievalTopK ?? 3} chunks (cosine similarity)</span>
            </div>
          </div>

          {!mode?.aiConfigured && (
            <div className="banner banner-error" style={{ marginTop: 16 }}>
              No AI API key is configured. Copy <code>.env.example</code> to <code>.env</code>, set <code>OPENAI_API_KEY</code> (supports OpenAI or compatible APIs like Google Gemini), and restart the server.
            </div>
          )}
        </div>

        <div className="modal-footer">
          <button type="button" className="btn-primary" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
