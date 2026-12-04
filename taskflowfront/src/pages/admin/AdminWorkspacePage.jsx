import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import AdminLayout from '../../components/AdminLayout';
import StitchIcon from '../../components/StitchIcon';
import {
  KpiCarousel,
  PinnedItemsWidget,
  QuickAccessDock,
  StitchKpiStrip,
  SvgDonutChart,
  TodoWidget,
  WorkspaceModularGrid,
  WorkspaceTopBar,
  useWorkspaceLayout,
} from '../../components/workspace/WorkspaceWidgets';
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

const ADMIN_CARD_CATALOG = [
  {
    id: 'task-distribution',
    title: 'Deliverable & Task Distribution',
    subtitle: 'Organization-wide task status across active projects',
    defaultSpan: 1,
    colSpan: 7,
  },
  {
    id: 'pending-approvals',
    title: 'Pending Approvals',
    subtitle: 'Items requiring administrator action',
    defaultSpan: 1,
    colSpan: 5,
  },
  {
    id: 'department-insights',
    title: 'Department Insights',
    subtitle: 'Headcount, department heads, and active status',
    defaultSpan: 1,
    colSpan: 7,
  },
  {
    id: 'recent-alerts',
    title: 'Recent Activity',
    subtitle: 'Live organizational feed & notifications',
    defaultSpan: 1,
    colSpan: 5,
  },
  {
    id: 'escalation-rules',
    title: 'Priority & Overdue Automation',
    subtitle: 'Configure automatic HIGH and URGENT SLA thresholds',
    defaultSpan: 1,
    colSpan: 6,
  },
  {
    id: 'analytics-pies',
    title: 'Task, Team & Project Breakdowns',
    subtitle: 'Interactive ring charts by status, role, and project state',
    defaultSpan: 1,
    colSpan: 6,
  },
  {
    id: 'pinned-items',
    title: 'Pinned Items',
    subtitle: 'Quick access shortcuts & bookmarked records',
    defaultSpan: 1,
    colSpan: 6,
  },
  {
    id: 'todo-list',
    title: 'To-do List',
    subtitle: 'Personal administrator checklist',
    defaultSpan: 1,
    colSpan: 6,
  },
  {
    id: 'kpi-carousel',
    title: 'Detailed Metrics Carousel',
    subtitle: 'Cycle through all organization entity counts',
    defaultSpan: 2,
    defaultVisible: false,
  },
];

function formatRelTime(iso) {
  if (!iso) return '';
  return iso.replace('T', ' ').slice(0, 16);
}

