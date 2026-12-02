import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import AdminLayout from '../../components/AdminLayout';
import { useAuth } from '../../context/AuthContext';
import { campaignService } from '../../services/campaignService';
import { clientService } from '../../services/clientService';
import { deliverableService } from '../../services/deliverableService';
import { departmentService } from '../../services/departmentService';
import { employeeService } from '../../services/employeeService';
import { escalationSettingsService } from '../../services/escalationSettingsService';
import {
  notificationService,
  subscribeToNotificationStream,
} from '../../services/notificationService';
import { profileRequestService } from '../../services/profileRequestService';
import { projectService } from '../../services/projectService';
import { taskService } from '../../services/taskService';
import './AdminWorkspacePage.css';

const CARD_CATALOG = [
  { id: 'kpi-carousel', title: 'Workspace Metrics', defaultSpan: 1 },
  { id: 'pinned-items', title: 'Pinned Items', defaultSpan: 1 },
  { id: 'todo-list', title: 'To-do List', defaultSpan: 1 },
  { id: 'analytics-pies', title: 'Task, Team & Project Charts', defaultSpan: 1 },
  { id: 'escalation-rules', title: 'Priority & Overdue Automation', defaultSpan: 1 },
  { id: 'recent-alerts', title: 'Recent Notifications', defaultSpan: 1 },
];

const DEFAULT_LAYOUT = CARD_CATALOG.map((c) => ({
  id: c.id,
  span: c.defaultSpan,
  visible: true,
}));

function safeLoadJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function mergeWithCatalog(saved) {
  if (!Array.isArray(saved) || saved.length === 0) return DEFAULT_LAYOUT;
  const knownIds = new Set(CARD_CATALOG.map((c) => c.id));
  const cleaned = saved.filter((item) => item && knownIds.has(item.id));
  for (const cat of CARD_CATALOG) {
    if (!cleaned.some((c) => c.id === cat.id)) {
      cleaned.push({ id: cat.id, span: cat.defaultSpan, visible: true });
    }
  }
  return cleaned;
}

