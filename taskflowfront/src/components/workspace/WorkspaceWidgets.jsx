import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import StitchIcon from '../StitchIcon';

function safeLoadJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function mergeWithCatalog(saved, catalog) {
  const defaults = catalog.map((c) => ({
    id: c.id,
    span: c.defaultSpan || 1,
    visible: c.defaultVisible !== undefined ? c.defaultVisible : true,
  }));
  if (!Array.isArray(saved) || saved.length === 0) return defaults;
  const knownIds = new Set(catalog.map((c) => c.id));
  const cleaned = saved.filter((item) => item && knownIds.has(item.id));
  for (const cat of catalog) {
    if (!cleaned.some((c) => c.id === cat.id)) {
      cleaned.push({
        id: cat.id,
        span: cat.defaultSpan || 1,
        visible: cat.defaultVisible !== undefined ? cat.defaultVisible : true,
      });
    }
  }
  return cleaned;
}

export function useWorkspaceLayout(storageKey, catalog) {
  const [layout, setLayout] = useState(() =>
    mergeWithCatalog(safeLoadJson(storageKey, null), catalog)
  );
  const [draggedCardId, setDraggedCardId] = useState(null);

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(layout));
    } catch {
      // Ignore storage quota errors
    }
  }, [storageKey, layout]);

  const moveCard = (cardId, delta) => {
    setLayout((prev) => {
      const visible = prev.filter((c) => c.visible);
      const hidden = prev.filter((c) => !c.visible);
      const idx = visible.findIndex((c) => c.id === cardId);
      const target = idx + delta;
      if (idx < 0 || target < 0 || target >= visible.length) return prev;
      const copy = [...visible];
      const [item] = copy.splice(idx, 1);
      copy.splice(target, 0, item);
      return [...copy, ...hidden];
    });
  };

  const handleDropOnCard = (targetId) => {
    if (!draggedCardId || draggedCardId === targetId) return;
    setLayout((prev) => {
      const fromIdx = prev.findIndex((c) => c.id === draggedCardId);
      const toIdx = prev.findIndex((c) => c.id === targetId);
      if (fromIdx < 0 || toIdx < 0) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(fromIdx, 1);
      copy.splice(toIdx, 0, moved);
      return copy;
    });
    setDraggedCardId(null);
  };

  const toggleCardSpan = (cardId) => {
    setLayout((prev) =>
      prev.map((c) => (c.id === cardId ? { ...c, span: c.span === 2 ? 1 : 2 } : c))
    );
  };

  const setCardVisible = (cardId, visible) => {
    setLayout((prev) =>
      prev.map((c) => (c.id === cardId ? { ...c, visible } : c))
    );
  };

  const resetLayout = () => {
    setLayout(
      catalog.map((c) => ({
        id: c.id,
        span: c.defaultSpan || 1,
        visible: c.defaultVisible !== undefined ? c.defaultVisible : true,
      }))
    );
  };

  const hiddenCards = useMemo(
    () =>
      layout
        .filter((item) => !item.visible)
        .map((item) => ({
          ...item,
          title: catalog.find((c) => c.id === item.id)?.title || item.id,
        })),
    [layout, catalog]
  );

  return {
    layout,
    draggedCardId,
    setDraggedCardId,
    moveCard,
    handleDropOnCard,
    toggleCardSpan,
    setCardVisible,
    resetLayout,
    hiddenCards,
  };
}

