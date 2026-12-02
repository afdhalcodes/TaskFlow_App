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
import { deliverableService } from '../../services/deliverableService';
import { employeeService } from '../../services/employeeService';
import {
  notificationService,
  subscribeToNotificationStream,
} from '../../services/notificationService';
import { projectService } from '../../services/projectService';
import { taskService } from '../../services/taskService';
import '../admin/AdminWorkspacePage.css';

const LEAD_CARD_CATALOG = [
  { id: 'kpi-carousel', title: 'Workspace Metrics', defaultSpan: 1 },
  { id: 'tasks-employees', title: 'Tasks with Status & Employees', defaultSpan: 1 },
  { id: 'pinned-items', title: 'Pinned Items', defaultSpan: 1 },
  { id: 'todo-list', title: 'To-do List', defaultSpan: 1 },
  { id: 'risk-counters', title: 'Task Risk Alerts', defaultSpan: 2 },
];

function statusTone(status) {
  switch (status) {
    case 'IN_PROGRESS':
      return 'tone-blue';
    case 'COMPLETED':
      return 'tone-green';
    case 'IN_REVIEW':
      return 'tone-amber';
    case 'REVISION_REQUIRED':
    case 'OVERDUE':
    case 'CANCELLED':
      return 'tone-red';
    default:
      return 'tone-neutral';
  }
}

