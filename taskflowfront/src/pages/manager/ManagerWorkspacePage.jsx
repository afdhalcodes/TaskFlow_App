import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import AdminLayout from '../../components/AdminLayout';
import StitchIcon from '../../components/StitchIcon';
import {
  KpiCarousel,
  PinnedItemsWidget,
  QuickAccessDock,
  StitchKpiStrip,
  TodoWidget,
  WorkspaceModularGrid,
  WorkspaceTopBar,
  useWorkspaceLayout,
} from '../../components/workspace/WorkspaceWidgets';
import { useAuth } from '../../context/AuthContext';
import { calendarService } from '../../services/calendarService';
import { campaignService } from '../../services/campaignService';
import { clientService } from '../../services/clientService';
import { deliverableService } from '../../services/deliverableService';
import { employeeService } from '../../services/employeeService';
import {
  notificationService,
  subscribeToNotificationStream,
} from '../../services/notificationService';
import { projectService } from '../../services/projectService';
import { taskService } from '../../services/taskService';
import '../admin/AdminWorkspacePage.css';

const MANAGER_CARD_CATALOG = [
  {
    id: 'deliverable-progress',
    title: 'Deliverable Progress',
    subtitle: 'Active client deliverables and completion velocity',
    defaultSpan: 1,
    colSpan: 7,
  },
  {
    id: 'upcoming-deadlines',
    title: 'Upcoming Deadlines',
    subtitle: 'Next scheduled milestones across your scope',
    defaultSpan: 1,
    colSpan: 5,
  },
  {
    id: 'team-performance',
    title: 'Team Performance',
    subtitle: 'Assigned tasks, completions, and delivery rates',
    defaultSpan: 1,
    colSpan: 7,
  },
  {
    id: 'recent-activities',
    title: 'Recent Activities',
    subtitle: 'Latest submissions, approvals, and client alerts',
    defaultSpan: 1,
    colSpan: 5,
  },
  {
    id: 'client-info',
    title: 'Client Portfolio Carousel',
    subtitle: 'Cycle through assigned client accounts & deadlines',
    defaultSpan: 1,
    colSpan: 6,
  },
  {
    id: 'pinned-items',
    title: 'Pinned Items',
    subtitle: 'Core workflow shortcuts & bookmarked items',
    defaultSpan: 1,
    colSpan: 6,
  },
  {
    id: 'todo-list',
    title: 'To-do List',
    subtitle: 'Personal manager notes & action items',
    defaultSpan: 2,
  },
  {
    id: 'kpi-carousel',
    title: 'Entity Counters Carousel',
    subtitle: 'Visible campaigns, projects, deliverables, and tasks',
    defaultSpan: 2,
    defaultVisible: false,
  },
];