export default function AdminWorkspacePage() {
  const { user } = useAuth();
  const uid = user?.id || 'default';

  const {
    layout,
    draggedCardId,
    setDraggedCardId,
    moveCard,
    handleDropOnCard,
    toggleCardSpan,
    setCardVisible,
    resetLayout,
    hiddenCards,
  } = useWorkspaceLayout(`taskflow_admin_ws_layout_v2_${uid}`, ADMIN_CARD_CATALOG);

  const [customizeMode, setCustomizeMode] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [clientScopeId, setClientScopeId] = useState('ALL');
  const [lastSyncedAt, setLastSyncedAt] = useState('');
  const [loading, setLoading] = useState(true);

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

  const [pie2Mode, setPie2Mode] = useState('workforce');
  const [thresholdForm, setThresholdForm] = useState({
    highThresholdPercent: 70,
    urgentThresholdPercent: 90,
  });
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsMsg, setSettingsMsg] = useState('');
  const [settingsError, setSettingsError] = useState('');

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
      setNotifications(notifList.slice(0, 8));
      if (escSettings) {
        setThresholdForm({
          highThresholdPercent: escSettings.highThresholdPercent ?? 70,
          urgentThresholdPercent: escSettings.urgentThresholdPercent ?? 90,
        });
      }
      setLastSyncedAt(
        new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadWorkspaceData();
  }, [loadWorkspaceData]);

  useEffect(() => {
    return subscribeToNotificationStream({
      onUnreadCount: (c) => {
        if (typeof c?.unreadCount === 'number') setUnreadCount(c.unreadCount);
      },
      onNotification: (incoming) => {
        setNotifications((prev) => {
          const withoutDup = prev.filter((item) => item.id !== incoming.id);
          return [incoming, ...withoutDup].slice(0, 8);
        });
        loadWorkspaceData();
      },
    });
  }, [loadWorkspaceData]);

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

  const memberCountByDept = useMemo(() => {
    const map = new Map();
    for (const emp of employees) {
      for (const dId of emp.departmentIds || []) {
        map.set(dId, (map.get(dId) || 0) + 1);
      }
    }
    return map;
  }, [employees]);

  const topKpiItems = useMemo(() => {
    const enabledEmps = employees.filter((e) => e.enabled).length;
    const activeDepts = departments.filter((d) => d.active).length;
    const activeClients = clients.filter((c) => c.active).length;
    const activeProjects = scopedProjects.filter(
      (p) => p.status === 'ACTIVE' || p.status === 'PLANNED'
    ).length;
    const completedDelivs = scopedDeliverables.filter(
      (d) => d.status === 'COMPLETED'
    ).length;
    const delivPct = scopedDeliverables.length
      ? Math.round((completedDelivs / scopedDeliverables.length) * 100)
      : 0;
    const overdueTasks = scopedTasks.filter(
      (t) => t.overdue || t.status === 'OVERDUE'
    ).length;
    const inReviewTasks = scopedTasks.filter((t) => t.status === 'IN_REVIEW').length;

    return [
      {
        label: 'Total Employees',
        value: employees.length,
        badge: `${enabledEmps} Active`,
        badgeTone: 'success',
        subtitle: `Across ${activeDepts} active departments`,
        icon: 'groups',
        iconColor: 'var(--primary)',
        to: '/admin/employees',
      },
      {
        label: 'Active Clients',
        value: activeClients,
        badge: `${scopedCampaigns.length} Campaigns`,
        badgeTone: '',
        subtitle: `${clients.length} total client accounts`,
        icon: 'apartment',
        iconColor: 'var(--secondary)',
        to: '/admin/clients',
      },
      {
        label: 'Active Projects',
        value: activeProjects,
        badge: `${scopedDeliverables.length} Deliverables`,
        badgeTone: 'success',
        subtitle: `${delivPct}% deliverable completion`,
        icon: 'folder_open',
        iconColor: 'var(--primary)',
        to: '/admin/projects',
      },
      {
        label: 'Task Statistics',
        value: scopedTasks.length,
        badge: `${overdueTasks} Overdue`,
        badgeTone: overdueTasks > 0 ? 'danger' : 'success',
        subtitle: `${pendingProfiles.length + inReviewTasks} pending approvals & reviews`,
        icon: 'task_alt',
        iconColor: 'var(--warning)',
        to: '/admin/tasks',
      },
    ];
  }, [
    employees,
    departments,
    clients,
    scopedCampaigns.length,
    scopedProjects,
    scopedDeliverables,
    scopedTasks,
    pendingProfiles.length,
  ]);

  const kpiCarouselItems = useMemo(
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

  const taskDistributionBars = useMemo(() => {
    let completed = 0;
    let inProgress = 0;
    let inReview = 0;
    let notStarted = 0;
    let overdue = 0;

    for (const t of scopedTasks) {
      if (t.status === 'COMPLETED') completed++;
      else if (t.overdue || t.status === 'OVERDUE') overdue++;
      else if (t.status === 'IN_REVIEW' || t.status === 'REVISION_REQUIRED') inReview++;
      else if (t.status === 'IN_PROGRESS') inProgress++;
      else if (t.status !== 'CANCELLED') notStarted++;
    }

    const maxVal = Math.max(1, completed, inProgress, inReview, notStarted, overdue);
    return [
      { label: 'Completed', value: completed, pct: Math.round((completed / maxVal) * 100), bg: 'var(--success)' },
      { label: 'In Progress', value: inProgress, pct: Math.round((inProgress / maxVal) * 100), bg: 'linear-gradient(180deg, #F0528B 0%, #FF8066 100%)' },
      { label: 'In Review', value: inReview, pct: Math.round((inReview / maxVal) * 100), bg: 'var(--warning)' },
      { label: 'Not Started', value: notStarted, pct: Math.round((notStarted / maxVal) * 100), bg: 'var(--bg-elevated)', border: '1px solid var(--border-default)' },
      { label: 'Overdue', value: overdue, pct: Math.round((overdue / maxVal) * 100), bg: 'var(--danger)', dangerText: overdue > 0 },
    ];
  }, [scopedTasks]);

  const taskPieSegments = useMemo(() => {
    let overdue = 0;
    let urgent = 0;
    let revision = 0;
    let completed = 0;
    let safeActive = 0;

    for (const t of scopedTasks) {
      if (t.status === 'COMPLETED') completed++;
      else if (t.status === 'CANCELLED') {
        // Skip cancelled
      } else if (t.overdue || t.status === 'OVERDUE') overdue++;
      else if (t.status === 'REVISION_REQUIRED') revision++;
      else if (t.priority === 'URGENT') urgent++;
      else safeActive++;
    }

    return [
      { label: 'Overdue', value: overdue, color: '#EF4444' },
      { label: 'Urgent', value: urgent, color: '#F59E0B' },
      { label: 'Revised', value: revision, color: '#F0528B' },
      { label: 'On Track', value: safeActive, color: '#FF8066' },
      { label: 'Completed', value: completed, color: '#22C55E' },
    ];
  }, [scopedTasks]);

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
      { label: 'Managers', value: mgrs, color: '#F0528B' },
      { label: 'Team Leads', value: leads, color: '#F59E0B' },
      { label: 'Employees', value: staff, color: '#22C55E' },
    ];
  }, [employees]);

  const projectPieSegments = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10);
    let completed = 0;
    let overdue = 0;
    let active = 0;
    let paused = 0;

    for (const p of scopedProjects) {
      if (p.status === 'COMPLETED') completed++;
      else if (p.status === 'ON_HOLD' || p.status === 'CANCELLED') paused++;
      else if (p.endDate && p.endDate < today) overdue++;
      else active++;
    }
    return [
      { label: 'Active / Planned', value: active, color: '#FF8066' },
      { label: 'Completed', value: completed, color: '#22C55E' },
      { label: 'Due Passed', value: overdue, color: '#EF4444' },
      { label: 'On Hold / Closed', value: paused, color: '#92929B' },
    ];
  }, [scopedProjects]);

  const approvalQueueItems = useMemo(() => {
    const items = [];
    for (const req of pendingProfiles.slice(0, 3)) {
      items.push({
        key: `prof-${req.id}`,
        title: `Profile Change: ${req.currentFullName}`,
        subtitle: `Requested update (${req.employeeCode})`,
        actionLabel: 'Review',
        tone: 'default',
        to: '/admin/profile',
      });
    }
    const escalated = scopedTasks
      .filter((t) => t.overdue || t.status === 'OVERDUE')
      .slice(0, 2);
    for (const t of escalated) {
      items.push({
        key: `esc-${t.id}`,
        title: `Escalation Alert: ${t.title}`,
        subtitle: `${t.clientName} · Assigned to ${t.assignedToName}`,
        actionLabel: 'Inspect',
        tone: 'danger',
        to: `/admin/tasks?taskId=${t.id}`,
      });
    }
    const unassignedDepts = departments.filter((d) => d.active && !d.departmentHeadId).slice(0, 2);
    for (const d of unassignedDepts) {
      items.push({
        key: `dept-${d.id}`,
        title: `Assign Head: ${d.departmentName}`,
        subtitle: 'Department currently has no assigned head',
        actionLabel: 'Assign',
        tone: 'default',
        to: '/admin/departments',
      });
    }
    return items.slice(0, 4);
  }, [pendingProfiles, scopedTasks, departments]);

  const filteredDepartments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = q
      ? departments.filter(
          (d) =>
            d.departmentName.toLowerCase().includes(q) ||
            (d.departmentHeadName || '').toLowerCase().includes(q)
        )
      : departments;
    return list.slice(0, 5);
  }, [departments, searchQuery]);

  const filteredNotifications = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = q
      ? notifications.filter(
          (n) =>
            n.title.toLowerCase().includes(q) ||
            n.message.toLowerCase().includes(q)
        )
      : notifications;
    return list.slice(0, 5);
  }, [notifications, searchQuery]);

  const pinOptionGroups = useMemo(
    () => [
      {
        type: 'CLIENT',
        label: 'Client',
        items: clients.map((c) => ({
          id: c.id,
          label: `${c.clientName} (Mgr: ${c.managerName})`,
          to: '/admin/clients',
        })),
      },
      {
        type: 'PROJECT',
        label: 'Project',
        items: projects.map((p) => ({
          id: p.id,
          label: `${p.name} — ${p.clientName}`,
          to: '/admin/projects',
        })),
      },
      {
        type: 'EMPLOYEE',
        label: 'Employee',
        items: employees.map((e) => ({
          id: e.employeeId,
          label: `${e.fullName} (${e.employeeCode})`,
          to: '/admin/employees',
        })),
      },
      {
        type: 'TASK',
        label: 'Task',
        items: tasks.map((t) => ({
          id: t.id,
          label: `${t.title} — ${t.assignedToName}`,
          to: `/admin/tasks?taskId=${t.id}`,
        })),
      },
    ],
    [clients, projects, employees, tasks]
  );

  const handleSaveThresholds = async (e) => {
    e.preventDefault();
    setSettingsMsg('');
    setSettingsError('');
    const high = Number(thresholdForm.highThresholdPercent);
    const urgent = Number(thresholdForm.urgentThresholdPercent);
    if (
      !Number.isInteger(high) ||
      !Number.isInteger(urgent) ||
      high < 1 ||
      high >= urgent ||
      urgent > 99
    ) {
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

  const renderHeaderAction = (cardId) => {
    switch (cardId) {
      case 'task-distribution':
        return (
          <span className="emp-code" style={{ fontSize: 11 }}>
            {scopedTasks.length} Tasks
          </span>
        );
      case 'pending-approvals':
        return approvalQueueItems.length > 0 ? (
          <span className="kpi-badge warning">{approvalQueueItems.length} Urgent</span>
        ) : null;
      case 'department-insights':
        return (
          <Link to="/admin/departments" className="stitch-inline-link">
            Manage →
          </Link>
        );
      case 'recent-alerts':
        return (
          <Link to="/admin/notifications" className="stitch-inline-link">
            Live feed
          </Link>
        );
      default:
        return null;
    }
  };

  const renderCardBody = (cardId) => {
    switch (cardId) {
      case 'task-distribution': {
        const onTrack = scopedDeliverables.filter((d) => d.status !== 'NOT_STARTED').length;
        return (
          <>
            <div className="stitch-bar-chart">
              {taskDistributionBars.map((bar) => (
                <div key={bar.label} className="stitch-bar-col">
                  <span
                    className={`stitch-bar-val ${bar.dangerText ? 'text-danger-accent' : ''}`}
                  >
                    {bar.value}
                  </span>
                  <div
                    className="stitch-bar-fill"
                    style={{
                      height: `${Math.max(8, bar.pct)}%`,
                      background: bar.bg,
                      border: bar.border || 'none',
                    }}
                  />
                  <span className="stitch-bar-label">{bar.label}</span>
                </div>
              ))}
            </div>
            <div className="stitch-chart-footer">
              <span>
                Active deliverables:{' '}
                <strong style={{ color: 'var(--text-primary)' }} className="tabular-nums">
                  {onTrack} / {scopedDeliverables.length}
                </strong>
              </span>
              <Link to="/admin/tasks" className="stitch-inline-link">
                View all tasks →
              </Link>
            </div>
          </>
        );
      }

      case 'pending-approvals':
        return approvalQueueItems.length === 0 ? (
          <div className="empty-state" style={{ padding: '24px 12px' }}>
            All approvals and escalations are clear.
          </div>
        ) : (
          <div className="stitch-divide-list">
            {approvalQueueItems.map((item) => (
              <div key={item.key} className="stitch-divide-row">
                <div style={{ minWidth: 0 }}>
                  <div className="stitch-row-title">{item.title}</div>
                  <div className="stitch-row-sub">{item.subtitle}</div>
                </div>
                <Link
                  to={item.to}
                  className={`btn-sm ${item.tone === 'danger' ? 'danger' : ''}`}
                  style={{ textDecoration: 'none' }}
                >
                  {item.actionLabel}
                </Link>
              </div>
            ))}
          </div>
        );

      case 'department-insights':
        return filteredDepartments.length === 0 ? (
          <div className="empty-state">No departments created yet.</div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Department</th>
                  <th>Head</th>
                  <th>Members</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {filteredDepartments.map((dept) => (
                  <tr key={dept.id}>
                    <td>
                      <strong>{dept.departmentName}</strong>
                    </td>
                    <td className="text-muted">
                      {dept.departmentHeadName || 'Unassigned'}
                    </td>
                    <td className="font-mono tabular-nums">
                      {memberCountByDept.get(dept.id) || 0}
                    </td>
                    <td>
                      <span className={`status-badge ${dept.active ? 'active' : 'inactive'}`}>
                        {dept.active ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );

      case 'recent-alerts':
        return filteredNotifications.length === 0 ? (
          <div className="empty-state">No recent activity notifications.</div>
        ) : (
          <div className="stitch-activity-list">
            {filteredNotifications.map((n) => {
              const dotColor = n.actionRequired
                ? 'var(--danger)'
                : n.read
                  ? 'var(--success)'
                  : 'var(--primary)';
              return (
                <Link
                  key={n.id}
                  to="/admin/notifications"
                  className="stitch-activity-item"
                >
                  <span
                    className="stitch-activity-dot"
                    style={{ background: dotColor }}
                    aria-hidden="true"
                  />
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div className="stitch-row-title" style={{ fontSize: 13 }}>
                      {n.title}
                    </div>
                    <div className="stitch-row-sub font-mono" style={{ fontSize: 11.5 }}>
                      {formatRelTime(n.createdAt)} · {n.message}
                    </div>
                  </div>
                </Link>
              );
            })}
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

      case 'pinned-items':
        return (
          <PinnedItemsWidget
            storageKey={`taskflow_admin_workspace_pins_${uid}`}
            coreLinks={[
              {
                title: 'Client Directory',
                subtitle: `${clients.length} total clients · manage accounts & deadlines`,
                to: '/admin/clients',
              },
              {
                title: 'Projects',
                subtitle: `${scopedProjects.length} active/visible projects`,
                to: '/admin/projects',
              },
              {
                title: 'Employee Profile & Approvals',
                subtitle: `${employees.length} profiles · ${pendingProfiles.length} pending approval`,
                to: '/admin/profile',
              },
            ]}
            optionGroups={pinOptionGroups}
          />
        );

      case 'todo-list':
        return (
          <TodoWidget
            storageKey={`taskflow_admin_workspace_todos_${uid}`}
            tasksLink="/admin/tasks"
          />
        );

      case 'kpi-carousel':
      default:
        return <KpiCarousel items={kpiCarouselItems} loading={loading} windowSize={4} />;
    }
  };

  return (
    <AdminLayout
      portal="admin"
      title="Organization Overview"
      breadcrumb="Admin Workspace"
      searchValue={searchQuery}
      onSearchChange={setSearchQuery}
      searchPlaceholder="Search departments, activity..."
      actions={
        <Link
          to="/admin/employees"
          className="btn-primary"
          style={{ textDecoration: 'none' }}
        >
          <StitchIcon name="add" size={18} />
          <span>Add Employee</span>
        </Link>
      }
    >
      <StitchKpiStrip items={topKpiItems} loading={loading} />

      <WorkspaceTopBar
        tabs={[
          { label: 'Overview', active: true },
          { label: 'Tasks', to: '/admin/tasks' },
          { label: 'Calendar', to: '/admin/calendar' },
          { label: `Notifications (${unreadCount})`, to: '/admin/notifications' },
        ]}
        filterSlot={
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
        }
        lastSyncedAt={lastSyncedAt}
        loading={loading}
        onRefresh={loadWorkspaceData}
        customizeMode={customizeMode}
        onToggleCustomize={() => setCustomizeMode((prev) => !prev)}
        layout={layout}
        catalog={ADMIN_CARD_CATALOG}
        onSetCardVisible={setCardVisible}
        onResetLayout={() => {
          resetLayout();
          setCustomizeMode(false);
        }}
      />

      <WorkspaceModularGrid
        layout={layout}
        catalog={ADMIN_CARD_CATALOG}
        customizeMode={customizeMode}
        draggedCardId={draggedCardId}
        setDraggedCardId={setDraggedCardId}
        onDropOnCard={handleDropOnCard}
        onMoveCard={moveCard}
        onToggleSpan={toggleCardSpan}
        onHideCard={(id) => setCardVisible(id, false)}
        renderBody={renderCardBody}
        renderHeaderAction={renderHeaderAction}
        hiddenCount={hiddenCards.length}
      />

      <QuickAccessDock
        items={[
          { code: 'D', label: 'Departments', to: '/admin/departments' },
          { code: 'E', label: 'Employees', to: '/admin/employees' },
          { code: 'C', label: 'Clients', to: '/admin/clients' },
          {
            code: 'N',
            label: 'Notifications',
            to: '/admin/notifications',
            highlight: unreadCount > 0,
          },
          { code: 'T', label: 'Tasks', to: '/admin/tasks' },
          { code: 'Cal', label: 'Calendar', to: '/admin/calendar' },
        ]}
      />
    </AdminLayout>
  );
}
