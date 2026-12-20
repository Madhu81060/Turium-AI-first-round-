export function Sidebar({
  activeNav,
  onSelectNav,
  counts,
  mode,
  onOpenSettings,
}) {
  return (
    <aside className="sidebar" aria-label="Workspace navigation">
      <div className="sidebar-brand">
        <div className="brand-mark" aria-hidden="true">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
            <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
            <path d="M9 8h6" />
            <path d="M9 12h4" />
          </svg>
        </div>
        <div className="brand-text">
          <h1 className="brand-title">Knowledge Inbox</h1>
          <p className="brand-subtitle">Local workspace</p>
        </div>
      </div>

      <div className="nav-section">
        <p className="nav-label">Sections</p>
        <nav className="nav-list">
          <button
            type="button"
            className={`nav-item ${activeNav === 'items' ? 'active' : ''}`}
            onClick={() => onSelectNav('items')}
          >
            <span className="nav-item-left">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
                <polyline points="9 22 9 12 15 12 15 22" />
              </svg>
              <span>Saved Items</span>
            </span>
            <span className="nav-count">{counts.all}</span>
          </button>

          <button
            type="button"
            className={`nav-item ${activeNav === 'note' ? 'active' : ''}`}
            onClick={() => onSelectNav('note')}
          >
            <span className="nav-item-left">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                <polyline points="14 2 14 8 20 8" />
                <line x1="16" y1="13" x2="8" y2="13" />
                <line x1="16" y1="17" x2="8" y2="17" />
              </svg>
              <span>Add Note</span>
            </span>
          </button>

          <button
            type="button"
            className={`nav-item ${activeNav === 'url' ? 'active' : ''}`}
            onClick={() => onSelectNav('url')}
          >
            <span className="nav-item-left">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
                <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
              </svg>
              <span>Add URL</span>
            </span>
          </button>
        </nav>
      </div>

      <div className="nav-section">
        <p className="nav-label">Library</p>
        <div className="nav-list">
          <button
            type="button"
            className={`nav-item ${activeNav === 'filter-note' ? 'active' : ''}`}
            onClick={() => onSelectNav('filter-note')}
          >
            <span className="nav-item-left">
              <span className="dot dot-blue" />
              <span>Notes</span>
            </span>
            <span className="nav-count">{counts.notes}</span>
          </button>

          <button
            type="button"
            className={`nav-item ${activeNav === 'filter-url' ? 'active' : ''}`}
            onClick={() => onSelectNav('filter-url')}
          >
            <span className="nav-item-left">
              <span className="dot dot-slate" />
              <span>URLs</span>
            </span>
            <span className="nav-count">{counts.urls}</span>
          </button>
        </div>
      </div>

      <div className="nav-section">
        <p className="nav-label">Status</p>
        <div className="nav-stats">
          <div className="stat-row">
            <span className="stat-dot-wrap">
              <span className="dot dot-green" />
              <span>Indexed</span>
            </span>
            <strong>{counts.chunks} chunks</strong>
          </div>
          <div className="stat-row">
            <span className="stat-dot-wrap">
              <span
                className={`dot ${mode?.aiConfigured ? 'dot-blue' : 'dot-amber'}`}
              />
              <span>Engine</span>
            </span>
            <span>
              {!mode
                ? '...'
                : !mode.aiConfigured
                  ? 'Key missing'
                  : mode.provider === 'gemini'
                    ? 'Gemini RAG'
                    : 'OpenAI RAG'}
            </span>
          </div>
        </div>
      </div>

      <div className="sidebar-footer">
        <button type="button" className="nav-item" onClick={onOpenSettings}>
          <span className="nav-item-left">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="3" />
              <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.604.852.997 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
            </svg>
            <span>Settings</span>
          </span>
        </button>
      </div>
    </aside>
  );
}
