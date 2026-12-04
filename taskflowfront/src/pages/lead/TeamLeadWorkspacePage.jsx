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
  {
    id: 'employee-workload',
    title: 'Employee Workload',
    subtitle: 'Active task load and completion progress by team member',
    defaultSpan: 1,
    colSpan: 7,
  },
  {
    id: 'awaiting-review',
    title: 'Submissions Awaiting Review',
    subtitle: 'Tasks queued for lead review & approval',
    defaultSpan: 1,
    colSpan: 5,
  },
  {
    id: 'upcoming-deadlines',
    title: 'Upcoming Deadlines',
    subtitle: 'Key sprint and deliverable dates',
    defaultSpan: 1,
    colSpan: 6,
  },
  {
    id: 'recent-activities',
    title: 'Recent Team Activities',
    subtitle: 'Latest updates from your reporting team',
    defaultSpan: 1,
    colSpan: 6,
  },
  {
    id: 'tasks-employees',
    title: 'Tasks Filter Feed',
    subtitle: 'Filter team tasks by workflow status',
    defaultSpan: 1,
    colSpan: 6,
  },
  {
    id: 'pinned-items',
    title: 'Pinned Items',
    subtitle: 'Quick navigation & bookmarked items',
    defaultSpan: 1,
    colSpan: 6,
  },
  {
    id: 'todo-list',
    title: 'To-do List',
    subtitle: 'Personal sprint notes & reminders',
    defaultSpan: 2,
  },
  {
    id: 'kpi-carousel',
    title: 'Entity Counters Carousel',
    subtitle: 'Projects, campaigns, deliverables, tasks, and staff',
    defaultSpan: 2,
    defaultVisible: false,
  },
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
  } = useWorkspaceLayout(`taskflow_lead_ws_layout_v2_${uid}`, LEAD_CARD_CATALOG);

  const [customizeMode, setCustomizeMode] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [taskStatusFilter, setTaskStatusFilter] = useState('ALL');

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
      const [ca, pr, de, ta, emp, dl, notifList, notifCounts] = await Promise.all([
        campaignService.getAll().catch(() => []),
        projectService.getAll().catch(() => []),
        deliverableService.getAll().catch(() => []),
        taskService.getAll().catch(() => []),
        employeeService.getAll().catch(() => []),
        calendarService.getDeadlines().catch(() => []),
        notificationService.getAll(false).catch(() => []),
        notificationService.getUnreadCount().catch(() => ({ unreadCount: 0 })),
      ]);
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

  const topKpiItems = useMemo(() => {
    const done = tasks.filter((t) => t.status === 'COMPLETED').length;
    const inProgress = tasks.filter((t) => t.status === 'IN_PROGRESS').length;
    const awaitingReview = tasks.filter((t) => t.status === 'IN_REVIEW').length;
    const overdue = tasks.filter((t) => t.overdue || t.status === 'OVERDUE').length;
    const revision = tasks.filter((t) => t.status === 'REVISION_REQUIRED').length;

    return [
      {
        label: 'Assigned Projects',
        value: projects.length,
        badge: `${campaigns.length} Campaigns`,
        badgeTone: '',
        subtitle: `${team.length} active team members`,
        icon: 'folder_open',
        iconColor: 'var(--primary)',
        to: '/lead/projects',
      },
      {
        label: 'Total Team Tasks',
        value: tasks.length,
        badge: `${done} Done`,
        badgeTone: 'success',
        subtitle: `${inProgress} currently in progress`,
        icon: 'checklist',
        iconColor: 'var(--success)',
        to: '/lead/tasks',
      },
      {
        label: 'Awaiting Review',
        value: awaitingReview,
        badge: awaitingReview > 0 ? 'Action Ready' : 'Clear',
        badgeTone: awaitingReview > 0 ? 'warning' : 'success',
        subtitle: 'Submissions queued for feedback',
        icon: 'rate_review',
        iconColor: 'var(--warning)',
        to: '/lead/tasks',
      },
      {
        label: 'Overdue Tasks',
        value: overdue,
        badge: overdue > 0 ? 'Escalated' : 'On Time',
        badgeTone: overdue > 0 ? 'danger' : 'success',
        subtitle: `${revision} require revision follow-up`,
        icon: 'schedule',
        iconColor: 'var(--danger)',
        to: '/lead/tasks',
      },
    ];
  }, [projects.length, campaigns.length, team.length, tasks]);

  const workloadRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return team
      .filter((e) => !q || e.fullName.toLowerCase().includes(q))
      .map((emp) => {
        const empTasks = tasks.filter((t) => t.assignedToProfileId === emp.employeeId);
        const done = empTasks.filter((t) => t.status === 'COMPLETED').length;
        const pct = empTasks.length ? Math.round((done / empTasks.length) * 100) : 0;
        return {
          ...emp,
          totalTasks: empTasks.length,
          doneTasks: done,
          pct,
        };
      })
      .sort((a, b) => b.totalTasks - a.totalTasks)
      .slice(0, 4);
  }, [team, tasks, searchQuery]);

  const reviewQueue = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tasks
      .filter(
        (t) =>
          t.status === 'IN_REVIEW' &&
          (!q ||
            t.title.toLowerCase().includes(q) ||
            (t.assignedToName || '').toLowerCase().includes(q))
      )
      .slice(0, 4);
  }, [tasks, searchQuery]);

  const filteredTasksList = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tasks.filter((t) => {
      if (taskStatusFilter === 'OVERDUE' && !(t.overdue || t.status === 'OVERDUE')) {
        return false;
      } else if (
        taskStatusFilter !== 'ALL' &&
        taskStatusFilter !== 'OVERDUE' &&
        t.status !== taskStatusFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        (t.assignedToName || '').toLowerCase().includes(q)
      );
    });
  }, [tasks, taskStatusFilter, searchQuery]);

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

  const renderHeaderAction = (cardId) => {
    if (cardId === 'employee-workload') {
      return (
        <Link to="/lead/tasks" className="stitch-inline-link">
          Manage load →
        </Link>
      );
    }
    if (cardId === 'awaiting-review') {
      return (
        <span className="kpi-badge warning">{reviewQueue.length} pending</span>
      );
    }
    return null;
  };

  const renderCardBody = (cardId) => {
    switch (cardId) {
      case 'employee-workload':
        return workloadRows.length === 0 ? (
          <div className="empty-state">No reporting team members yet.</div>
        ) : (
          <div className="stitch-progress-list">
            {workloadRows.map((emp) => (
              <div key={emp.employeeId} className="stitch-progress-row">
                <div className="stitch-progress-head">
                  <span style={{ fontSize: 14, color: 'var(--text-primary)' }}>
                    <strong>{emp.fullName}</strong>{' '}
                    <span className="text-muted">· {emp.designation}</span>
                  </span>
                  <span
                    className={`font-mono tabular-nums ${
                      emp.pct >= 80 ? 'text-green' : ''
                    }`}
                    style={{ fontSize: 12.5 }}
                  >
                    {emp.doneTasks} / {emp.totalTasks} tasks
                  </span>
                </div>
                <div className="stitch-progress-track">
                  <div
                    className={`stitch-progress-fill ${emp.pct >= 80 ? 'is-success' : ''}`}
                    style={{ width: `${Math.max(4, emp.pct)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        );

      case 'awaiting-review':
        return reviewQueue.length === 0 ? (
          <div className="empty-state" style={{ padding: '24px 12px' }}>
            No submissions waiting for review.
          </div>
        ) : (
          <div className="stitch-divide-list">
            {reviewQueue.map((t, idx) => (
              <div key={t.id} className="stitch-divide-row">
                <div style={{ minWidth: 0 }}>
                  <div className="stitch-row-title">{t.title}</div>
                  <div className="stitch-row-sub">
                    {t.assignedToName} · {t.clientName}
                  </div>
                </div>
                <Link
                  to={`/lead/tasks?taskId=${t.id}`}
                  className={idx === 0 ? 'btn-primary' : 'btn-sm'}
                  style={{ textDecoration: 'none' }}
                >
                  Review
                </Link>
              </div>
            ))}
          </div>
        );

      case 'upcoming-deadlines':
        return deadlines.length === 0 ? (
          <div className="empty-state">No upcoming deadlines.</div>
        ) : (
          <div className="stitch-divide-list">
            {deadlines.slice(0, 4).map((dl) => (
              <Link key={dl.key} to="/lead/calendar" className="stitch-divide-row">
                <div style={{ minWidth: 0 }}>
                  <div className="stitch-row-title">{dl.title}</div>
                  <div className="stitch-row-sub">{dl.clientName}</div>
                </div>
                <span className={`font-mono ${dl.overdue ? 'overdue-pill' : 'text-primary-accent'}`} style={{ fontSize: 12 }}>
                  {dl.deadlineDate}
                </span>
              </Link>
            ))}
          </div>
        );

      case 'recent-activities':
        return notifications.length === 0 ? (
          <div className="empty-state">No recent team activity.</div>
        ) : (
          <div className="stitch-activity-list">
            {notifications.slice(0, 4).map((n) => (
              <Link
                key={n.id}
                to="/lead/notifications"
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
              <Link to="/lead/tasks" className="stitch-inline-link">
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
                title: 'Projects',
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

      case 'kpi-carousel':
      default:
        return <KpiCarousel items={kpiItems} loading={loading} windowSize={3} />;
    }
  };

  return (
    <AdminLayout
      portal="lead"
      title="Sprint & Review Execution"
      breadcrumb="Team Lead Workspace"
      searchValue={searchQuery}
      onSearchChange={setSearchQuery}
      searchPlaceholder="Search team tasks, deliverables..."
      actions={
        <Link to="/lead/tasks" className="btn-primary" style={{ textDecoration: 'none' }}>
          <StitchIcon name="add" size={18} />
          <span>Assign Task</span>
        </Link>
      }
    >
      <StitchKpiStrip items={topKpiItems} loading={loading} />

      <WorkspaceTopBar
        tabs={[
          { label: 'Execution', active: true },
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
        renderHeaderAction={renderHeaderAction}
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
