// src/App.jsx
import React, { useState, useRef, useEffect } from 'react';
import { Calendar as CalendarIcon, FileText, LayoutList, UploadCloud } from 'lucide-react';

import Sidebar from './components/Sidebar';
import CalendarView from './components/CalendarView';
import ExtractionView from './components/ExtractionView';
import PODetailsView from './components/PODetailsView';
import SourceSidebar from './components/SourceSidebar';
import AllPOsView from './components/AllPOsView';

const App = () => {
  const [dbId, setDbId] = useState(null);
  const [file, setFile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);

  const [history, setHistory] = useState([]);
  const [customFields, setCustomFields] = useState([]);
  const [activeSource, setActiveSource] = useState(null);
  const [activeTab, setActiveTab] = useState('calendar');
  const [scrollToField, setScrollToField] = useState(null);

  const fileInputRef = useRef(null);

  useEffect(() => { fetchHistory(); fetchCustomFields(); }, []);

  const fetchHistory = async () => {
    try {
      const res = await fetch('http://localhost:8000/api/pos');
      if (res.ok) setHistory(await res.json());
    } catch (err) { console.error("Failed to load history", err); }
  };

  const fetchCustomFields = async () => {
    try {
      const res = await fetch('http://localhost:8000/api/schema');
      if (res.ok) setCustomFields(await res.json());
    } catch (err) { console.error("Failed to load schema", err); }
  };

  // `silent` is used when we're just re-syncing an already-open PO after an edit,
  // status change, or note (see handleFieldUpdate/handleStatusChange/handleAddNote below).
  // In that case we deliberately do NOT touch `loading`, `result`, or `activeTab` up front —
  // the existing details stay on screen the whole time and are swapped in once the fresh
  // data arrives, so nothing flashes back to the upload screen or a loading state.
  const loadPastPO = async (id, fieldKey = null, { silent = false } = {}) => {
    if (!silent) {
      setLoading(true);
      setResult(null);
      setActiveSource(null);
      setActiveTab('details');
      setScrollToField(null);
    }
    try {
      const res = await fetch(`http://localhost:8000/api/pos/${id}`);
      const data = await res.json();
      setResult(data.extraction_result.profile);
      setFile({ name: data.filename });
      setDbId(data.db_id);
      if (!silent) setActiveTab('details');

      fetchHistory(); 
      if (fieldKey) setScrollToField(fieldKey);
    } catch (err) {
      setError("Failed to load PO details.");
    } finally {
      if (!silent) setLoading(false);
    }
  };

  const handleDeletePO = async (id, e) => {
    e.stopPropagation();
    if (!window.confirm("Are you sure you want to permanently delete this document?")) return;
    try {
      const res = await fetch(`http://localhost:8000/api/pos/${id}`, { method: 'DELETE' });
      if (res.ok) {
        fetchHistory();
        if (dbId === id) {
          setResult(null);
          setFile(null);
          setActiveSource(null);
          setDbId(null);
          setActiveTab('all'); 
        }
      }
    } catch (err) {
      console.error("Network error during deletion:", err);
    }
  };

  const handleFieldUpdate = async (id, field, value, reason = "") => {
    if (!id) return;
    try {
      const res = await fetch(`http://localhost:8000/api/pos/${id}/field`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ field, value, reason })
      });
      if (res.ok) {
        loadPastPO(id, null, { silent: true }); // Re-sync in the background, no flash
      }
    } catch (err) {
      console.error("Network error during update", err);
    }
  };

  // ── FOR FRIEND'S UI: Handle Status Open/Close ──
  const handleStatusChange = async (id, newStatus) => {
    if (!id) return;
    try {
      const res = await fetch(`http://localhost:8000/api/pos/${id}/field`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ field: 'status', value: newStatus, reason: `Status explicitly marked as ${newStatus}` })
      });
      if (res.ok) {
        loadPastPO(id, null, { silent: true }); // Reload to fetch the updated history logs, no flash
      }
    } catch (e) {
      console.error("Status update failed:", e);
    }
  };

  // ── FOR FRIEND'S UI: Handle Custom Manual Notes ──
  const handleAddNote = async (id, noteText) => {
    if (!id || !noteText.trim()) return;
    try {
      const res = await fetch(`http://localhost:8000/api/pos/${id}/note`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ note: noteText.trim() })
      });
      if (res.ok) {
        loadPastPO(id, null, { silent: true }); // Reload to show the new note in the timeline, no flash
      }
    } catch (e) {
      console.error("Adding note failed:", e);
    }
  };

  const handleAnalyze = async (extractionMode = 'primary') => {
    if (!file) return;
    setLoading(true); setError(null); setActiveSource(null);
    const formData = new FormData();
    formData.append('file', file);
    formData.append('extraction_mode', extractionMode); 
    try {
      const response = await fetch('http://localhost:8000/api/upload', { method: 'POST', body: formData });
      const data = await response.json();
      if (response.ok && data.extraction_result?.status === "success") {
        setResult(data.extraction_result.profile);
        setDbId(data.db_id);
        fetchHistory(); 
      } else {
        setError(data.extraction_result?.message || "Failed to process.");
      }
    } catch (err) {
      setError("Unexpected error occurred.");
    } finally {
      setLoading(false);
    }
  };

  const handleFileSelection = (selectedFile) => {
    if (selectedFile.type !== "application/pdf") return setError("Valid PDF required.");
    setFile(selectedFile);
    setError(null);
    setResult(null);
    setActiveSource(null);
    setActiveTab('extraction'); 
    setDbId(null);
  };

  const TABS = [
    { id: 'calendar',   label: 'Deadlines',   Icon: CalendarIcon },
    { id: 'all',        label: 'All POs',     Icon: LayoutList   },
    { id: 'extraction', label: 'New Upload',  Icon: UploadCloud  },
  ];

  if (dbId || result) {
    TABS.push({ id: 'details', label: 'PO Details', Icon: FileText });
  }

  const tabBtn = (active) => ({
    display: 'flex', alignItems: 'center', gap: 6,
    padding: '7px 18px', borderRadius: 8, border: 'none', cursor: 'pointer',
    fontSize: 13, fontWeight: 500, transition: 'all 0.18s',
    background: active ? 'linear-gradient(to bottom, #404040, #303030)' : 'transparent',
    color: active ? '#fff' : '#737373',
    boxShadow: active ? '0 2px 8px rgba(0,0,0,0.4), inset 0 1px 0 rgba(255,255,255,0.06)' : 'none',
  });

  return (
    <div style={{ display: 'flex', height: '100vh', overflow: 'hidden', background: '#0a0a0a', color: '#e5e5e5', fontFamily: 'system-ui, sans-serif' }}>
      <Sidebar
        history={history}
        onNewUpload={() => {
          setResult(null);
          setFile(null);
          setActiveSource(null);
          setActiveTab('extraction');
          setDbId(null);
        }}
        onLoadPO={loadPastPO}
        onDeletePO={handleDeletePO}
      />

      <main style={{
        flex: 1, minWidth: 480,
        display: 'flex', flexDirection: 'column',
        overflowY: 'auto', overflowX: 'hidden',
        background: 'linear-gradient(135deg, #101012 0%, #0d0d0f 50%, #0a0a0c 100%)',
        padding: '28px 40px',
      }}>
        <header style={{ marginBottom: 28, display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0 }}>
          <div>
            <h1 style={{
              margin: 0, marginBottom: 4, fontSize: 26, fontWeight: 600, letterSpacing: '-0.02em',
              background: 'linear-gradient(to right, #fff, #a3a3a3)',
              WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent',
            }}>
              Workspace
            </h1>
            <p style={{ margin: 0, fontSize: 12.5, color: '#737373' }}>Enterprise Hybrid Pipeline</p>
          </div>

          <div style={{
            display: 'flex', gap: 3, borderRadius: 11,
            border: '1px solid rgba(255,255,255,0.06)',
            background: 'rgba(18,18,18,0.7)', padding: 4,
          }}>
            {TABS.map(({ id, label, Icon }) => (
              <button 
                key={id} 
                onClick={() => {
                  if (id === 'extraction') {
                    setResult(null);
                    setFile(null);
                    setDbId(null);
                    setActiveSource(null);
                  }
                  setActiveTab(id);
                }} 
                style={tabBtn(activeTab === id)}
              >
                <Icon size={14} /> {label}
              </button>
            ))}
          </div>
        </header>

        <div style={{ flex: 1 }}>
          {activeTab === 'calendar' && (
            <CalendarView onSelectEvent={loadPastPO} />
          )}
          {activeTab === 'all' && (
            <AllPOsView
              history={history}
              onLoadPO={loadPastPO}
              onDeletePO={handleDeletePO}
            />
          )}
          
          {activeTab === 'extraction' && (
            <ExtractionView
              file={file}
              error={error}
              fileInputRef={fileInputRef}
              handleFileSelection={handleFileSelection}
              loadPastPO={loadPastPO}
            />
          )}

          {activeTab === 'details' && (
            <PODetailsView
              result={result}
              loading={loading}
              setActiveSource={setActiveSource}
              dbId={dbId}
              onUpdate={handleFieldUpdate}
              onStatusChange={handleStatusChange}
              onAddNote={handleAddNote}
              customFields={customFields}
              scrollToField={scrollToField}
              onScrollToFieldDone={() => setScrollToField(null)}
            />
          )}
        </div>
      </main>

      {activeSource && dbId && (
        <>
          <div onClick={() => setActiveSource(null)} style={{ position: 'fixed', inset: 0, zIndex: 40, background: 'rgba(0,0,0,0.35)', backdropFilter: 'blur(1px)', animation: 'fadeIn 0.2s ease' }} />
          <div style={{ position: 'fixed', top: 0, right: 0, bottom: 0, zIndex: 50, width: 600, display: 'flex', flexDirection: 'column' }}>
            <SourceSidebar activeSource={activeSource} onClose={() => setActiveSource(null)} dbId={dbId} />
          </div>
        </>
      )}

      <style>{`@keyframes fadeIn { from { opacity:0 } to { opacity:1 } }`}</style>
    </div>
  );
};

export default App;