export function StitchKpiStrip({ items, loading }) {
  return (
    <section aria-label="Workspace Metrics" className="ws-kpi-strip">
      {items.map((item) => (
        <Link key={item.label} to={item.to} className="kpi-card">
          <div className="kpi-card-top">
            <span className="kpi-label">{item.label}</span>
            <StitchIcon
              name={item.icon || 'analytics'}
              size={18}
              style={{ color: item.iconColor || 'var(--primary)' }}
            />
          </div>
          <div className="kpi-value-row">
            <strong className="kpi-value">{loading ? '—' : item.value}</strong>
            {item.badge && (
              <span className={`kpi-badge ${item.badgeTone || ''}`}>
                {item.badge}
              </span>
            )}
          </div>
          {item.progress !== undefined ? (
            <div className="stitch-progress-track">
              <div
                className={`stitch-progress-fill ${item.progressTone || ''}`}
                style={{ width: `${Math.max(4, Math.min(100, item.progress))}%` }}
              />
            </div>
          ) : (
            <span className="kpi-sub">{item.subtitle}</span>
          )}
        </Link>
      ))}
    </section>
  );
}

export function WorkspaceTopBar({
  tabs,
  filterSlot,
  lastSyncedAt,
  loading,
  onRefresh,
  customizeMode,
  onToggleCustomize,
  layout,
  catalog,
  onSetCardVisible,
  onResetLayout,
}) {
  const [addMenuOpen, setAddMenuOpen] = useState(false);

  return (
    <>
      <div className="ws-topbar">
        <div className="ws-topbar-left">
          <div className="ws-view-tabs">
            {tabs.map((tab) =>
              tab.active ? (
                <span key={tab.label} className="ws-view-tab active">
                  {tab.label}
                </span>
              ) : (
                <Link key={tab.label} to={tab.to} className="ws-view-tab">
                  {tab.label}
                </Link>
              )
            )}
          </div>
          {filterSlot}
        </div>

        <div className="ws-topbar-right">
          {lastSyncedAt && (
            <span className="ws-sync-pill">Live · {lastSyncedAt}</span>
          )}
          <button
            type="button"
            className="btn-sm"
            onClick={onRefresh}
            disabled={loading}
          >
            Refresh
          </button>
          <button
            type="button"
            className={`btn-sm ${customizeMode ? 'active-customize' : ''}`}
            onClick={onToggleCustomize}
          >
            {customizeMode ? 'Done Moving' : 'Customize'}
          </button>

          <div style={{ position: 'relative' }}>
            <button
              type="button"
              className="btn-sm"
              onClick={() => setAddMenuOpen((prev) => !prev)}
            >
              + Widgets
            </button>

            {addMenuOpen && (
              <div className="add-card-menu">
                {layout.map((item) => {
                  const meta = catalog.find((c) => c.id === item.id);
                  return (
                    <label key={item.id} className="add-card-option">
                      <input
                        type="checkbox"
                        checked={item.visible}
                        onChange={(e) => onSetCardVisible(item.id, e.target.checked)}
                      />
                      <span>{meta?.title || item.id}</span>
                    </label>
                  );
                })}
                <button
                  type="button"
                  className="btn-sm"
                  style={{ width: '100%', marginTop: 6 }}
                  onClick={() => {
                    onResetLayout();
                    setAddMenuOpen(false);
                  }}
                >
                  Reset Default Layout
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {customizeMode && (
        <div className="alert warning" style={{ marginBottom: 16 }}>
          <span>
            <strong>Customize Mode:</strong> Drag cards by their header (or use ← / →
            buttons) to reorder, toggle <strong>1 Col / 2 Col</strong> width, or hide
            cards. Layout saves automatically.
          </span>
        </div>
      )}
    </>
  );
}

export function WorkspaceModularGrid({
  layout,
  catalog,
  customizeMode,
  draggedCardId,
  setDraggedCardId,
  onDropOnCard,
  onMoveCard,
  onToggleSpan,
  onHideCard,
  renderBody,
  renderHeaderAction,
  hiddenCount,
}) {
  return (
    <>
      <div className="ws-modular-grid">
        {layout
          .filter((c) => c.visible)
          .map((card) => {
            const meta = catalog.find((m) => m.id === card.id);
            const spanClass =
              card.span === 2
                ? 'span-2'
                : meta?.colSpan === 7
                  ? 'span-7'
                  : meta?.colSpan === 5
                    ? 'span-5'
                    : '';
            return (
              <section
                key={card.id}
                className={`ws-card ${spanClass} ${
                  customizeMode ? 'customizing' : ''
                } ${draggedCardId === card.id ? 'dragging' : ''}`}
                draggable={customizeMode}
                onDragStart={() => setDraggedCardId(card.id)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => onDropOnCard(card.id)}
                onDragEnd={() => setDraggedCardId(null)}
              >
                <div className="ws-card-head">
                  <div>
                    <div className="ws-card-title-wrap">
                      {customizeMode && <span className="drag-grip">⋮⋮</span>}
                      <h2>{meta?.title}</h2>
                    </div>
                    {meta?.subtitle && <p className="ws-card-sub">{meta.subtitle}</p>}
                  </div>
                  <div className="ws-card-controls">
                    {!customizeMode && renderHeaderAction?.(card.id)}
                    {customizeMode && (
                      <>
                        <button
                          type="button"
                          className="btn-sm"
                          title="Move earlier"
                          onClick={() => onMoveCard(card.id, -1)}
                        >
                          ←
                        </button>
                        <button
                          type="button"
                          className="btn-sm"
                          title="Move later"
                          onClick={() => onMoveCard(card.id, 1)}
                        >
                          →
                        </button>
                        <button
                          type="button"
                          className="btn-sm"
                          onClick={() => onToggleSpan(card.id)}
                        >
                          {card.span === 2 ? '1 Col' : '2 Col'}
                        </button>
                        <button
                          type="button"
                          className="btn-sm danger"
                          title="Hide card"
                          onClick={() => onHideCard(card.id)}
                        >
                          Hide
                        </button>
                      </>
                    )}
                  </div>
                </div>
                <div className="ws-card-body">{renderBody(card.id)}</div>
              </section>
            );
          })}
      </div>

      {hiddenCount > 0 && (
        <div className="emp-secondary" style={{ marginTop: 12 }}>
          Hidden widgets ({hiddenCount}): use <strong>+ Widgets</strong> above to restore them.
        </div>
      )}
    </>
  );
}

export function KpiCarousel({ items, loading, windowSize = 3 }) {
  const [offset, setOffset] = useState(0);

  const visible = useMemo(() => {
    if (!items || items.length === 0) return [];
    const count = Math.min(windowSize, items.length);
    const slice = [];
    for (let i = 0; i < count; i++) {
      slice.push(items[(offset + i) % items.length]);
    }
    return slice;
  }, [items, offset, windowSize]);

  return (
    <div className="ws-carousel">
      <button
        type="button"
        className="carousel-arrow"
        aria-label="Previous metrics"
        onClick={() => setOffset((prev) => (prev - 1 + items.length) % items.length)}
      >
        ←
      </button>
      <div
        className="carousel-track"
        style={{
          gridTemplateColumns: `repeat(${Math.max(1, visible.length)}, minmax(0, 1fr))`,
        }}
      >
        {visible.map((kpi) => (
          <Link key={kpi.label} to={kpi.to} className="carousel-stat-card">
            <span className="kpi-label">{kpi.label}</span>
            <strong className="kpi-value" style={{ fontSize: 26, lineHeight: '32px' }}>
              {loading ? '—' : kpi.value}
            </strong>
          </Link>
        ))}
      </div>
      <button
        type="button"
        className="carousel-arrow"
        aria-label="Next metrics"
        onClick={() => setOffset((prev) => (prev + 1) % items.length)}
      >
        →
      </button>
    </div>
  );
}

export function TodoWidget({ storageKey, tasksLink }) {
  const [todos, setTodos] = useState(() => safeLoadJson(storageKey, []));
  const [input, setInput] = useState('');

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(todos));
    } catch {
      // Ignore storage error
    }
  }, [storageKey, todos]);

  const handleAdd = (e) => {
    e.preventDefault();
    if (!input.trim()) return;
    setTodos((prev) => [{ id: Date.now(), text: input.trim(), done: false }, ...prev]);
    setInput('');
  };

  return (
    <div className="todo-body">
      <form onSubmit={handleAdd} className="todo-form">
        <input
          type="text"
          placeholder="Add a personal to-do note..."
          value={input}
          onChange={(e) => setInput(e.target.value)}
        />
        <button type="submit" className="btn-primary">
          Add
        </button>
      </form>

      {todos.length === 0 ? (
        <div className="empty-state" style={{ padding: '20px 12px' }}>
          No to-do notes yet. Add one above or open Tasks.
        </div>
      ) : (
        <div className="todo-list">
          {todos.map((item) => (
            <div key={item.id} className={`todo-item ${item.done ? 'done' : ''}`}>
              <label className="todo-check">
                <input
                  type="checkbox"
                  checked={item.done}
                  onChange={() =>
                    setTodos((prev) =>
                      prev.map((t) => (t.id === item.id ? { ...t, done: !t.done } : t))
                    )
                  }
                />
                <span>{item.text}</span>
              </label>
              <button
                type="button"
                className="bookmark-remove"
                aria-label="Delete to-do"
                onClick={() => setTodos((prev) => prev.filter((t) => t.id !== item.id))}
              >
                ×
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="todo-foot">
        <span className="emp-secondary font-mono">
          {todos.filter((t) => !t.done).length} remaining
        </span>
        <div style={{ display: 'flex', gap: 8 }}>
          {todos.some((t) => t.done) && (
            <button
              type="button"
              className="btn-sm"
              onClick={() => setTodos((prev) => prev.filter((t) => !t.done))}
            >
              Clear Done
            </button>
          )}
          {tasksLink && (
            <Link to={tasksLink} className="stitch-inline-link">
              Open Tasks →
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}

export function PinnedItemsWidget({ storageKey, coreLinks, optionGroups }) {
  const [pins, setPins] = useState(() => safeLoadJson(storageKey, []));
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedGroup, setSelectedGroup] = useState(
    () => optionGroups[0]?.type || 'TASK'
  );
  const [selectedId, setSelectedId] = useState('');

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(pins));
    } catch {
      // Ignore storage error
    }
  }, [storageKey, pins]);

  const currentOptions = useMemo(() => {
    return optionGroups.find((g) => g.type === selectedGroup)?.items || [];
  }, [optionGroups, selectedGroup]);

  const handleAdd = (e) => {
    e.preventDefault();
    if (!selectedId) return;
    const match = currentOptions.find((o) => String(o.id) === String(selectedId));
    if (!match) return;
    const key = `${selectedGroup}-${match.id}`;
    setPins((prev) => {
      if (prev.some((p) => p.key === key)) return prev;
      return [{ key, type: selectedGroup, label: match.label, to: match.to }, ...prev];
    });
    setSelectedId('');
    setModalOpen(false);
  };

  return (
    <div className="pinned-body">
      <div className="pinned-core-links">
        {coreLinks.map((row) => (
          <Link key={row.title} to={row.to} className="pinned-row">
            <div>
              <strong>{row.title}</strong>
              <span>{row.subtitle}</span>
            </div>
            <span className="pinned-arrow">→</span>
          </Link>
        ))}
      </div>

      {pins.length > 0 && (
        <div className="pinned-bookmarks">
          <div className="pinned-subhead">Bookmarked Shortcuts</div>
          {pins.map((pin) => (
            <div key={pin.key} className="bookmark-row">
              <Link to={pin.to} className="bookmark-link">
                <span className="parent-chip">{pin.type}</span>
                <span>{pin.label}</span>
              </Link>
              <button
                type="button"
                className="bookmark-remove"
                title="Unpin"
                onClick={() => setPins((prev) => prev.filter((p) => p.key !== pin.key))}
              >
                ×
              </button>
            </div>
          ))}
        </div>
      )}

      {modalOpen ? (
        <form onSubmit={handleAdd} className="pin-add-form">
          <select
            value={selectedGroup}
            onChange={(e) => {
              setSelectedGroup(e.target.value);
              setSelectedId('');
            }}
          >
            {optionGroups.map((g) => (
              <option key={g.type} value={g.type}>
                {g.label}
              </option>
            ))}
          </select>
          <select value={selectedId} onChange={(e) => setSelectedId(e.target.value)}>
            <option value="">— Select item —</option>
            {currentOptions.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </select>
          <button type="submit" className="btn-sm">
            Pin
          </button>
          <button type="button" className="btn-sm" onClick={() => setModalOpen(false)}>
            Cancel
          </button>
        </form>
      ) : (
        <button type="button" className="btn-sm" onClick={() => setModalOpen(true)}>
          + Pin Bookmark
        </button>
      )}
    </div>
  );
}

export function SvgDonutChart({ title, segments, totalLabel }) {
  const [hoveredIdx, setHoveredIdx] = useState(null);
  const total = segments.reduce((sum, s) => sum + s.value, 0);
  const radius = 52;
  const strokeWidth = 18;
  const circumference = 2 * Math.PI * radius;

  const arcs = useMemo(() => {
    if (total === 0) return [];
    let offset = 0;
    return segments
      .filter((s) => s.value > 0)
      .map((seg) => {
        const dash = (seg.value / total) * circumference;
        const arc = {
          ...seg,
          dash,
          offset,
          pct: Math.round((seg.value / total) * 100),
        };
        offset += dash;
        return arc;
      });
  }, [segments, total, circumference]);

  const activeSeg = hoveredIdx !== null ? arcs[hoveredIdx] : null;

  return (
    <div className="pie-box">
      <div className="pie-title">{title}</div>
      <div className="pie-content">
        <div className="pie-svg-wrap">
          <svg viewBox="0 0 140 140" className="pie-svg">
            <circle
              cx="70"
              cy="70"
              r={radius}
              fill="none"
              stroke="rgba(255,255,255,0.08)"
              strokeWidth={strokeWidth}
            />
            {arcs.map((arc, idx) => (
              <circle
                key={arc.label}
                cx="70"
                cy="70"
                r={radius}
                fill="none"
                stroke={arc.color}
                strokeWidth={hoveredIdx === idx ? strokeWidth + 3 : strokeWidth}
                strokeDasharray={`${arc.dash} ${circumference - arc.dash}`}
                strokeDashoffset={-arc.offset}
                transform="rotate(-90 70 70)"
                style={{ cursor: 'pointer', transition: 'stroke-width 0.15s' }}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
              />
            ))}
          </svg>
          <div className="pie-center">
            <strong>{activeSeg ? activeSeg.value : total}</strong>
            <span>{activeSeg ? `${activeSeg.pct}%` : totalLabel}</span>
          </div>
        </div>

        <div className="pie-legend">
          {segments.map((s) => {
            const pct = total > 0 ? Math.round((s.value / total) * 100) : 0;
            return (
              <div key={s.label} className="pie-legend-row">
                <span className="pie-dot" style={{ background: s.color }} />
                <span className="pie-legend-label">{s.label}</span>
                <strong className="pie-legend-val">
                  {s.value} <small>({pct}%)</small>
                </strong>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function QuickAccessDock({ items }) {
  const [open, setOpen] = useState(true);

  return (
    <div className="quick-access-dock">
      {open && (
        <div className="quick-access-circles">
          {items.map((item) => (
            <Link
              key={item.to + item.code}
              to={item.to}
              title={item.label}
              className={`qa-circle ${item.code.length > 2 ? 'qa-wide' : ''} ${
                item.highlight ? 'has-unread' : ''
              }`}
            >
              {item.code}
            </Link>
          ))}
        </div>
      )}
      <button
        type="button"
        className="qa-toggle-btn"
        onClick={() => setOpen((prev) => !prev)}
      >
        {open ? 'Quick Access ▾' : 'Quick Access ▸'}
      </button>
    </div>
  );
}
