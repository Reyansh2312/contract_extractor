// src/components/ExtractionView.jsx
import React, { useState } from 'react';
import { UploadCloud, FileText, Sparkles, Zap, RefreshCw } from 'lucide-react';

// ── This is the dedicated "New Upload" section: picking a file and running the
// extraction pipeline. It intentionally knows nothing about an already-processed
// PO's details — that lives in PODetailsView. Once the pipeline finishes, it hands
// off to loadPastPO(dbId), which switches the app over to the "PO Details" tab.
const ExtractionView = ({ file, error, fileInputRef, handleFileSelection, loadPastPO }) => {
  const [extractionMode, setExtractionMode] = useState('primary');
  const [pipelineProgress, setPipelineProgress] = useState(0);
  const [pipelineStatus, setPipelineStatus] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);
  const [localError, setLocalError] = useState(null);

  const runPipeline = async () => {
    if (!file) return;
    setIsProcessing(true); setPipelineProgress(5); setPipelineStatus("Initializing Pipeline..."); setLocalError(null);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('extraction_mode', extractionMode);
      const res = await fetch('http://localhost:8000/api/upload', { method: 'POST', body: formData });
      const data = await res.json();

      if (data.cached && !data.needs_deep_upgrade) {
        setIsProcessing(false);
        if (loadPastPO && data.db_id) loadPastPO(data.db_id);
        return;
      }
      const taskId = data.task_id;
      const interval = setInterval(async () => {
        const statusRes = await fetch(`http://localhost:8000/api/upload-status/${taskId}`);
        const statusData = await statusRes.json();
        setPipelineStatus(statusData.status); setPipelineProgress(statusData.progress);
        if (statusData.progress >= 100 || statusData.progress === -1) {
            clearInterval(interval); setIsProcessing(false);
            if (statusData.progress === 100) {
               if (loadPastPO && statusData.db_id) loadPastPO(statusData.db_id);
            } else { setLocalError(statusData.status); }
        }
      }, 800);
    } catch (err) {
      console.error(err); setPipelineStatus("Error occurred connecting to server."); setLocalError("Error occurred connecting to server."); setIsProcessing(false);
    }
  };

  return (
    <div className="animate-in fade-in duration-500" style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
      <div onClick={() => !isProcessing && fileInputRef.current.click()} className={`group relative overflow-hidden rounded-2xl border-2 border-dashed border-white/10 bg-white/[0.01] backdrop-blur-xl px-10 py-24 text-center transition-all duration-300 ${!isProcessing ? 'cursor-pointer hover:border-indigo-500/40 hover:bg-white/[0.02]' : ''}`} style={{ borderRadius: 24 }}>
        <input ref={fileInputRef} type="file" accept=".pdf" className="hidden" onChange={(e) => handleFileSelection(e.target.files[0])} />
        <div className="relative max-w-lg mx-auto">
          {!isProcessing ? (
            <>
              <UploadCloud size={48} className="mx-auto mb-6 text-indigo-400" />
              <h3 className="mb-2 text-2xl font-bold tracking-tight text-white">{file ? file.name : "Upload Purchase Order"}</h3>

              {file && (
                <div onClick={(e) => e.stopPropagation()} className="mt-8 flex flex-col items-center gap-6">
                  <div className="flex w-full gap-4">
                    <button type="button" onClick={(e) => { e.stopPropagation(); setExtractionMode('primary'); }} style={{ flex: 1, borderRadius: 16, padding: '16px', textAlign: 'left', cursor: 'pointer', background: extractionMode === 'primary' ? 'rgba(99,102,241,0.1)' : 'rgba(255,255,255,0.02)', border: `1px solid ${extractionMode === 'primary' ? 'rgba(99,102,241,0.4)' : 'rgba(255,255,255,0.08)'}`, transition: 'all 0.2s', boxShadow: extractionMode === 'primary' ? '0 4px 20px rgba(99,102,241,0.15)' : 'none' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}><FileText size={16} color={extractionMode === 'primary' ? '#818cf8' : '#71717a'} /><span style={{ fontSize: 13, fontWeight: 700, color: extractionMode === 'primary' ? '#e0e7ff' : '#a1a1aa' }}>Primary Fields</span></div>
                      <div style={{ fontSize: 11, color: '#71717a', lineHeight: 1.5 }}>Extracts 10 core fields. Fast & cost-effective. <br /> Estimated time: 30s</div>
                    </button>
                    <button type="button" onClick={(e) => { e.stopPropagation(); setExtractionMode('deep'); }} style={{ flex: 1, borderRadius: 16, padding: '16px', textAlign: 'left', cursor: 'pointer', background: extractionMode === 'deep' ? 'rgba(168,85,247,0.1)' : 'rgba(255,255,255,0.02)', border: `1px solid ${extractionMode === 'deep' ? 'rgba(168,85,247,0.4)' : 'rgba(255,255,255,0.08)'}`, transition: 'all 0.2s', boxShadow: extractionMode === 'deep' ? '0 4px 20px rgba(168,85,247,0.15)' : 'none' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}><Sparkles size={16} color={extractionMode === 'deep' ? '#c084fc' : '#71717a'} /><span style={{ fontSize: 13, fontWeight: 700, color: extractionMode === 'deep' ? '#f3e8ff' : '#a1a1aa' }}>Deep Analysis</span></div>
                      <div style={{ fontSize: 11, color: '#71717a', lineHeight: 1.5 }}>Adds deadlines, anomaly detection & PO-specific fields. <br/>Estimated time: 90s</div>
                    </button>
                  </div>
                  <button onClick={(e) => { e.stopPropagation(); runPipeline(); }} className="mac-btn-primary w-full py-4 rounded-xl text-base font-bold flex items-center justify-center gap-2 shadow-xl shadow-indigo-500/20 hover:shadow-indigo-500/40"><Zap size={18} /> Start AI Pipeline</button>
                </div>
              )}
            </>
          ) : (
            <div className="mt-8">
              <RefreshCw size={36} className="mx-auto mb-6 text-indigo-400 animate-spin" />
              <h3 className="mb-6 text-xl font-bold tracking-tight text-white">Processing Document...</h3>
              <div className="w-full bg-black/40 p-6 rounded-2xl border border-white/10 backdrop-blur-md">
                <div className="flex justify-between mb-3">
                  <span className="text-sm font-medium text-zinc-300">{pipelineStatus}</span>
                  <span className="text-sm font-bold text-indigo-400">{pipelineProgress}%</span>
                </div>
                <div className="h-3 w-full bg-white/5 rounded-full overflow-hidden border border-white/10 relative">
                  <div className="absolute top-0 left-0 h-full bg-gradient-to-r from-indigo-500 via-purple-500 to-pink-500 transition-all duration-700 ease-out" style={{ width: `${pipelineProgress}%` }} />
                </div>
                <div className="flex justify-between mt-4 text-[10px] uppercase tracking-wider font-bold text-zinc-500">
                  <span className={pipelineProgress >= 10 ? "text-indigo-400" : ""}>Chunking</span>
                  <span className={pipelineProgress >= 30 ? "text-purple-400" : ""}>Gemini & Groq</span>
                  <span className={pipelineProgress >= 75 ? "text-pink-400" : ""}>Deep Learning</span>
                </div>
              </div>
            </div>
          )}
          {(localError || error) && <div className="mt-6 text-red-400 text-sm font-medium p-3 bg-red-500/10 rounded-lg border border-red-500/20">{localError || error}</div>}
        </div>
      </div>
    </div>
  );
};

export default ExtractionView;
