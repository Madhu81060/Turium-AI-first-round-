import { useMemo, useRef, useState } from 'react';
import { IngestPanel } from './components/IngestPanel.jsx';
import { ItemList } from './components/ItemList.jsx';
import { ItemPreviewModal, SettingsModal } from './components/Modals.jsx';
import { QueryPanel } from './components/QueryPanel.jsx';
import { Sidebar } from './components/Sidebar.jsx';
import { useKnowledgeBase } from './hooks/useKnowledgeBase.js';
import { useQuery } from './hooks/useQuery.js';

export default function App() {
  const {
    items,
    mode,
    loading,
    loadError,
    deletingId,
    addItem,
    removeItem,
  } = useKnowledgeBase();

  const query = useQuery();

  const [activeNav, setActiveNav] = useState('items');
  const [selectedItem, setSelectedItem] = useState(null);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const centerRef = useRef(null);
  const noteInputRef = useRef(null);
  const urlInputRef = useRef(null);

  const counts = useMemo(() => {
    let notes = 0;
    let urls = 0;
    let chunks = 0;
    for (const item of items) {
      if (item.sourceType === 'note') notes += 1;
      if (item.sourceType === 'url') urls += 1;
      chunks += item.chunkCount || 0;
    }
    return { all: items.length, notes, urls, chunks };
  }, [items]);

  const listFilter =
    activeNav === 'filter-note'
      ? 'note'
      : activeNav === 'filter-url'
        ? 'url'
        : 'all';

  function focusInput(target) {
    centerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    window.setTimeout(() => {
      if (target === 'url') {
        urlInputRef.current?.focus();
      } else {
        noteInputRef.current?.focus();
      }
    }, 80);
  }

  function handleSelectNav(navKey) {
    setActiveNav(navKey);
    if (navKey === 'note') {
      focusInput('note');
    } else if (navKey === 'url') {
      focusInput('url');
    }
  }

  function handleOpenSourceItem(itemId) {
    const found = items.find((item) => item.id === itemId);
    if (found) {
      setSelectedItem(found);
    }
  }

  return (
    <div className="app-shell">
      <Sidebar
        activeNav={activeNav}
        onSelectNav={handleSelectNav}
        counts={counts}
        mode={mode}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      <main className="center-pane" ref={centerRef}>
        <IngestPanel
          onAdd={addItem}
          noteInputRef={noteInputRef}
          urlInputRef={urlInputRef}
        />

        <ItemList
          items={items}
          filter={listFilter}
          loading={loading}
          loadError={loadError}
          deletingId={deletingId}
          onSelectItem={setSelectedItem}
          onDelete={removeItem}
          onAddNew={() => focusInput('note')}
        />
      </main>

      <QueryPanel
        itemCount={items.length}
        mode={mode}
        messages={query.messages}
        loading={query.loading}
        onAsk={query.ask}
        onClear={query.clear}
        onOpenSourceItem={handleOpenSourceItem}
      />

      <ItemPreviewModal
        item={selectedItem}
        onClose={() => setSelectedItem(null)}
        onDelete={removeItem}
        deleting={selectedItem ? deletingId === selectedItem.id : false}
      />

      <SettingsModal
        open={settingsOpen}
        mode={mode}
        onClose={() => setSettingsOpen(false)}
      />
    </div>
  );
}
