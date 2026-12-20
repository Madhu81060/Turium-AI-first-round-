import { useRef, useState } from 'react';

export function IngestPanel({ onAdd, noteInputRef, urlInputRef }) {
  const [noteTitle, setNoteTitle] = useState('');
  const [noteContent, setNoteContent] = useState('');
  const [noteSubmitting, setNoteSubmitting] = useState(false);
  const [noteError, setNoteError] = useState('');
  const [noteStatus, setNoteStatus] = useState('');
  const [dragging, setDragging] = useState(false);

  const [urlValue, setUrlValue] = useState('');
  const [urlTitle, setUrlTitle] = useState('');
  const [urlSubmitting, setUrlSubmitting] = useState(false);
  const [urlError, setUrlError] = useState('');
  const [urlStatus, setUrlStatus] = useState('');

  const fileInputRef = useRef(null);

  function loadTextFile(file) {
    if (!file) return;
    const isAllowed = /\.(txt|md|markdown)$/i.test(file.name) || file.type.startsWith('text/');
    if (!isAllowed) {
      setNoteError('Only plain text (.txt or .md) files can be loaded here.');
      return;
    }
    if (file.size > 200_000) {
      setNoteError('Text file is too large (max 200 KB).');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      setNoteTitle(file.name.replace(/\.(txt|md|markdown)$/i, ''));
      setNoteContent(String(reader.result || '').trim());
      setNoteError('');
      setNoteStatus(`Loaded "${file.name}". Click Save Note to index it.`);
    };
    reader.onerror = () => setNoteError('Could not read that file.');
    reader.readAsText(file);
  }

  async function handleNoteSubmit(event) {
    event.preventDefault();
    setNoteError('');
    setNoteStatus('');

    const content = noteContent.trim();
    if (!content) {
      setNoteError('Write or paste a note first.');
      return;
    }

    setNoteSubmitting(true);
    try {
      const created = await onAdd({
        type: 'note',
        title: noteTitle.trim(),
        content,
      });
      setNoteTitle('');
      setNoteContent('');
      setNoteStatus(
        `Saved "${created.title}" (${created.chunkCount} ${created.chunkCount === 1 ? 'chunk' : 'chunks'}).`
      );
    } catch (err) {
      setNoteError(err.message || 'Failed to save note.');
    } finally {
      setNoteSubmitting(false);
    }
  }

  async function handleUrlSubmit(event) {
    event.preventDefault();
    setUrlError('');
    setUrlStatus('');

    const content = urlValue.trim();
    if (!content) {
      setUrlError('Enter a website URL to fetch.');
      return;
    }
    if (!/^https?:\/\//i.test(content)) {
      setUrlError('URL must start with http:// or https://.');
      return;
    }

    setUrlSubmitting(true);
    try {
      const created = await onAdd({
        type: 'url',
        title: urlTitle.trim(),
        content,
      });
      setUrlValue('');
      setUrlTitle('');
      setUrlStatus(
        `Saved "${created.title}" (${created.chunkCount} ${created.chunkCount === 1 ? 'chunk' : 'chunks'}).`
      );
    } catch (err) {
      setUrlError(err.message || 'Failed to fetch and save URL.');
    } finally {
      setUrlSubmitting(false);
    }
  }

  return (
    <section aria-labelledby="ingest-heading">
      <div className="section-heading-row">
        <h2 id="ingest-heading" className="pane-heading">Add Content</h2>
        <span className="hint">Save notes or website URLs to index in SQLite</span>
      </div>

      <div className="add-content-grid">
        {/* Add Note card */}
        <div
          className={`ingest-card ${dragging ? 'dragging' : ''}`}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            loadTextFile(e.dataTransfer.files?.[0]);
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <h3 className="ingest-card-title" style={{ margin: 0 }}>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                <polyline points="14 2 14 8 20 8" />
                <line x1="16" y1="13" x2="8" y2="13" />
              </svg>
              Add Note
            </h3>

            <input
              ref={fileInputRef}
              type="file"
              accept=".txt,.md,.markdown,text/plain"
              hidden
              onChange={(e) => {
                loadTextFile(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              className="link-btn"
              onClick={() => fileInputRef.current?.click()}
            >
              Load .txt/.md
            </button>
          </div>

          <form onSubmit={handleNoteSubmit} noValidate style={{ display: 'flex', flexDirection: 'column', flex: 1 }}>
            <div className="field">
              <label htmlFor="note-title">
                Title <span className="label-optional">(optional)</span>
              </label>
              <input
                id="note-title"
                className="input"
                type="text"
                placeholder="Defaults to first line"
                value={noteTitle}
                onChange={(e) => setNoteTitle(e.target.value)}
                maxLength={160}
                disabled={noteSubmitting}
              />
            </div>

            <div className="field" style={{ flex: 1 }}>
              <label htmlFor="note-content">Note text</label>
              <textarea
                ref={noteInputRef}
                id="note-content"
                className="textarea"
                placeholder="Paste notes, decisions, specs, or snippets..."
                value={noteContent}
                onChange={(e) => setNoteContent(e.target.value)}
                disabled={noteSubmitting}
              />
            </div>

            <div className="form-footer" style={{ marginTop: 'auto', paddingTop: 6 }}>
              <span className="hint">Drag-drop .txt/.md supported</span>
              <button type="submit" className="btn-primary" disabled={noteSubmitting}>
                {noteSubmitting && <span className="spinner" aria-hidden="true" />}
                {noteSubmitting ? 'Saving...' : 'Save Note'}
              </button>
            </div>

            {noteError && (
              <div className="banner banner-error" role="alert">
                {noteError}
              </div>
            )}
            {noteStatus && (
              <div className="banner banner-success" role="status">
                {noteStatus}
              </div>
            )}
          </form>
        </div>

        {/* Add URL card */}
        <div className="ingest-card">
          <h3 className="ingest-card-title">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
              <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
            </svg>
            Add URL
          </h3>

          <form onSubmit={handleUrlSubmit} noValidate style={{ display: 'flex', flexDirection: 'column', flex: 1 }}>
            <div className="field">
              <label htmlFor="url-title">
                Title <span className="label-optional">(optional)</span>
              </label>
              <input
                id="url-title"
                className="input"
                type="text"
                placeholder="Defaults to page title"
                value={urlTitle}
                onChange={(e) => setUrlTitle(e.target.value)}
                maxLength={160}
                disabled={urlSubmitting}
              />
            </div>

            <div className="field">
              <label htmlFor="url-content">Website URL</label>
              <input
                ref={urlInputRef}
                id="url-content"
                className="input"
                type="url"
                placeholder="https://example.com/article"
                value={urlValue}
                onChange={(e) => setUrlValue(e.target.value)}
                disabled={urlSubmitting}
              />
              <p className="hint">
                Fetched server-side with timeout, size limit, and private-network blocking. HTML scripts are stripped.
              </p>
            </div>

            <div className="form-footer" style={{ marginTop: 'auto', paddingTop: 6 }}>
              <span className="hint">HTTP/HTTPS only</span>
              <button type="submit" className="btn-primary" disabled={urlSubmitting}>
                {urlSubmitting && <span className="spinner" aria-hidden="true" />}
                {urlSubmitting ? 'Fetching...' : 'Save URL'}
              </button>
            </div>

            {urlError && (
              <div className="banner banner-error" role="alert">
                {urlError}
              </div>
            )}
            {urlStatus && (
              <div className="banner banner-success" role="status">
                {urlStatus}
              </div>
            )}
          </form>
        </div>
      </div>
    </section>
  );
}