export default function TeamLeadWorkspacePage() {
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
  } = useWorkspaceLayout(`taskflow_lead_ws_layout_${uid}`, LEAD_CARD_CATALOG);

  const [customizeMode, setCustomizeMode] = useState(false);
  const [taskStatusFilter, setTaskStatusFilter] = useState('ALL');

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
      const [ca, pr, de, ta, emp, notifCounts] = await Promise.all([
        campaignService.getAll().catch(() => []),
        projectService.getAll().catch(() => []),
        deliverableService.getAll().catch(() => []),
        taskService.getAll().catch(() => []),
        employeeService.getAll().catch(() => []),
        notificationService.getUnreadCount().catch(() => ({ unreadCount: 0 })),
      ]);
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

  const kpiItems = useMemo(
    () => [
      { label: 'Projects', value: projects.length, to: '/lead/projects' },
      { label: 'Campaigns', value: campaigns.length, to: '/lead/campaigns' },
      { label: 'Deliverables', value: deliverables.length, to: '/lead/deliverables' },
      { label: 'Tasks', value: tasks.length, to: '/lead/tasks' },
      { label: 'Employees', value: team.length, to: '/lead/team' },
    ],
    [projects.length, campaigns.length, deliverables.length, tasks.length, team.length]
  );

  const filteredTasksList = useMemo(() => {
    if (taskStatusFilter === 'ALL') return tasks;
    if (taskStatusFilter === 'OVERDUE') {
      return tasks.filter((t) => t.overdue || t.status === 'OVERDUE');
    }
    return tasks.filter((t) => t.status === taskStatusFilter);
  }, [tasks, taskStatusFilter]);

  const riskCounts = useMemo(() => {
    const overdue = tasks.filter(
      (t) => t.overdue || t.status === 'OVERDUE'
    ).length;
    const urgent = tasks.filter(
      (t) =>
        t.priority === 'URGENT' &&
        t.status !== 'COMPLETED' &&
        t.status !== 'CANCELLED'
    ).length;
    return { overdue, urgent };
  }, [tasks]);

  const pinOptionGroups = useMemo(
    () => [
      {
        type: 'TASK',
        label: 'Task',
        items: tasks.map((t) => ({
          id: t.id,
          label: `${t.title} (${t.assignedToName})`,
          to: `/lead/tasks?taskId=${t.id}`,
        })),
      },
      {
        type: 'PROJECT',
        label: 'Project',
        items: projects.map((p) => ({
          id: p.id,
          label: `${p.name} — ${p.clientName}`,
          to: '/lead/projects',
        })),
      },
      {
        type: 'EMPLOYEE',
        label: 'Employee',
        items: team.map((e) => ({
          id: e.employeeId,
          label: `${e.fullName} (${e.employeeCode})`,
          to: '/lead/team',
        })),
      },
    ],
    [tasks, projects, team]
  );

  const renderCardBody = (cardId) => {
    switch (cardId) {
      case 'kpi-carousel':
        return <KpiCarousel items={kpiItems} loading={loading} windowSize={3} />;

      case 'tasks-employees':
        return (
          <div>
            <div className="pies-toolbar" style={{ marginBottom: 10 }}>
              <select
                aria-label="Filter tasks by status"
                className="filter-select"
                value={taskStatusFilter}
                onChange={(e) => setTaskStatusFilter(e.target.value)}
              >
                <option value="ALL">All Statuses</option>
                <option value="NOT_STARTED">Not Started</option>
                <option value="IN_PROGRESS">In Progress</option>
                <option value="IN_REVIEW">In Review</option>
                <option value="REVISION_REQUIRED">Revision Required</option>
                <option value="OVERDUE">Overdue</option>
                <option value="COMPLETED">Completed</option>
              </select>
              <Link to="/lead/tasks" className="btn-sm" style={{ textDecoration: 'none' }}>
                All Tasks →
              </Link>
            </div>

            {filteredTasksList.length === 0 ? (
              <div className="empty-state" style={{ padding: '20px 12px' }}>
                No tasks match this filter.
              </div>
            ) : (
              <div className="ws-scroll-list">
                {filteredTasksList.slice(0, 12).map((t) => (
                  <Link
                    key={t.id}
                    to={`/lead/tasks?taskId=${t.id}`}
                    className="ws-task-row"
                  >
                    <div className="ws-task-row-top">
                      <strong>{t.title}</strong>
                      <span className={`ws-status ${statusTone(t.status)}`}>
                        {(t.status || '').replace(/_/g, ' ')}
                      </span>
                    </div>
                    <div className="emp-secondary">
                      Employee: <strong>{t.assignedToName}</strong> · Priority: {t.priority}
                      {t.dueAt ? ` · Due ${t.dueAt.replace('T', ' ').slice(0, 16)}` : ''}
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        );

      case 'pinned-items':
        return (
          <PinnedItemsWidget
            storageKey={`taskflow_lead_pins_${uid}`}
            coreLinks={[
              {
                title: 'Tasks',
                subtitle: `${tasks.length} team & assigned tasks`,
                to: '/lead/tasks',
              },
              {
                title: 'Project',
                subtitle: `${projects.length} projects you are in`,
                to: '/lead/projects',
              },
              {
                title: 'Employee Profile',
                subtitle: `${team.length} employees · update your profile`,
                to: '/lead/profile',
              },
            ]}
            optionGroups={pinOptionGroups}
          />
        );

      case 'todo-list':
        return (
          <TodoWidget
            storageKey={`taskflow_lead_todos_${uid}`}
            tasksLink="/lead/tasks"
          />
        );

      case 'risk-counters':
      default:
        return (
          <div className="risk-counters-grid">
            <Link to="/lead/tasks" className="risk-counter-box overdue">
              <span>No. of Tasks Overdue</span>
              <strong>{loading ? '—' : riskCounts.overdue}</strong>
            </Link>
            <Link to="/lead/tasks" className="risk-counter-box urgent">
              <span>No. of Tasks Urgent</span>
              <strong>{loading ? '—' : riskCounts.urgent}</strong>
            </Link>
          </div>
        );
    }
  };

  return (
    <AdminLayout
      portal="lead"
      title="Team Lead Workspace"
      subtitle="Track assigned projects, deliverables, tasks with employees, and urgent alerts"
      actions={
        <Link to="/lead/tasks" className="btn-primary" style={{ textDecoration: 'none' }}>
          + Tasks
        </Link>
      }
    >
      <WorkspaceTopBar
        tabs={[
          { label: 'Workspace', active: true },
          { label: 'Tasks', to: '/lead/tasks' },
          { label: 'Calendar', to: '/lead/calendar' },
          { label: `Notifications (${unreadCount})`, to: '/lead/notifications' },
        ]}
        lastSyncedAt={lastSyncedAt}
        loading={loading}
        onRefresh={loadData}
        customizeMode={customizeMode}
        onToggleCustomize={() => setCustomizeMode((prev) => !prev)}
        layout={layout}
        catalog={LEAD_CARD_CATALOG}
        onSetCardVisible={setCardVisible}
        onResetLayout={() => {
          resetLayout();
          setCustomizeMode(false);
        }}
      />

      <WorkspaceModularGrid
        layout={layout}
        catalog={LEAD_CARD_CATALOG}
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
          { code: 'CA', label: 'Campaigns', to: '/lead/campaigns' },
          { code: 'P', label: 'Projects', to: '/lead/projects' },
          { code: 'D', label: 'Deliverables', to: '/lead/deliverables' },
          { code: 'T', label: 'Tasks', to: '/lead/tasks' },
          {
            code: 'N',
            label: 'Notifications',
            to: '/lead/notifications',
            highlight: unreadCount > 0,
          },
          { code: 'C', label: 'Calendar', to: '/lead/calendar' },
          { code: 'E', label: 'Employees / Team', to: '/lead/team' },
        ]}
      />
    </AdminLayout>
  );
}