import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import AdminLayout from '../../components/AdminLayout';
import {
  KpiCarousel,
  PinnedItemsWidget,
  QuickAccessDock,
  TodoWidget,
  WorkspaceModularGrid,
  WorkspaceTopBar,
  useWorkspaceLayout,
} from '../../components/workspace/WorkspaceWidgets';
import { useAuth } from '../../context/AuthContext';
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
  { id: 'kpi-carousel', title: 'Workspace Metrics', defaultSpan: 1 },
  { id: 'client-info', title: 'Client Info', defaultSpan: 1 },
  { id: 'pinned-items', title: 'Pinned Items', defaultSpan: 1 },
  { id: 'risk-counters', title: 'Task Risk Alerts', defaultSpan: 1 },
  { id: 'todo-list', title: 'To-do List', defaultSpan: 2 },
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
  } = useWorkspaceLayout(`taskflow_manager_ws_layout_${uid}`, MANAGER_CARD_CATALOG);

  const [customizeMode, setCustomizeMode] = useState(false);
  const [clientScopeId, setClientScopeId] = useState('ALL');
  const [clientOffset, setClientOffset] = useState(0);

  const [clients, setClients] = useState([]);
  const [campaigns, setCampaigns] = useState([]);
  const [projects, setProjects] = useState([]);
  const [deliverables, setDeliverables] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [team, setTeam] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [lastSyncedAt, setLastSyncedAt] = useState('');

  const loadData = useCallback(async () => {
    try {
      const [cl, ca, pr, de, ta, emp, notifCounts] = await Promise.all([
        clientService.getAll().catch(() => []),
        campaignService.getAll().catch(() => []),
        projectService.getAll().catch(() => []),
        deliverableService.getAll().catch(() => []),
        taskService.getAll().catch(() => []),
        employeeService.getAll().catch(() => []),
        notificationService.getUnreadCount().catch(() => ({ unreadCount: 0 })),
      ]);
      setClients(cl);
      setCampaigns(ca);
      setProjects(pr);
      setDeliverables(de);
      setTasks(ta);
      setTeam(emp);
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

  const kpiItems = useMemo(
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

  const riskCounts = useMemo(() => {
    const overdue = scopedTasks.filter(
      (t) => t.overdue || t.status === 'OVERDUE'
    ).length;
    const urgent = scopedTasks.filter(
      (t) =>
        t.priority === 'URGENT' &&
        t.status !== 'COMPLETED' &&
        t.status !== 'CANCELLED'
    ).length;
    return { overdue, urgent };
  }, [scopedTasks]);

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

  const renderCardBody = (cardId) => {
    switch (cardId) {
      case 'kpi-carousel':
        return <KpiCarousel items={kpiItems} loading={loading} windowSize={3} />;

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
                setClientOffset((prev) => (prev - 1 + clients.length) % Math.max(1, clients.length))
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
                  <div className="emp-secondary">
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
                title: 'Project',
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

      case 'risk-counters':
        return (
          <div className="risk-counters-grid">
            <Link to="/manager/tasks" className="risk-counter-box overdue">
              <span>No. of Tasks Overdue</span>
              <strong>{loading ? '—' : riskCounts.overdue}</strong>
            </Link>
            <Link to="/manager/tasks" className="risk-counter-box urgent">
              <span>No. of Tasks Urgent</span>
              <strong>{loading ? '—' : riskCounts.urgent}</strong>
            </Link>
          </div>
        );

      case 'todo-list':
      default:
        return (
          <TodoWidget
            storageKey={`taskflow_manager_todos_${uid}`}
            tasksLink="/manager/tasks"
          />
        );
    }
  };

  return (
    <AdminLayout
      portal="manager"
      title="Manager Workspace"
      subtitle="Clients, campaigns, projects, deliverables, and team tasks in one moveable workspace"
      actions={
        <Link to="/manager/tasks" className="btn-primary" style={{ textDecoration: 'none' }}>
          + Tasks
        </Link>
      }
    >
      <WorkspaceTopBar
        tabs={[
          { label: 'Workspace', active: true },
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