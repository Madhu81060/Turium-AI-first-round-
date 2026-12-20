import { useMemo, useState } from 'react';

function formatRelativeDate(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;

  const now = new Date();
  const diffMs = now - date;
  const oneDay = 86_400_000;

  if (date.toDateString() === now.toDateString()) {
    return 'Today';
  }
  const yesterday = new Date(now.getTime() - oneDay);
  if (date.toDateString() === yesterday.toDateString()) {
    return 'Yesterday';
  }
  if (diffMs < 7 * oneDay && diffMs > 0) {
    return new Intl.DateTimeFormat(undefined, { weekday: 'short' }).format(date);
  }
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
  }).format(date);
}

function TypeIcon({ sourceType }) {
  if (sourceType === 'url') {
    return (
      <span className="source-icon source-icon-url" aria-hidden="true">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="10" />
          <line x1="2" y1="12" x2="22" y2="12" />
          <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
        </svg>
      </span>
    );
  }

  return (
    <span className="source-icon source-icon-note" aria-hidden="true">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
        <polyline points="14 2 14 8 20 8" />
        <line x1="16" y1="13" x2="8" y2="13" />
      </svg>
    </span>
  );
}

export function ItemList({
  items,
  filter,
  loading,
  loadError,
  deletingId,
  onSelectItem,
  onDelete,
  onAddNew,
}) {
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState('table');
  const [deleteError, setDeleteError] = useState('');

  const filteredItems = useMemo(() => {
    const query = search.trim().toLowerCase();
    return items.filter((item) => {
      if (filter !== 'all' && item.sourceType !== filter) return false;
      if (!query) return true;
      return (
        item.title.toLowerCase().includes(query) ||
        item.rawContent.toLowerCase().includes(query) ||
        (item.sourceUrl || '').toLowerCase().includes(query)
      );
    });
  }, [items, filter, search]);

  async function handleDelete(event, item) {
    event.stopPropagation();
    setDeleteError('');
    try {
      await onDelete(item.id);
    } catch (err) {
      setDeleteError(err.message || 'Could not delete item.');
    }
  }

  const breadcrumbLabel =
    filter === 'note' ? 'Notes' : filter === 'url' ? 'URLs' : 'Saved Items';

  return (
    <section aria-labelledby="items-heading">
      <div className="kb-toolbar">
        <div className="breadcrumb" id="items-heading">
          <span>Inbox</span>
          <span aria-hidden="true">›</span>
          <strong>{breadcrumbLabel}</strong>
          <span className="status-pill">{filteredItems.length}</span>
        </div>

        <div className="toolbar-right">
          {items.length > 0 && (
            <input
              className="input search-input"
              type="search"
              placeholder="Search saved items..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Search saved items"
            />
          )}

          <div className="view-toggle" role="group" aria-label="View mode">
            <button
              type="button"
              className={`icon-toggle ${viewMode === 'table' ? 'active' : ''}`}
              onClick={() => setViewMode('table')}
              title="List view"
              aria-label="List view"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                <line x1="8" y1="6" x2="21" y2="6" />
                <line x1="8" y1="12" x2="21" y2="12" />
                <line x1="8" y1="18" x2="21" y2="18" />
                <line x1="3" y1="6" x2="3.01" y2="6" />
                <line x1="3" y1="12" x2="3.01" y2="12" />
                <line x1="3" y1="18" x2="3.01" y2="18" />
              </svg>
            </button>
            <button
              type="button"
              className={`icon-toggle ${viewMode === 'grid' ? 'active' : ''}`}
              onClick={() => setViewMode('grid')}
              title="Grid view"
              aria-label="Grid view"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="3" width="7" height="7" />
                <rect x="14" y="3" width="7" height="7" />
                <rect x="3" y="14" width="7" height="7" />
                <rect x="14" y="14" width="7" height="7" />
              </svg>
            </button>
          </div>

          <button type="button" className="btn-primary" onClick={onAddNew}>
            + Add New
          </button>
        </div>
      </div>

      {loadError && (
        <div className="banner banner-error" role="alert">
          {loadError}
        </div>
      )}

      {deleteError && (
        <div className="banner banner-error" role="alert">
          {deleteError}
        </div>
      )}

      {loading ? (
        <div className="empty-state">Loading saved items...</div>
      ) : items.length === 0 ? (
        <div className="empty-state">
          <strong>No saved items yet</strong>
          Add a note or website URL above, then ask questions in the Ask AI panel on the right.
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="empty-state">
          No items match your current filter.
        </div>
      ) : viewMode === 'table' ? (
        <div className="kb-table-wrap">
          <table className="kb-table">
            <thead>
              <tr>
                <th>Source</th>
                <th>Status</th>
                <th>Added</th>
                <th>Chunks</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredItems.map((item) => {
                const isDeleting = deletingId === item.id;
                return (
                  <tr key={item.id} onClick={() => onSelectItem(item)}>
                    <td>
                      <div className="source-cell">
                        <TypeIcon sourceType={item.sourceType} />
                        <div style={{ minWidth: 0 }}>
                          <div className="source-name" title={item.title}>
                            {item.title}
                          </div>
                          <div className="source-sub" title={item.sourceUrl || item.preview}>
                            {item.sourceUrl || item.preview}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td>
                      <span className="status-pill status-pill-indexed">Indexed</span>
                    </td>
                    <td className="muted-cell">{formatRelativeDate(item.createdAt)}</td>
                    <td className="muted-cell">{item.chunkCount}</td>
                    <td>
                      <div className="row-actions">
                        <button
                          type="button"
                          className="btn-ghost"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectItem(item);
                          }}
                        >
                          View
                        </button>
                        <button
                          type="button"
                          className="btn-ghost btn-danger-ghost"
                          disabled={isDeleting}
                          onClick={(e) => handleDelete(e, item)}
                        >
                          {isDeleting ? '...' : 'Delete'}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="kb-grid">
          {filteredItems.map((item) => {
            const isDeleting = deletingId === item.id;
            return (
              <article
                key={item.id}
                className="grid-card"
                onClick={() => onSelectItem(item)}
              >
                <div className="grid-card-top">
                  <TypeIcon sourceType={item.sourceType} />
                  <span className="status-pill status-pill-indexed">Indexed</span>
                </div>
                <h3 className="grid-card-title">{item.title}</h3>
                <p className="grid-card-preview">{item.preview}</p>
                <div className="grid-card-footer">
                  <span>
                    {formatRelativeDate(item.createdAt)} · {item.chunkCount}{' '}
                    {item.chunkCount === 1 ? 'chunk' : 'chunks'}
                  </span>
                  <button
                    type="button"
                    className="btn-ghost btn-danger-ghost"
                    disabled={isDeleting}
                    onClick={(e) => handleDelete(e, item)}
                  >
                    Delete
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