function SvgDonutChart({ title, segments, totalLabel }) {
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

export default function AdminWorkspacePage() {
  const { user } = useAuth();
  const layoutKey = `taskflow_admin_workspace_layout_${user?.id || 'default'}`;
  const todoKey = `taskflow_admin_workspace_todos_${user?.id || 'default'}`;
  const pinKey = `taskflow_admin_workspace_pins_${user?.id || 'default'}`;

  // Layout & customization
  const [layout, setLayout] = useState(() =>
    mergeWithCatalog(safeLoadJson(layoutKey, DEFAULT_LAYOUT))
  );
  const [customizeMode, setCustomizeMode] = useState(false);
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  const [draggedCardId, setDraggedCardId] = useState(null);

  // Data state
  const [departments, setDepartments] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [clients, setClients] = useState([]);
  const [campaigns, setCampaigns] = useState([]);
  const [projects, setProjects] = useState([]);
  const [deliverables, setDeliverables] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [pendingProfiles, setPendingProfiles] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [clientScopeId, setClientScopeId] = useState('ALL');
  const [lastSyncedAt, setLastSyncedAt] = useState('');

  // Widget: KPI Carousel
  const [kpiOffset, setKpiOffset] = useState(0);

  // Widget: Pinned Items
  const [pinnedItems, setPinnedItems] = useState(() =>
    safeLoadJson(pinKey, [])
  );
  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [pinType, setPinType] = useState('CLIENT');
  const [pinTargetId, setPinTargetId] = useState('');

  // Widget: To-do List
  const [todos, setTodos] = useState(() => safeLoadJson(todoKey, []));
  const [todoInput, setTodoInput] = useState('');

  // Widget: Pie Chart 2 Switcher (workforce | projects)
  const [pie2Mode, setPie2Mode] = useState('workforce');

  // Widget: Escalation rules
  const [thresholdForm, setThresholdForm] = useState({
    highThresholdPercent: 70,
    urgentThresholdPercent: 90,
  });
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsMsg, setSettingsMsg] = useState('');
  const [settingsError, setSettingsError] = useState('');

  // Quick Access dock collapse
  const [dockOpen, setDockOpen] = useState(true);

  const loadWorkspaceData = useCallback(async () => {
    try {
      const [
        deptList,
        empList,
        clientList,
        campList,
        projList,
        delivList,
        taskList,
        pendingReqs,
        notifCounts,
        notifList,
        escSettings,
      ] = await Promise.all([
        departmentService.getAll().catch(() => []),
        employeeService.getAll().catch(() => []),
        clientService.getAll().catch(() => []),
        campaignService.getAll().catch(() => []),
        projectService.getAll().catch(() => []),
        deliverableService.getAll().catch(() => []),
        taskService.getAll().catch(() => []),
        profileRequestService.getPendingRequests().catch(() => []),
        notificationService.getUnreadCount().catch(() => ({ unreadCount: 0 })),
        notificationService.getAll(false).catch(() => []),
        escalationSettingsService.get().catch(() => null),
      ]);

      setDepartments(deptList);
      setEmployees(empList);
      setClients(clientList);
      setCampaigns(campList);
      setProjects(projList);
      setDeliverables(delivList);
      setTasks(taskList);
      setPendingProfiles(pendingReqs);
      setUnreadCount(notifCounts?.unreadCount ?? 0);
      setNotifications(notifList.slice(0, 6));
      if (escSettings) {
        setThresholdForm({
          highThresholdPercent: escSettings.highThresholdPercent ?? 70,
          urgentThresholdPercent: escSettings.urgentThresholdPercent ?? 90,
        });
      }
      setLastSyncedAt(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadWorkspaceData();
  }, [loadWorkspaceData]);

  // Live SSE updates
  useEffect(() => {
    return subscribeToNotificationStream({
      onUnreadCount: (c) => {
        if (typeof c?.unreadCount === 'number') setUnreadCount(c.unreadCount);
      },
      onNotification: (incoming) => {
        setNotifications((prev) => {
          const withoutDup = prev.filter((item) => item.id !== incoming.id);
          return [incoming, ...withoutDup].slice(0, 6);
        });
        loadWorkspaceData();
      },
    });
  }, [loadWorkspaceData]);

  useEffect(() => {
    try {
      localStorage.setItem(layoutKey, JSON.stringify(layout));
    } catch {
      // Ignore storage errors
    }
  }, [layoutKey, layout]);

  useEffect(() => {
    try {
      localStorage.setItem(todoKey, JSON.stringify(todos));
    } catch {
      // Ignore storage errors
    }
  }, [todoKey, todos]);

  useEffect(() => {
    try {
      localStorage.setItem(pinKey, JSON.stringify(pinnedItems));
    } catch {
      // Ignore storage errors
    }
  }, [pinKey, pinnedItems]);

  // Scoped collections when Client filter is selected
  const scopedCampaigns = useMemo(
    () =>
      clientScopeId === 'ALL'
        ? campaigns
        : campaigns.filter((c) => String(c.clientId) === clientScopeId),
    [campaigns, clientScopeId]
  );
  const scopedProjects = useMemo(
    () =>
      clientScopeId === 'ALL'
        ? projects
        : projects.filter((p) => String(p.clientId) === clientScopeId),
    [projects, clientScopeId]
  );
  const scopedDeliverables = useMemo(
    () =>
      clientScopeId === 'ALL'
        ? deliverables
        : deliverables.filter((d) => String(d.clientId) === clientScopeId),
    [deliverables, clientScopeId]
  );
  const scopedTasks = useMemo(
    () =>
      clientScopeId === 'ALL'
        ? tasks
        : tasks.filter((t) => String(t.clientId) === clientScopeId),
    [tasks, clientScopeId]
  );

  const kpiItems = useMemo(
    () => [
      { label: 'Total Departments', value: departments.length, to: '/admin/departments' },
      { label: 'Total Employees', value: employees.length, to: '/admin/employees' },
      { label: 'Total Clients', value: clients.length, to: '/admin/clients' },
      { label: 'Total Tasks', value: scopedTasks.length, to: '/admin/tasks' },
      { label: 'Total Campaigns', value: scopedCampaigns.length, to: '/admin/campaigns' },
      { label: 'Total Projects', value: scopedProjects.length, to: '/admin/projects' },
      { label: 'Total Deliverables', value: scopedDeliverables.length, to: '/admin/deliverables' },
    ],
    [
      departments.length,
      employees.length,
      clients.length,
      scopedTasks.length,
      scopedCampaigns.length,
      scopedProjects.length,
      scopedDeliverables.length,
    ]
  );

  const visibleKpiWindow = useMemo(() => {
    const slice = [];
    for (let i = 0; i < 3; i++) {
      slice.push(kpiItems[(kpiOffset + i) % kpiItems.length]);
    }
    return slice;
  }, [kpiItems, kpiOffset]);

  // Pie 1: Task Status / Priority health
  const taskPieSegments = useMemo(() => {
    let overdue = 0;
    let urgent = 0;
    let revision = 0;
    let completed = 0;
    let safeActive = 0;

    for (const t of scopedTasks) {
      if (t.status === 'COMPLETED') {
        completed++;
      } else if (t.status === 'CANCELLED') {
        // Excluded from active SLA counts or track in safe/other
      } else if (t.overdue || t.status === 'OVERDUE') {
        overdue++;
      } else if (t.status === 'REVISION_REQUIRED') {
        revision++;
      } else if (t.priority === 'URGENT') {
        urgent++;
      } else {
        safeActive++;
      }
    }

    return [
      { label: 'Overdue', value: overdue, color: '#ef4444' },
      { label: 'Urgent', value: urgent, color: '#f59e0b' },
      { label: 'Revised', value: revision, color: '#ec4899' },
      { label: 'Safe / On Track', value: safeActive, color: '#3b82f6' },
      { label: 'Completed', value: completed, color: '#22c55e' },
    ];
  }, [scopedTasks]);

  // Pie 2 Option A: Workers breakdown (Managers, Team Leads, Employees)
  const workforcePieSegments = useMemo(() => {
    let mgrs = 0;
    let leads = 0;
    let staff = 0;
    for (const e of employees) {
      if (!e.enabled) continue;
      const roles = e.roles || [];
      if (roles.includes('ROLE_MANAGER')) mgrs++;
      else if (roles.includes('ROLE_TEAM_LEAD')) leads++;
      else if (roles.includes('ROLE_EMPLOYEE')) staff++;
    }
    return [
      { label: 'Managers', value: mgrs, color: '#3b82f6' },
      { label: 'Team Leads', value: leads, color: '#a855f7' },
      { label: 'Employees', value: staff, color: '#22c55e' },
    ];
  }, [employees]);

  // Pie 2 Option B: Projects breakdown (Active/Planned, Completed, Past Due, On Hold/Cancelled)
  const projectPieSegments = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10);
    let completed = 0;
    let overdue = 0;
    let active = 0;
    let paused = 0;

    for (const p of scopedProjects) {
      if (p.status === 'COMPLETED') {
        completed++;
      } else if (p.status === 'ON_HOLD' || p.status === 'CANCELLED') {
        paused++;
      } else if (p.endDate && p.endDate < today) {
        overdue++;
      } else {
        active++;
      }
    }
    return [
      { label: 'Active / Planned', value: active, color: '#3b82f6' },
      { label: 'Completed', value: completed, color: '#22c55e' },
      { label: 'Due Passed', value: overdue, color: '#ef4444' },
      { label: 'On Hold / Closed', value: paused, color: '#94a3b8' },
    ];
  }, [scopedProjects]);

  // Layout manipulation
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
      prev.map((c) =>
        c.id === cardId ? { ...c, span: c.span === 2 ? 1 : 2 } : c
      )
    );
  };

  const setCardVisible = (cardId, visible) => {
    setLayout((prev) =>
      prev.map((c) => (c.id === cardId ? { ...c, visible } : c))
    );
  };

  const resetLayout = () => {
    setLayout(DEFAULT_LAYOUT);
    setCustomizeMode(false);
  };

  // To-do actions
  const handleAddTodo = (e) => {
    e.preventDefault();
    if (!todoInput.trim()) return;
    setTodos((prev) => [
      { id: Date.now(), text: todoInput.trim(), done: false },
      ...prev,
    ]);
    setTodoInput('');
  };

  const toggleTodo = (id) => {
    setTodos((prev) =>
      prev.map((item) => (item.id === id ? { ...item, done: !item.done } : item))
    );
  };

  const removeTodo = (id) => {
    setTodos((prev) => prev.filter((item) => item.id !== id));
  };

  // Pinned items picker options
  const pinOptions = useMemo(() => {
    switch (pinType) {
      case 'CLIENT':
        return clients.map((c) => ({
          id: c.id,
          label: `${c.clientName} (Mgr: ${c.managerName})`,
          to: '/admin/clients',
          meta: c.deadlineDate ? `Due ${c.deadlineDate}` : c.contactPerson,
        }));
      case 'PROJECT':
        return projects.map((p) => ({
          id: p.id,
          label: `${p.name} — ${p.clientName}`,
          to: '/admin/projects',
          meta: p.endDate ? `End ${p.endDate}` : p.status,
        }));
      case 'EMPLOYEE':
        return employees.map((e) => ({
          id: e.employeeId,
          label: `${e.fullName} (${e.employeeCode})`,
          to: '/admin/employees',
          meta: e.designation || 'Staff',
        }));
      case 'TASK':
      default:
        return tasks.map((t) => ({
          id: t.id,
          label: `${t.title} — ${t.assignedToName}`,
          to: `/admin/tasks?taskId=${t.id}`,
          meta: t.status,
        }));
    }
  }, [pinType, clients, projects, employees, tasks]);

  const handleAddPin = (e) => {
    e.preventDefault();
    if (!pinTargetId) return;
    const match = pinOptions.find((o) => String(o.id) === String(pinTargetId));
    if (!match) return;
    const key = `${pinType}-${match.id}`;
    setPinnedItems((prev) => {
      if (prev.some((p) => p.key === key)) return prev;
      return [{ key, type: pinType, label: match.label, meta: match.meta, to: match.to }, ...prev];
    });
    setPinTargetId('');
    setPinModalOpen(false);
  };

  const handleSaveThresholds = async (e) => {
    e.preventDefault();
    setSettingsMsg('');
    setSettingsError('');
    const high = Number(thresholdForm.highThresholdPercent);
    const urgent = Number(thresholdForm.urgentThresholdPercent);
    if (!Number.isInteger(high) || !Number.isInteger(urgent) || high < 1 || high >= urgent || urgent > 99) {
      setSettingsError('Thresholds must satisfy 1 <= High % < Urgent % <= 99.');
      return;
    }
    setSavingSettings(true);
    try {
      const updated = await escalationSettingsService.update({
        highThresholdPercent: high,
        urgentThresholdPercent: urgent,
      });
      setSettingsMsg(
        `Saved: HIGH at ${updated.highThresholdPercent}%, URGENT at ${updated.urgentThresholdPercent}%.`
      );
    } catch (err) {
      setSettingsError(err.message || 'Failed to save escalation thresholds');
    } finally {
      setSavingSettings(false);
    }
  };

  const hiddenCards = useMemo(
    () =>
      layout
        .filter((item) => !item.visible)
        .map((item) => ({
          ...item,
          title: CARD_CATALOG.find((c) => c.id === item.id)?.title || item.id,
        })),
    [layout]
  );

  const renderCardBody = (cardId) => {
    switch (cardId) {
      case 'kpi-carousel':
        return (
          <div className="ws-carousel">
            <button
              type="button"
              className="carousel-arrow"
              aria-label="Previous metrics"
              onClick={() =>
                setKpiOffset((prev) => (prev - 1 + kpiItems.length) % kpiItems.length)
              }
            >
              ←
            </button>
            <div className="carousel-track">
              {visibleKpiWindow.map((kpi) => (
                <Link key={kpi.label} to={kpi.to} className="carousel-stat-card">
                  <span className="kpi-label">{kpi.label}</span>
                  <strong className="kpi-value">{loading ? '—' : kpi.value}</strong>
                </Link>
              ))}
            </div>
            <button
              type="button"
              className="carousel-arrow"
              aria-label="Next metrics"
              onClick={() => setKpiOffset((prev) => (prev + 1) % kpiItems.length)}
            >
              →
            </button>
          </div>
        );

      case 'pinned-items':
        return (
          <div className="pinned-body">
            <div className="pinned-core-links">
              <Link to="/admin/clients" className="pinned-row">
                <div>
                  <strong>Client Details</strong>
                  <span>{clients.length} total clients · manage accounts & deadlines</span>
                </div>
                <span className="pinned-arrow">→</span>
              </Link>
              <Link to="/admin/projects" className="pinned-row">
                <div>
                  <strong>Project</strong>
                  <span>{scopedProjects.length} active/visible projects</span>
                </div>
                <span className="pinned-arrow">→</span>
              </Link>
              <Link to="/admin/profile" className="pinned-row">
                <div>
                  <strong>Employee Profile & Approvals</strong>
                  <span>
                    {employees.length} profiles · {pendingProfiles.length} pending approval
                  </span>
                </div>
                <span className="pinned-arrow">→</span>
              </Link>
            </div>

            {pinnedItems.length > 0 && (
              <div className="pinned-bookmarks">
                <div className="pinned-subhead">Bookmarked Shortcuts</div>
                {pinnedItems.map((pin) => (
                  <div key={pin.key} className="bookmark-row">
                    <Link to={pin.to} className="bookmark-link">
                      <span className="parent-chip">{pin.type}</span>
                      <span>{pin.label}</span>
                    </Link>
                    <button
                      type="button"
                      className="bookmark-remove"
                      title="Unpin"
                      onClick={() =>
                        setPinnedItems((prev) => prev.filter((p) => p.key !== pin.key))
                      }
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            )}

            {pinModalOpen ? (
              <form onSubmit={handleAddPin} className="pin-add-form">
                <select
                  value={pinType}
                  onChange={(e) => {
                    setPinType(e.target.value);
                    setPinTargetId('');
                  }}
                >
                  <option value="CLIENT">Client</option>
                  <option value="PROJECT">Project</option>
                  <option value="EMPLOYEE">Employee</option>
                  <option value="TASK">Task</option>
                </select>
                <select
                  value={pinTargetId}
                  onChange={(e) => setPinTargetId(e.target.value)}
                >
                  <option value="">— Select item —</option>
                  {pinOptions.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.label}
                    </option>
                  ))}
                </select>
                <button type="submit" className="btn-sm">
                  Pin
                </button>
                <button
                  type="button"
                  className="btn-sm"
                  onClick={() => setPinModalOpen(false)}
                >
                  Cancel
                </button>
              </form>
            ) : (
              <button
                type="button"
                className="btn-sm"
                onClick={() => setPinModalOpen(true)}
              >
                + Pin Bookmark
              </button>
            )}
          </div>
        );

      case 'todo-list':
        return (
          <div className="todo-body">
            <form onSubmit={handleAddTodo} className="todo-form">
              <input
                type="text"
                placeholder="Add an admin to-do note..."
                value={todoInput}
                onChange={(e) => setTodoInput(e.target.value)}
              />
              <button type="submit" className="btn-primary btn-xs">
                Add
              </button>
            </form>

            {todos.length === 0 ? (
              <div className="empty-state" style={{ padding: '22px 12px' }}>
                No personal notes yet. Add a to-do above or jump to Tasks.
              </div>
            ) : (
              <div className="todo-list">
                {todos.map((item) => (
                  <div key={item.id} className={`todo-item ${item.done ? 'done' : ''}`}>
                    <label className="todo-check">
                      <input
                        type="checkbox"
                        checked={item.done}
                        onChange={() => toggleTodo(item.id)}
                      />
                      <span>{item.text}</span>
                    </label>
                    <button
                      type="button"
                      className="bookmark-remove"
                      aria-label="Delete to-do"
                      onClick={() => removeTodo(item.id)}
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="todo-foot">
              <span className="emp-secondary">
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
                <Link
                  to="/admin/tasks"
                  className="btn-sm"
                  style={{ textDecoration: 'none' }}
                >
                  Open Tasks →
                </Link>
              </div>
            </div>
          </div>
        );

      case 'analytics-pies':
        return (
          <div className="pies-wrap">
            <div className="pies-toolbar">
              <span className="emp-secondary">2nd Chart View:</span>
              <div className="filter-pills">
                <button
                  type="button"
                  className={`pill-btn ${pie2Mode === 'workforce' ? 'active' : ''}`}
                  onClick={() => setPie2Mode('workforce')}
                >
                  Workforce Roles
                </button>
                <button
                  type="button"
                  className={`pill-btn ${pie2Mode === 'projects' ? 'active' : ''}`}
                  onClick={() => setPie2Mode('projects')}
                >
                  Projects Status
                </button>
              </div>
            </div>

            <div className="pies-grid">
              <SvgDonutChart
                title="Tasks Breakdown"
                segments={taskPieSegments}
                totalLabel="Tasks"
              />
              {pie2Mode === 'workforce' ? (
                <SvgDonutChart
                  title="Workers by Role"
                  segments={workforcePieSegments}
                  totalLabel="Active"
                />
              ) : (
                <SvgDonutChart
                  title="Projects Status"
                  segments={projectPieSegments}
                  totalLabel="Projects"
                />
              )}
            </div>
          </div>
        );

      case 'escalation-rules':
        return (
          <form onSubmit={handleSaveThresholds} className="modal-form">
            {settingsMsg && (
              <div className="alert success" role="status">
                <span>{settingsMsg}</span>
              </div>
            )}
            {settingsError && (
              <div className="alert error" role="alert">
                <span>{settingsError}</span>
              </div>
            )}
            <div className="form-grid-2">
              <div className="form-group">
                <label htmlFor="wsHighPct">Switch to HIGH at (%)</label>
                <input
                  id="wsHighPct"
                  type="number"
                  min={1}
                  max={98}
                  value={thresholdForm.highThresholdPercent}
                  onChange={(e) =>
                    setThresholdForm({
                      ...thresholdForm,
                      highThresholdPercent: e.target.value,
                    })
                  }
                  disabled={savingSettings}
                />
              </div>
              <div className="form-group">
                <label htmlFor="wsUrgentPct">Switch to URGENT at (%)</label>
                <input
                  id="wsUrgentPct"
                  type="number"
                  min={2}
                  max={99}
                  value={thresholdForm.urgentThresholdPercent}
                  onChange={(e) =>
                    setThresholdForm({
                      ...thresholdForm,
                      urgentThresholdPercent: e.target.value,
                    })
                  }
                  disabled={savingSettings}
                />
              </div>
            </div>
            <div className="emp-secondary">
              Starts MEDIUM (Normal) → HIGH at {thresholdForm.highThresholdPercent}% →
              URGENT at {thresholdForm.urgentThresholdPercent}% → OVERDUE past deadline.
            </div>
            <div className="modal-actions">
              <button type="submit" className="btn-primary" disabled={savingSettings}>
                {savingSettings ? 'Saving...' : 'Save Thresholds'}
              </button>
            </div>
          </form>
        );

      case 'recent-alerts':
      default:
        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {notifications.length === 0 ? (
              <div className="empty-state">No notifications yet.</div>
            ) : (
              notifications.map((n) => (
                <Link
                  key={n.id}
                  to="/admin/notifications"
                  className={`ws-alert-item ${n.read ? '' : 'unread'}`}
                >
                  <div className="ws-alert-top">
                    <strong>{n.title}</strong>
                    <span className="emp-secondary">
                      {(n.createdAt || '').replace('T', ' ').slice(0, 16)}
                    </span>
                  </div>
                  <div className="emp-secondary">{n.message}</div>
                </Link>
              ))
            )}
          </div>
        );
    }
  };

  return (
    <AdminLayout
      portal="admin"
      title="Admin Workspace"
      subtitle="Move, resize, and customize your live command center"
      actions={
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Link
            to="/admin/tasks"
            className="btn-primary"
            style={{ textDecoration: 'none' }}
          >
            + Tasks
          </Link>
        </div>
      }
    >
      {/* ClickUp-inspired Top Customize Bar */}
      <div className="ws-topbar">
        <div className="ws-topbar-left">
          <div className="ws-view-tabs">
            <span className="ws-view-tab active">Workspace</span>
            <Link to="/admin/tasks" className="ws-view-tab">
              Tasks
            </Link>
            <Link to="/admin/calendar" className="ws-view-tab">
              Calendar
            </Link>
            <Link to="/admin/notifications" className="ws-view-tab">
              Notifications ({unreadCount})
            </Link>
          </div>

          <select
            aria-label="Filter workspace by client"
            className="filter-select"
            value={clientScopeId}
            onChange={(e) => setClientScopeId(e.target.value)}
          >
            <option value="ALL">All Clients</option>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.clientName}
              </option>
            ))}
          </select>
        </div>

        <div className="ws-topbar-right">
          {lastSyncedAt && (
            <span className="ws-sync-pill">Live SSE · {lastSyncedAt}</span>
          )}
          <button
            type="button"
            className="btn-sm"
            onClick={loadWorkspaceData}
            disabled={loading}
          >
            Refresh
          </button>
          <button
            type="button"
            className={`btn-sm ${customizeMode ? 'active-customize' : ''}`}
            onClick={() => setCustomizeMode((prev) => !prev)}
          >
            {customizeMode ? 'Done Moving' : 'Customize / Move'}
          </button>

          <div style={{ position: 'relative' }}>
            <button
              type="button"
              className="btn-primary btn-xs"
              onClick={() => setAddMenuOpen((prev) => !prev)}
            >
              + Add Card
            </button>

            {addMenuOpen && (
              <div className="add-card-menu">
                {layout.map((item) => {
                  const meta = CARD_CATALOG.find((c) => c.id === item.id);
                  return (
                    <label key={item.id} className="add-card-option">
                      <input
                        type="checkbox"
                        checked={item.visible}
                        onChange={(e) => setCardVisible(item.id, e.target.checked)}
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
                    resetLayout();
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

      {/* Moveable Modular Cards Grid */}
      <div className="ws-modular-grid">
        {layout
          .filter((c) => c.visible)
          .map((card) => {
            const meta = CARD_CATALOG.find((m) => m.id === card.id);
            return (
              <section
                key={card.id}
                className={`ws-card ${card.span === 2 ? 'span-2' : ''} ${
                  customizeMode ? 'customizing' : ''
                } ${draggedCardId === card.id ? 'dragging' : ''}`}
                draggable={customizeMode}
                onDragStart={() => setDraggedCardId(card.id)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => handleDropOnCard(card.id)}
                onDragEnd={() => setDraggedCardId(null)}
              >
                <div className="ws-card-head">
                  <div className="ws-card-title-wrap">
                    {customizeMode && <span className="drag-grip">⋮⋮</span>}
                    <h2>{meta?.title}</h2>
                  </div>
                  <div className="ws-card-controls">
                    {customizeMode && (
                      <>
                        <button
                          type="button"
                          className="btn-sm"
                          title="Move earlier"
                          onClick={() => moveCard(card.id, -1)}
                        >
                          ←
                        </button>
                        <button
                          type="button"
                          className="btn-sm"
                          title="Move later"
                          onClick={() => moveCard(card.id, 1)}
                        >
                          →
                        </button>
                        <button
                          type="button"
                          className="btn-sm"
                          onClick={() => toggleCardSpan(card.id)}
                        >
                          {card.span === 2 ? '1 Col' : '2 Col'}
                        </button>
                        <button
                          type="button"
                          className="btn-sm danger"
                          title="Hide card"
                          onClick={() => setCardVisible(card.id, false)}
                        >
                          Hide
                        </button>
                      </>
                    )}
                  </div>
                </div>

                <div className="ws-card-body">{renderCardBody(card.id)}</div>
              </section>
            );
          })}
      </div>

      {hiddenCards.length > 0 && (
        <div className="emp-secondary" style={{ marginTop: 12 }}>
          Hidden cards ({hiddenCards.length}): use <strong>+ Add Card</strong> above to restore them.
        </div>
      )}

      {/* Bottom Quick Access Dock (D, E, C, N + Quick Access) */}
      <div className="quick-access-dock">
        {dockOpen && (
          <div className="quick-access-circles">
            <Link to="/admin/departments" className="qa-circle" title="Departments">
              D
            </Link>
            <Link to="/admin/employees" className="qa-circle" title="Employees">
              E
            </Link>
            <Link to="/admin/clients" className="qa-circle" title="Clients">
              C
            </Link>
            <Link
              to="/admin/notifications"
              className={`qa-circle ${unreadCount > 0 ? 'has-unread' : ''}`}
              title="Notifications"
            >
              N
            </Link>
            <Link to="/admin/tasks" className="qa-circle" title="Tasks">
              T
            </Link>
            <Link to="/admin/calendar" className="qa-circle qa-wide" title="Calendar">
              Cal
            </Link>
          </div>
        )}
        <button
          type="button"
          className="qa-toggle-btn"
          onClick={() => setDockOpen((prev) => !prev)}
        >
          {dockOpen ? 'Quick Access ▾' : 'Quick Access ▸'}
        </button>
      </div>
    </AdminLayout>
  );
}