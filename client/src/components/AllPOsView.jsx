// src/components/AllPOsView.jsx
import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  FileText, Trash2, Search, AlertTriangle, CheckCircle, Clock,
  ChevronRight, ChevronDown, ExternalLink, Filter, X, Calendar
} from 'lucide-react';
import { parseAiDate, getDaysLeft, getDeadlineColor } from '../utils/helpers.js';

// ── Status pill (expiry-based) ────────────────────────────────────────────────
const ExpiryPill = ({ status, daysLeft, hasDate }) => {
  if (status === 'Closed') {
    return (
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 10.5, background: 'rgba(255,255,255,0.05)', color: 'rgba(255,255,255,0.4)', padding: '3px 10px', borderRadius: 99, fontWeight: 600, border: '1px solid rgba(255,255,255,0.08)' }}>
        <CheckCircle size={10} /> Closed
      </span>
    );
  }
  if (!hasDate) {
    return (
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 10.5, background: 'rgba(255,255,255,0.05)', color: 'rgba(255,255,255,0.5)', padding: '3px 10px', borderRadius: 99, fontWeight: 600, border: '1px solid rgba(255,255,255,0.08)' }}>
        <Clock size={10} /> No expiry
      </span>
    );
  }
  const isExpired = daysLeft < 0;
  const isUrgent  = daysLeft >= 0 && daysLeft <= 30;
  const color  = getDeadlineColor(daysLeft);
  const bg     = isExpired ? 'rgba(239,68,68,0.1)' : isUrgent ? 'rgba(245,158,11,0.1)' : 'rgba(16,185,129,0.1)';
  const border = isExpired ? 'rgba(239,68,68,0.2)' : isUrgent ? 'rgba(245,158,11,0.2)' : 'rgba(16,185,129,0.2)';
  const Icon   = isExpired ? AlertTriangle : isUrgent ? Clock : CheckCircle;
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 10.5, background: bg, color, padding: '3px 10px', borderRadius: 99, fontWeight: 700, border: `1px solid ${border}` }}>
      <Icon size={10} />
      {isExpired ? `Expired ${Math.abs(daysLeft)}d` : `${daysLeft}d left`}
    </span>
  );
};

// ── Inline action history panel ───────────────────────────────────────────────
const ACTION_ICONS = {
  UPLOAD: '📤', AI_EXTRACTION: '🤖', AI_EXTRACTION_UPGRADE: '⚡',
  MANUAL_EDIT: '✍️', NOTE: '💬', STATUS_CHANGE: '🔄',
  CUSTOM_FIELD_ADDED: '✨', CUSTOM_FIELD_UPDATED: '🔁', FIELD_DELETED: '🗑️',
  Uploaded: '📤',
};

