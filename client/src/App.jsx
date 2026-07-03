// src/App.jsx
import React, { useState, useRef, useEffect } from 'react';
import { Calendar as CalendarIcon, FileText, LayoutList, UploadCloud, Edit2, Check, X } from 'lucide-react';

import Sidebar from './components/Sidebar';
import CalendarView from './components/CalendarView';
import ExtractionView from './components/ExtractionView';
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
  const [poName, setPoName] = useState('');
  const [poNameEditing, setPoNameEditing] = useState(false);
  const [poNameTemp, setPoNameTemp] = useState('');

  const fileInputRef = useRef(null);

  useEffect(() => { fetchHistory(); fetchCustomFields(); }, []);

  useEffect(() => {
    const name = result?._po_name || file?.name || '';
    setPoName(name);
    setPoNameEditing(false);
  }, [result, file]);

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

  const loadPastPO = async (id, fieldKey = null) => {
    setLoading(true);
    setResult(null);
    setActiveSource(null);
    // ── ONLY SWITCH TO DETAILS ONCE RESULT IS FETCHING ──
    setActiveTab('details');
    setScrollToField(null);
    try {
      const res = await fetch(`http://localhost:8000/api/pos/${id}`);
      const data = await res.json();
      setResult(data.extraction_result.profile);
      setFile({ name: data.filename });
      setDbId(data.db_id);
      fetchHistory();

      if (fieldKey) setScrollToField(fieldKey);
    } catch (err) {
      setError("Failed to load PO details.");
    } finally {
      setLoading(false);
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
          setActiveTab('all'); // Go back to All POs if the current one is deleted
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
        setResult(prev => {
          if (field === "_deep_analysis") {
            return { ...prev, _deep_analysis: value };
          }
          if (field === "_po_name") {
            return { ...prev, _po_name: value };
          }
          const oldVal = prev[field]?.value;
          const currentHistory = prev[field]?.history || [];

          const newActionLogEntry = {
            action_type: 'MANUAL_EDIT',
            description: `User manually updated ${field}`,
            field: field,
            old_value: oldVal,
            new_value: value,
            reason: reason,
            timestamp: new Date().toISOString()
          };

          const currentActionLog = prev.action_log || [];
          return {
            ...prev,
            [field]: {
              ...prev[field],
              value,
              history: [...currentHistory, {
                old_value: oldVal,
                new_value: value,
                reason: reason,
                timestamp: new Date().toISOString()
              }]
            },
            action_log: [newActionLogEntry, ...currentActionLog]
          };
        });
        fetchHistory(); 
      }
    } catch (err) {
      console.error("Network error during update", err);
    }
  };

  const handleStatusChange = async (id, newStatus) => {
    try {
      const res = await fetch(`http://localhost:8000/api/pos/${id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus })
      });
      if (res.ok) {
        const data = await res.json();
        setResult(prev => ({
          ...prev,
          _meta: { ...prev._meta, status: data.new_status, actions_history: data.actions_history }
        }));
        fetchHistory();
      }
    } catch (err) {
      console.error("Failed to update status", err);
    }
  };

  const handleAddNote = async (id, noteText) => {
    try {
      const res = await fetch(`http://localhost:8000/api/pos/${id}/notes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ note: noteText })
      });
      if (res.ok) {
        const data = await res.json();
        setResult(prev => ({
          ...prev,
          _meta: { ...prev._meta, actions_history: data.actions_history }
        }));
      }
    } catch (err) {
      console.error("Failed to add note", err);
    }
  };

  const handleAddCustomDate = async (id, date, description) => {
    if (!id) return;
    try {
      const res = await fetch(`http://localhost:8000/api/pos/${id}/custom-dates`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ date, description })
      });
      if (res.ok) {
        const data = await res.json();
        // Keep the currently loaded PO's result in sync if it's the one being edited
        if (dbId === id) {
          setResult(prev => prev ? ({
            ...prev,
            _custom_dates: data.custom_dates,
            _meta: { ...prev._meta, actions_history: data.actions_history }
          }) : prev);
        }
        fetchHistory();
      }
      return res.ok;
    } catch (err) {
      console.error("Failed to add custom date", err);
      return false;
    }
  };

  const handleDeleteCustomDate = async (id, customDateId) => {
    if (!id) return;
    try {
      const res = await fetch(`http://localhost:8000/api/pos/${id}/custom-dates/${customDateId}`, {
        method: 'DELETE'
      });
      if (res.ok) {
        const data = await res.json();
        if (dbId === id) {
          setResult(prev => prev ? ({ ...prev, _custom_dates: data.custom_dates }) : prev);
        }
        fetchHistory();
      }
    } catch (err) {
      console.error("Failed to delete custom date", err);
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
    // ── KEEP USER ON EXTRACTION TAB DURING UPLOAD & PROCESSING ──
    setActiveTab('extraction'); 
    setDbId(null);
  };

  // ── DYNAMIC TABS LOGIC ──
  const TABS = [
    { id: 'calendar',   label: 'Deadlines',   Icon: CalendarIcon },
    { id: 'all',        label: 'All POs',     Icon: LayoutList   },
    { id: 'extraction', label: 'Extraction',  Icon: UploadCloud  },
  ];

  // Only show the "PO Details" tab if a document is currently active
  if (dbId || result) {
    TABS.push({ id: 'details', label: 'PO Details', Icon: FileText });
  }

  const tabBtn = (active) => ({
    display: 'flex', alignItems: 'center', gap: 6,
    padding: '7px 18px', borderRadius: 8, border: 'none', cursor: 'pointer',
    fontSize: 13, fontWeight: 500, transition: 'all 0.18s',
    background: active
      ? 'linear-gradient(to bottom, #404040, #303030)'
      : 'transparent',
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

        {/* ── PO NAME BANNER ── only shown when a PO is loaded */}
        {file && (
          <div style={{
            marginBottom: 20, padding: '12px 20px',
            background: 'rgba(255,255,255,0.02)',
            border: '1px solid rgba(255,255,255,0.07)',
            borderRadius: 14, display: 'flex', alignItems: 'center', gap: 12,
          }}>
            <FileText size={15} style={{ color: '#7B61FF', flexShrink: 0 }} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 10, fontWeight: 700, color: '#525252', letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: 3 }}>
                PO Name
              </div>
              {poNameEditing ? (
                <input
                  autoFocus
                  value={poNameTemp}
                  onChange={e => setPoNameTemp(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter') {
                      const trimmed = poNameTemp.trim();
                      if (trimmed) {
                        setPoName(trimmed);
                        handleFieldUpdate(dbId, '_po_name', trimmed);
                      }
                      setPoNameEditing(false);
                    }
                    if (e.key === 'Escape') setPoNameEditing(false);
                  }}
                  style={{
                    background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(123,97,255,0.4)',
                    borderRadius: 8, color: '#fff', fontSize: 14, fontWeight: 600,
                    padding: '4px 10px', width: '100%', outline: 'none', boxSizing: 'border-box',
                  }}
                />
              ) : (
                <div style={{ fontSize: 14, fontWeight: 600, color: '#e5e5e5', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {poName || file.name}
                </div>
              )}
            </div>
            {poNameEditing ? (
              <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                <button
                  onClick={() => {
                    const trimmed = poNameTemp.trim();
                    if (trimmed) {
                      setPoName(trimmed);
                      handleFieldUpdate(dbId, '_po_name', trimmed);
                    }
                    setPoNameEditing(false);
                  }}
                  style={{ width: 28, height: 28, borderRadius: 7, background: 'rgba(123,97,255,0.15)', border: '1px solid rgba(123,97,255,0.4)', color: '#7B61FF', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                ><Check size={13} /></button>
                <button
                  onClick={() => setPoNameEditing(false)}
                  style={{ width: 28, height: 28, borderRadius: 7, background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.1)', color: '#737373', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                ><X size={13} /></button>
              </div>
            ) : (
              <button
                onClick={() => { setPoNameTemp(poName || file.name); setPoNameEditing(true); }}
                style={{ width: 28, height: 28, borderRadius: 7, background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.07)', color: '#525252', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, transition: 'all 0.15s' }}
                onMouseEnter={e => { e.currentTarget.style.background='rgba(123,97,255,0.12)'; e.currentTarget.style.color='#7B61FF'; e.currentTarget.style.borderColor='rgba(123,97,255,0.4)'; }}
                onMouseLeave={e => { e.currentTarget.style.background='rgba(255,255,255,0.03)'; e.currentTarget.style.color='#525252'; e.currentTarget.style.borderColor='rgba(255,255,255,0.07)'; }}
              ><Edit2 size={13} /></button>
            )}
          </div>
        )}

        <div style={{ flex: 1 }}>
          {activeTab === 'calendar' && (
            <CalendarView
              onSelectEvent={loadPastPO}
              poList={history}
              onAddCustomDate={handleAddCustomDate}
            />
          )}
          {activeTab === 'all' && (
            <AllPOsView
              history={history}
              onLoadPO={loadPastPO}
              onDeletePO={handleDeletePO}
            />
          )}
          
          {(activeTab === 'extraction' || activeTab === 'details') && (
            <ExtractionView
              file={file}
              loading={loading}
              error={error}
              result={result}
              fileInputRef={fileInputRef}
              handleFileSelection={handleFileSelection}
              handleAnalyze={handleAnalyze}
              setActiveSource={setActiveSource}
              dbId={dbId}
              onUpdate={handleFieldUpdate}
              onStatusChange={handleStatusChange}
              onAddNote={handleAddNote}
              onAddCustomDate={handleAddCustomDate}
              onDeleteCustomDate={handleDeleteCustomDate}
              customFields={customFields}
              scrollToField={scrollToField}
              onScrollToFieldDone={() => setScrollToField(null)}
              loadPastPO={loadPastPO}
            />
          )}
        </div>
      </main>

      {activeSource && dbId && (
        <>
          <div
            onClick={() => setActiveSource(null)}
            style={{
              position: 'fixed', inset: 0, zIndex: 40,
              background: 'rgba(0,0,0,0.35)', backdropFilter: 'blur(1px)',
              animation: 'fadeIn 0.2s ease',
            }}
          />
          <div style={{
            position: 'fixed', top: 0, right: 0, bottom: 0,
            zIndex: 50, width: 600,
            display: 'flex', flexDirection: 'column',
          }}>
            <SourceSidebar
              activeSource={activeSource}
              onClose={() => setActiveSource(null)}
              dbId={dbId}
            />
          </div>
        </>
      )}

      <style>{`@keyframes fadeIn { from { opacity:0 } to { opacity:1 } }`}</style>
    </div>
  );
};

export default App;