export default function ManagerWorkspacePage() {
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
  } = useWorkspaceLayout(`taskflow_manager_ws_layout_v2_${uid}`, MANAGER_CARD_CATALOG);

  const [customizeMode, setCustomizeMode] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [clientScopeId, setClientScopeId] = useState('ALL');
  const [clientOffset, setClientOffset] = useState(0);

  const [clients, setClients] = useState([]);
  const [campaigns, setCampaigns] = useState([]);
  const [projects, setProjects] = useState([]);
  const [deliverables, setDeliverables] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [team, setTeam] = useState([]);
  const [deadlines, setDeadlines] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [lastSyncedAt, setLastSyncedAt] = useState('');

  const loadData = useCallback(async () => {
    try {
      const [cl, ca, pr, de, ta, emp, dl, notifList, notifCounts] = await Promise.all([
        clientService.getAll().catch(() => []),
        campaignService.getAll().catch(() => []),
        projectService.getAll().catch(() => []),
        deliverableService.getAll().catch(() => []),
        taskService.getAll().catch(() => []),
        employeeService.getAll().catch(() => []),
        calendarService.getDeadlines().catch(() => []),
        notificationService.getAll(false).catch(() => []),
        notificationService.getUnreadCount().catch(() => ({ unreadCount: 0 })),
      ]);
      setClients(cl);
      setCampaigns(ca);
      setProjects(pr);
      setDeliverables(de);
      setTasks(ta);
      setTeam(emp);
      setDeadlines(dl);
      setNotifications(notifList.slice(0, 6));
      setUnreadCount(notifCounts?.unreadCount ?? 0);
      setLastSyncedAt(
        new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    return subscribeToNotificationStream({
      onUnreadCount: (c) => {
        if (typeof c?.unreadCount === 'number') setUnreadCount(c.unreadCount);
      },
      onNotification: () => {
        loadData();
      },
    });
  }, [loadData]);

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

  const topKpiItems = useMemo(() => {
    const activeClients = clients.filter((c) => c.active).length;
    const activePct = clients.length
      ? Math.round((activeClients / clients.length) * 100)
      : 0;
    const activeProjects = scopedProjects.filter(
      (p) => p.status === 'ACTIVE' || p.status === 'PLANNED'
    ).length;
    const completedTasks = scopedTasks.filter((t) => t.status === 'COMPLETED').length;
    const compPct = scopedTasks.length
      ? Math.round((completedTasks / scopedTasks.length) * 100)
      : 0;
    const overdue = scopedTasks.filter((t) => t.overdue || t.status === 'OVERDUE').length;
    const inReview = scopedTasks.filter((t) => t.status === 'IN_REVIEW').length;

    return [
      {
        label: 'Assigned Clients',
        value: clients.length,
        badge: `${activePct}% Active`,
        badgeTone: 'success',
        subtitle: `${scopedCampaigns.length} campaigns running`,
        icon: 'apartment',
        iconColor: 'var(--secondary)',
        to: '/manager/clients',
      },
      {
        label: 'Active Projects',
        value: activeProjects,
        badge: `${scopedDeliverables.length} Deliverables`,
        badgeTone: '',
        subtitle: `${scopedProjects.length} total projects visible`,
        icon: 'folder_open',
        iconColor: 'var(--primary)',
        to: '/manager/projects',
      },
      {
        label: 'Completed Tasks',
        value: completedTasks,
        badge: `${compPct}% of ${scopedTasks.length}`,
        badgeTone: 'success',
        subtitle: `${inReview} awaiting review`,
        icon: 'check_circle',
        iconColor: 'var(--success)',
        to: '/manager/tasks',
      },
      {
        label: 'Overdue Tasks',
        value: overdue,
        badge: overdue > 0 ? 'Needs Action' : 'All Clear',
        badgeTone: overdue > 0 ? 'danger' : 'success',
        subtitle: `${scopedTasks.filter((t) => t.priority === 'URGENT' && t.status !== 'COMPLETED').length} urgent active tasks`,
        icon: 'warning',
        iconColor: 'var(--danger)',
        to: '/manager/tasks',
      },
    ];
  }, [clients, scopedCampaigns.length, scopedProjects, scopedDeliverables.length, scopedTasks]);

  const deliverableProgressRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return scopedDeliverables
      .filter(
        (d) =>
          !q ||
          d.name.toLowerCase().includes(q) ||
          (d.clientName || '').toLowerCase().includes(q)
      )
      .slice(0, 4)
      .map((d) => {
        const linked = scopedTasks.filter(
          (t) => t.parentType === 'DELIVERABLE' && t.parentNodeId === d.id
        );
        const done = linked.filter((t) => t.status === 'COMPLETED').length;
        const pct =
          linked.length > 0
            ? Math.round((done / linked.length) * 100)
            : d.status === 'COMPLETED'
              ? 100
              : d.status === 'IN_REVIEW'
                ? 85
                : d.status === 'IN_PROGRESS'
                  ? 50
                  : 10;
        return {
          ...d,
          totalTasks: linked.length,
          doneTasks: done,
          pct,
        };
      });
  }, [scopedDeliverables, scopedTasks, searchQuery]);

  const teamPerformanceRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return team
      .filter((m) => !q || m.fullName.toLowerCase().includes(q))
      .map((member) => {
        const assigned = scopedTasks.filter(
          (t) => t.assignedToProfileId === member.employeeId
        );
        const completed = assigned.filter((t) => t.status === 'COMPLETED').length;
        const overdue = assigned.filter((t) => t.overdue || t.status === 'OVERDUE').length;
        const onTimeRate =
          assigned.length > 0
            ? Math.max(0, Math.round(((assigned.length - overdue) / assigned.length) * 100))
            : 100;
        const roleLabel = (member.roles?.[0] || '')
          .replace('ROLE_', '')
          .replace('_', ' ');
        return {
          ...member,
          roleLabel,
          assignedCount: assigned.length,
          completedCount: completed,
          onTimeRate,
        };
      })
      .sort((a, b) => b.assignedCount - a.assignedCount)
      .slice(0, 5);
  }, [team, scopedTasks, searchQuery]);

  const upcomingDeadlines = useMemo(() => {
    return deadlines
      .filter((d) => clientScopeId === 'ALL' || String(d.clientId) === clientScopeId)
      .slice(0, 4);
  }, [deadlines, clientScopeId]);

  const visibleClientsWindow = useMemo(() => {
    const source =
      clientScopeId === 'ALL'
        ? clients
        : clients.filter((c) => String(c.id) === clientScopeId);
    if (source.length === 0) return [];
    const count = Math.min(2, source.length);
    const list = [];
    for (let i = 0; i < count; i++) {
      list.push(source[(clientOffset + i) % source.length]);
    }
    return list;
  }, [clients, clientScopeId, clientOffset]);

  const kpiCarouselItems = useMemo(
    () => [
      { label: 'Projects', value: scopedProjects.length, to: '/manager/projects' },
      { label: 'Campaigns', value: scopedCampaigns.length, to: '/manager/campaigns' },
      { label: 'Deliverables', value: scopedDeliverables.length, to: '/manager/deliverables' },
      { label: 'Clients', value: clients.length, to: '/manager/clients' },
      { label: 'Tasks', value: scopedTasks.length, to: '/manager/tasks' },
      { label: 'Team Members', value: team.length, to: '/manager/team' },
    ],
    [
      scopedProjects.length,
      scopedCampaigns.length,
      scopedDeliverables.length,
      clients.length,
      scopedTasks.length,
      team.length,
    ]
  );

  const pinOptionGroups = useMemo(
    () => [
      {
        type: 'TASK',
        label: 'Task',
        items: scopedTasks.map((t) => ({
          id: t.id,
          label: `${t.title} (${t.assignedToName})`,
          to: `/manager/tasks?taskId=${t.id}`,
        })),
      },
      {
        type: 'PROJECT',
        label: 'Project',
        items: scopedProjects.map((p) => ({
          id: p.id,
          label: `${p.name} — ${p.clientName}`,
          to: '/manager/projects',
        })),
      },
      {
        type: 'CLIENT',
        label: 'Client',
        items: clients.map((c) => ({
          id: c.id,
          label: c.clientName,
          to: '/manager/clients',
        })),
      },
      {
        type: 'EMPLOYEE',
        label: 'Employee',
        items: team.map((e) => ({
          id: e.employeeId,
          label: `${e.fullName} (${e.employeeCode})`,
          to: '/manager/team',
        })),
      },
    ],
    [scopedTasks, scopedProjects, clients, team]
  );

  const renderHeaderAction = (cardId) => {
    switch (cardId) {
      case 'deliverable-progress':
        return (
          <Link to="/manager/deliverables" className="stitch-inline-link">
            All deliverables →
          </Link>
        );
      case 'upcoming-deadlines':
        return (
          <Link to="/manager/calendar" className="stitch-inline-link">
            Calendar →
          </Link>
        );
      case 'team-performance':
        return (
          <Link to="/manager/team" className="stitch-inline-link">
            Team directory →
          </Link>
        );
      default:
        return null;
    }
  };

  const renderCardBody = (cardId) => {
    switch (cardId) {
      case 'deliverable-progress':
        return deliverableProgressRows.length === 0 ? (
          <div className="empty-state">No deliverables found for this scope.</div>
        ) : (
          <div className="stitch-progress-list">
            {deliverableProgressRows.map((d) => (
              <div key={d.id} className="stitch-progress-row">
                <div className="stitch-progress-head">
                  <strong style={{ fontSize: 14, color: 'var(--text-primary)' }}>
                    {d.clientName} — {d.name}
                  </strong>
                  <span
                    className={`font-mono tabular-nums ${
                      d.pct >= 90 ? 'text-green' : ''
                    }`}
                    style={{ fontSize: 13 }}
                  >
                    {d.pct}%
                  </span>
                </div>
                <div className="stitch-progress-track">
                  <div
                    className={`stitch-progress-fill ${d.pct >= 90 ? 'is-success' : ''}`}
                    style={{ width: `${Math.max(4, d.pct)}%` }}
                  />
                </div>
                <div className="emp-secondary">
                  {d.totalTasks > 0
                    ? `${d.doneTasks} of ${d.totalTasks} tasks completed`
                    : `Status: ${(d.status || '').replace(/_/g, ' ')}`}
                  {d.dueDate ? ` · Due ${d.dueDate}` : ''}
                </div>
              </div>
            ))}
          </div>
        );

      case 'upcoming-deadlines':
        return upcomingDeadlines.length === 0 ? (
          <div className="empty-state">No upcoming deadlines scheduled.</div>
        ) : (
          <div className="stitch-divide-list">
            {upcomingDeadlines.map((dl) => (
              <Link
                key={dl.key}
                to="/manager/calendar"
                className="stitch-divide-row"
              >
                <div style={{ minWidth: 0 }}>
                  <div className="stitch-row-title">{dl.title}</div>
                  <div className="stitch-row-sub">
                    {dl.type} · {dl.ownerName}
                  </div>
                </div>
                <span
                  className={`font-mono ${
                    dl.overdue ? 'overdue-pill' : 'kpi-badge warning'
                  }`}
                >
                  {dl.deadlineDate}
                </span>
              </Link>
            ))}
          </div>
        );

      case 'team-performance':
        return teamPerformanceRows.length === 0 ? (
          <div className="empty-state">No team members found.</div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Lead / Member</th>
                  <th>Assigned</th>
                  <th>Completed</th>
                  <th>On-Time Rate</th>
                </tr>
              </thead>
              <tbody>
                {teamPerformanceRows.map((m) => (
                  <tr key={m.employeeId}>
                    <td>
                      <strong>{m.fullName}</strong>{' '}
                      <span className="text-muted">({m.roleLabel})</span>
                    </td>
                    <td className="font-mono tabular-nums">{m.assignedCount}</td>
                    <td className="font-mono tabular-nums">{m.completedCount}</td>
                    <td>
                      <span
                        className={`status-badge ${
                          m.onTimeRate >= 80 ? 'active' : 'inactive'
                        } font-mono`}
                      >
                        {m.onTimeRate}%
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );

      case 'recent-activities':
        return notifications.length === 0 ? (
          <div className="empty-state">No recent notifications.</div>
        ) : (
          <div className="stitch-activity-list">
            {notifications.slice(0, 5).map((n) => (
              <Link
                key={n.id}
                to="/manager/notifications"
                className="stitch-activity-item"
              >
                <span
                  className="stitch-activity-dot"
                  style={{
                    background: n.actionRequired ? 'var(--primary)' : 'var(--success)',
                  }}
                  aria-hidden="true"
                />
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div className="stitch-row-title" style={{ fontSize: 13 }}>
                    {n.title}
                  </div>
                  <div className="stitch-row-sub">
                    {(n.createdAt || '').replace('T', ' ').slice(0, 16)} · {n.message}
                  </div>
                </div>
              </Link>
            ))}
          </div>
        );

      case 'client-info':
        return visibleClientsWindow.length === 0 ? (
          <div className="empty-state" style={{ padding: '20px 12px' }}>
            No clients available.
          </div>
        ) : (
          <div className="ws-carousel">
            <button
              type="button"
              className="carousel-arrow"
              aria-label="Previous clients"
              onClick={() =>
                setClientOffset(
                  (prev) => (prev - 1 + clients.length) % Math.max(1, clients.length)
                )
              }
            >
              ←
            </button>
            <div
              className="carousel-track"
              style={{
                gridTemplateColumns: `repeat(${visibleClientsWindow.length}, minmax(0, 1fr))`,
              }}
            >
              {visibleClientsWindow.map((c) => (
                <Link key={c.id} to="/manager/clients" className="client-mini-card">
                  <div className="client-mini-top">
                    <strong>{c.clientName}</strong>
                    <span className={`ws-status ${c.active ? 'tone-green' : 'tone-neutral'}`}>
                      {c.active ? 'Active' : 'Inactive'}
                    </span>
                  </div>
                  <div className="emp-secondary">Contact: {c.contactPerson}</div>
                  <div className="emp-secondary">Manager: {c.managerName}</div>
                  <div className="emp-secondary font-mono">
                    Deadline: {c.deadlineDate || '—'}
                  </div>
                </Link>
              ))}
            </div>
            <button
              type="button"
              className="carousel-arrow"
              aria-label="Next clients"
              onClick={() =>
                setClientOffset((prev) => (prev + 1) % Math.max(1, clients.length))
              }
            >
              →
            </button>
          </div>
        );

      case 'pinned-items':
        return (
          <PinnedItemsWidget
            storageKey={`taskflow_manager_pins_${uid}`}
            coreLinks={[
              {
                title: 'Tasks',
                subtitle: `${scopedTasks.length} visible tasks across your branches`,
                to: '/manager/tasks',
              },
              {
                title: 'Projects',
                subtitle: `${scopedProjects.length} projects maintained`,
                to: '/manager/projects',
              },
              {
                title: 'Employee Profile',
                subtitle: `${team.length} reporting staff · update your profile`,
                to: '/manager/profile',
              },
            ]}
            optionGroups={pinOptionGroups}
          />
        );

      case 'todo-list':
        return (
          <TodoWidget
            storageKey={`taskflow_manager_todos_${uid}`}
            tasksLink="/manager/tasks"
          />
        );

      case 'kpi-carousel':
      default:
        return <KpiCarousel items={kpiCarouselItems} loading={loading} windowSize={3} />;
    }
  };

  return (
    <AdminLayout
      portal="manager"
      title="Client & Delivery Command"
      breadcrumb="Manager Workspace"
      searchValue={searchQuery}
      onSearchChange={setSearchQuery}
      searchPlaceholder="Search deliverables, team..."
      actions={
        <Link
          to="/manager/projects"
          className="btn-primary"
          style={{ textDecoration: 'none' }}
        >
          <StitchIcon name="add" size={18} />
          <span>New Project</span>
        </Link>
      }
    >
      <StitchKpiStrip items={topKpiItems} loading={loading} />

      <WorkspaceTopBar
        tabs={[
          { label: 'Command', active: true },
          { label: 'Tasks', to: '/manager/tasks' },
          { label: 'Calendar', to: '/manager/calendar' },
          { label: `Notifications (${unreadCount})`, to: '/manager/notifications' },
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
        onRefresh={loadData}
        customizeMode={customizeMode}
        onToggleCustomize={() => setCustomizeMode((prev) => !prev)}
        layout={layout}
        catalog={MANAGER_CARD_CATALOG}
        onSetCardVisible={setCardVisible}
        onResetLayout={() => {
          resetLayout();
          setCustomizeMode(false);
        }}
      />

      <WorkspaceModularGrid
        layout={layout}
        catalog={MANAGER_CARD_CATALOG}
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
          { code: 'CL', label: 'Clients', to: '/manager/clients' },
          { code: 'CA', label: 'Campaigns', to: '/manager/campaigns' },
          { code: 'P', label: 'Projects', to: '/manager/projects' },
          { code: 'D', label: 'Deliverables', to: '/manager/deliverables' },
          { code: 'T', label: 'Tasks', to: '/manager/tasks' },
          {
            code: 'N',
            label: 'Notifications',
            to: '/manager/notifications',
            highlight: unreadCount > 0,
          },
          { code: 'C', label: 'Calendar', to: '/manager/calendar' },
          { code: 'E', label: 'Employees / Team', to: '/manager/team' },
        ]}
      />
    </AdminLayout>
  );
}