const InlineHistory = ({ actions }) => {
  if (!actions || actions.length === 0) {
    return (
      <div style={{ padding: '16px 20px', color: 'rgba(255,255,255,0.35)', fontSize: 12, fontStyle: 'italic' }}>
        No action history recorded for this PO.
      </div>
    );
  }
  return (
    <div style={{ padding: '12px 20px 16px', display: 'flex', flexDirection: 'column', gap: 0, borderTop: '1px solid rgba(255,255,255,0.05)', background: 'rgba(0,0,0,0.15)' }}>
      <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'rgba(255,255,255,0.35)', marginBottom: 10 }}>
        Action History — {actions.length} event{actions.length !== 1 ? 's' : ''}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 260, overflowY: 'auto' }}>
        {[...actions].reverse().map((act, i) => (
          <div key={i} style={{ display: 'flex', gap: 10, alignItems: 'flex-start', padding: '8px 10px', borderRadius: 10, background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.04)' }}>
            <span style={{ fontSize: 15, flexShrink: 0, lineHeight: 1.4 }}>{ACTION_ICONS[act.action_type] || '📋'}</span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 12, fontWeight: 600, color: '#e5e5e5' }}>{act.description}</div>
              {act.reason && (
                <div style={{ fontSize: 11, color: 'rgba(251,191,36,0.8)', fontStyle: 'italic', marginTop: 2 }}>
                  Reason: {act.reason}
                </div>
              )}
              <div style={{ fontSize: 10, color: 'rgba(255,255,255,0.3)', marginTop: 3 }}>
                {new Date(act.timestamp + (act.timestamp?.endsWith('Z') ? '' : 'Z')).toLocaleString('en-IN')}
                {act.field && <span style={{ marginLeft: 6, color: 'rgba(123,97,255,0.7)' }}>· {act.field}</span>}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

// ── Main component ────────────────────────────────────────────────────────────
const STATUS_FILTERS = [
  { id: 'all',      label: 'All' },
  { id: 'complete', label: 'Complete' },
  { id: 'missing',  label: 'Missing Fields' },
  { id: 'closed',   label: 'Closed' },
];

const AllPOsView = ({ history, onLoadPO, onDeletePO }) => {
  const [search,         setSearch]         = useState('');
  const [statusFilter,   setStatusFilter]   = useState('all');
  const [dateFrom,       setDateFrom]       = useState('');
  const [dateTo,         setDateTo]         = useState('');
  const [expandedId,     setExpandedId]     = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

  // Enrich
  const enriched = history.map(po => {
    const parsedDate = parseAiDate(po.lapse_expiry_date, po.effective_date);
    const daysLeft   = parsedDate ? getDaysLeft(parsedDate) : null;
    return { ...po, parsedDate, daysLeft, hasDate: parsedDate !== null };
  });

  const sorted = [...enriched].sort((a, b) => b.id - a.id);

  // Apply all filters together
  const filtered = sorted.filter(po => {
    // Text search
    if (search.trim()) {
      const q = search.toLowerCase();
      const match =
        (po.po_number   || '').toLowerCase().includes(q) ||
        (po.vendor_name || '').toLowerCase().includes(q) ||
        (po.filename    || '').toLowerCase().includes(q);
      if (!match) return false;
    }

    // Status filter
    if (statusFilter === 'complete'  && po.has_missing_fields)              return false;
    if (statusFilter === 'missing'   && !po.has_missing_fields)             return false;
    if (statusFilter === 'closed'    && po.status !== 'Closed')             return false;

    // Date range — checks both effective_date and lapse_expiry_date
    if (dateFrom || dateTo) {
      const dates = [po.effective_date, po.lapse_expiry_date]
        .filter(Boolean)
        .map(d => parseAiDate(d, null))
        .filter(Boolean);
      if (dates.length === 0) return false;
      if (dateFrom && !dates.some(d => d >= new Date(dateFrom))) return false;
      if (dateTo   && !dates.some(d => d <= new Date(dateTo + 'T23:59:59'))) return false;
    }

    return true;
  });

  const hasActiveFilters = search || statusFilter !== 'all' || dateFrom || dateTo;

  const clearAllFilters = () => {
    setSearch(''); setStatusFilter('all'); setDateFrom(''); setDateTo('');
  };

  const handleDeleteClick = (id, e) => { e.stopPropagation(); setConfirmDeleteId(id); };
  const confirmDelete = (e) => {
    e.stopPropagation();
    onDeletePO(confirmDeleteId, { stopPropagation: () => {} });
    setConfirmDeleteId(null);
  };

  const toggleExpand = (id, e) => {
    e.stopPropagation();
    setExpandedId(prev => prev === id ? null : id);
  };

  // Stats
  const totalCount   = history.length;
  const expiredCount = enriched.filter(p => p.hasDate && p.daysLeft < 0).length;
  const urgentCount  = enriched.filter(p => p.hasDate && p.daysLeft >= 0 && p.daysLeft <= 30).length;
  const missingCount = enriched.filter(p => p.has_missing_fields).length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20, flex: 1 }}>

      {/* Stats row */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 14 }}>
        {[
          { label: 'Total POs',      value: totalCount,   color: '#7B61FF' },
          { label: 'Expired',        value: expiredCount, color: '#EF4444' },
          { label: 'Urgent (≤30d)',  value: urgentCount,  color: '#F59E0B' },
          { label: 'Missing Fields', value: missingCount, color: 'rgba(255,255,255,0.45)' },
        ].map(s => (
          <div key={s.label} className="mac-glass-card" style={{ padding: '14px 18px', borderLeft: `3px solid ${s.color}`, borderRadius: 16 }}>
            <div style={{ fontSize: 24, fontWeight: 800, color: s.color, lineHeight: 1, fontFamily: 'monospace' }}>{s.value}</div>
            <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.65)', marginTop: 6, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em' }}>{s.label}</div>
          </div>
        ))}
      </div>

      {/* ── Filter bar ── */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>

        {/* Row 1: search + clear */}
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <div style={{ position: 'relative', flex: 1 }}>
            <Search size={14} style={{ position: 'absolute', left: 13, top: '50%', transform: 'translateY(-50%)', color: 'rgba(255,255,255,0.35)', pointerEvents: 'none' }} />
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search by PO number, vendor name, or filename…"
              className="mac-glass-input"
              style={{ width: '100%', boxSizing: 'border-box', paddingLeft: 36, height: 40 }}
            />
            {search && (
              <button onClick={() => setSearch('')} style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: 'rgba(255,255,255,0.4)', cursor: 'pointer', fontSize: 16, lineHeight: 1 }}>×</button>
            )}
          </div>
          {hasActiveFilters && (
            <button onClick={clearAllFilters} style={{ display: 'flex', alignItems: 'center', gap: 5, padding: '0 12px', height: 40, borderRadius: 10, background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.2)', color: '#ef4444', fontSize: 12, fontWeight: 600, cursor: 'pointer', flexShrink: 0, whiteSpace: 'nowrap' }}>
              <X size={12} /> Clear filters
            </button>
          )}
        </div>

        {/* Row 2: status chips + date range */}
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          {/* Status pills */}
          <div style={{ display: 'flex', gap: 6, background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.07)', borderRadius: 10, padding: 4 }}>
            {STATUS_FILTERS.map(f => (
              <button
                key={f.id}
                onClick={() => setStatusFilter(f.id)}
                style={{
                  padding: '4px 12px', borderRadius: 7, fontSize: 12, fontWeight: 600, cursor: 'pointer', border: 'none',
                  background: statusFilter === f.id ? 'rgba(123,97,255,0.25)' : 'transparent',
                  color: statusFilter === f.id ? '#a78bfa' : 'rgba(255,255,255,0.45)',
                  transition: 'all 0.15s',
                }}
              >{f.label}</button>
            ))}
          </div>

          {/* Date range */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginLeft: 'auto' }}>
            <Calendar size={13} style={{ color: 'rgba(255,255,255,0.35)', flexShrink: 0 }} />
            <input
              type="date"
              value={dateFrom}
              onChange={e => setDateFrom(e.target.value)}
              className="mac-glass-input"
              style={{ padding: '4px 10px', fontSize: 12, colorScheme: 'dark', height: 34, width: 140 }}
              title="Effective/expiry date from"
            />
            <span style={{ color: 'rgba(255,255,255,0.3)', fontSize: 12 }}>–</span>
            <input
              type="date"
              value={dateTo}
              onChange={e => setDateTo(e.target.value)}
              className="mac-glass-input"
              style={{ padding: '4px 10px', fontSize: 12, colorScheme: 'dark', height: 34, width: 140 }}
              title="Effective/expiry date to"
            />
          </div>
        </div>
      </div>

      {/* Result count */}
      <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.4)', display: 'flex', alignItems: 'center', gap: 8 }}>
        <span style={{ fontWeight: 700, color: filtered.length > 0 ? '#a78bfa' : 'rgba(255,255,255,0.3)', fontSize: 14 }}>{filtered.length}</span>
        <span>of {totalCount} PO{totalCount !== 1 ? 's' : ''} match{filtered.length === 1 ? 'es' : ''}</span>
        {hasActiveFilters && <span style={{ color: 'rgba(255,255,255,0.25)' }}>· filters active</span>}
      </div>

      {/* Table */}
      <div className="mac-glass-card" style={{ overflow: 'hidden', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 20 }}>

        {/* Column headers */}
        <div style={{ display: 'grid', gridTemplateColumns: '36px 28px 1.5fr 1.1fr 1.1fr 1.1fr 70px', padding: '12px 20px', gap: 12, background: 'rgba(255,255,255,0.02)', borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
          {['', '', 'PO / Vendor', 'Effective Date', 'Expiry Date', 'Status', ''].map((h, i) => (
            <div key={i} style={{ fontSize: 10.5, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'rgba(255,255,255,0.4)' }}>{h}</div>
          ))}
        </div>

        {/* Empty state */}
        {filtered.length === 0 && (
          <div style={{ padding: '56px 24px', textAlign: 'center' }}>
            <Filter size={28} style={{ color: 'rgba(255,255,255,0.15)', margin: '0 auto 12px' }} />
            <div style={{ fontSize: 14, color: 'rgba(255,255,255,0.45)', fontWeight: 600 }}>
              {hasActiveFilters ? 'No POs match the current filters' : 'No purchase orders uploaded yet'}
            </div>
            {hasActiveFilters && (
              <button onClick={clearAllFilters} style={{ marginTop: 12, fontSize: 12, color: '#a78bfa', background: 'none', border: 'none', cursor: 'pointer', textDecoration: 'underline' }}>Clear all filters</button>
            )}
          </div>
        )}

        {/* Rows */}
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          {filtered.map((po, idx) => {
            const isDeleting = confirmDeleteId === po.id;
            const isExpanded = expandedId === po.id;

            return (
              <motion.div
                key={po.id}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2, delay: idx * 0.025 }}
                style={{ borderBottom: idx < filtered.length - 1 ? '1px solid rgba(255,255,255,0.04)' : 'none' }}
              >
                {/* Main row */}
                <div
                  onClick={() => !isDeleting && onLoadPO(po.id)}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '36px 28px 1.5fr 1.1fr 1.1fr 1.1fr 70px',
                    padding: '13px 20px', gap: 12, alignItems: 'center',
                    cursor: isDeleting ? 'default' : 'pointer',
                    background: isDeleting ? 'rgba(239,68,68,0.06)' : isExpanded ? 'rgba(123,97,255,0.04)' : 'transparent',
                    transition: 'background 0.2s',
                  }}
                  onMouseEnter={e => { if (!isDeleting && !isExpanded) e.currentTarget.style.background = 'rgba(255,255,255,0.02)'; }}
                  onMouseLeave={e => { if (!isDeleting && !isExpanded) e.currentTarget.style.background = 'transparent'; }}
                >
                  {/* Row index */}
                  <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.22)', fontWeight: 700, fontFamily: 'monospace' }}>
                    {String(idx + 1).padStart(2, '0')}
                  </div>

                  {/* Expand chevron */}
                  <button
                    onClick={e => toggleExpand(po.id, e)}
                    title={isExpanded ? 'Collapse history' : 'View action history'}
                    style={{ width: 22, height: 22, borderRadius: 6, background: isExpanded ? 'rgba(123,97,255,0.15)' : 'rgba(255,255,255,0.04)', border: `1px solid ${isExpanded ? 'rgba(123,97,255,0.3)' : 'rgba(255,255,255,0.08)'}`, color: isExpanded ? '#a78bfa' : 'rgba(255,255,255,0.35)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'all 0.15s', flexShrink: 0 }}
                  >
                    {isExpanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                  </button>

                  {/* PO / Vendor */}
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 13, fontWeight: 700, color: '#fff', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', display: 'flex', alignItems: 'center', gap: 6 }}>
                      {po.po_number || <span style={{ color: 'rgba(255,255,255,0.3)', fontStyle: 'italic', fontWeight: 400 }}>No PO number</span>}
                      {po.has_missing_fields && (
                        <AlertTriangle size={10} style={{ color: '#f59e0b', flexShrink: 0 }} title="Some fields missing" />
                      )}
                    </div>
                    <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.45)', marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {po.vendor_name || po.filename}
                    </div>
                  </div>

                  {/* Effective date */}
                  <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.65)', fontFamily: 'monospace' }}>
                    {po.effective_date || <span style={{ color: 'rgba(255,255,255,0.2)' }}>—</span>}
                  </div>

                  {/* Expiry date */}
                  <div style={{ fontSize: 12, color: po.hasDate ? 'rgba(255,255,255,0.65)' : 'rgba(255,255,255,0.2)', fontFamily: 'monospace' }}>
                    {po.lapse_expiry_date || '—'}
                  </div>

                  {/* Expiry status */}
                  <div>
                    <ExpiryPill daysLeft={po.daysLeft} hasDate={po.hasDate} status={po.status} />
                  </div>

                  {/* Actions */}
                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 5 }}>
                    {isDeleting ? (
                      <>
                        <button onClick={confirmDelete} className="mac-btn-danger" style={{ padding: '3px 8px', fontSize: 11, borderRadius: 7 }}>Yes</button>
                        <button onClick={e => { e.stopPropagation(); setConfirmDeleteId(null); }} className="mac-btn-secondary" style={{ padding: '3px 8px', fontSize: 11, borderRadius: 7 }}>No</button>
                      </>
                    ) : (
                      <>
                        <button
                          onClick={e => { e.stopPropagation(); onLoadPO(po.id); }}
                          title="Open PO"
                          style={{ width: 26, height: 26, borderRadius: 7, background: 'none', border: '1px solid transparent', color: 'rgba(255,255,255,0.3)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'all 0.15s' }}
                          onMouseEnter={e => { e.currentTarget.style.background = 'rgba(123,97,255,0.1)'; e.currentTarget.style.color = '#a78bfa'; e.currentTarget.style.borderColor = 'rgba(123,97,255,0.25)'; }}
                          onMouseLeave={e => { e.currentTarget.style.background = 'none'; e.currentTarget.style.color = 'rgba(255,255,255,0.3)'; e.currentTarget.style.borderColor = 'transparent'; }}
                        ><ExternalLink size={12} /></button>
                        <button
                          onClick={e => handleDeleteClick(po.id, e)}
                          title="Delete"
                          style={{ width: 26, height: 26, borderRadius: 7, background: 'none', border: '1px solid transparent', color: 'rgba(255,255,255,0.25)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'all 0.15s' }}
                          onMouseEnter={e => { e.currentTarget.style.background = 'rgba(239,68,68,0.1)'; e.currentTarget.style.color = '#ef4444'; e.currentTarget.style.borderColor = 'rgba(239,68,68,0.2)'; }}
                          onMouseLeave={e => { e.currentTarget.style.background = 'none'; e.currentTarget.style.color = 'rgba(255,255,255,0.25)'; e.currentTarget.style.borderColor = 'transparent'; }}
                        ><Trash2 size={12} /></button>
                      </>
                    )}
                  </div>
                </div>

                {/* Expandable history panel */}
                <AnimatePresence>
                  {isExpanded && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.2 }}
                      style={{ overflow: 'hidden' }}
                    >
                      <InlineHistory actions={po.actions_history} />
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default AllPOsView;
