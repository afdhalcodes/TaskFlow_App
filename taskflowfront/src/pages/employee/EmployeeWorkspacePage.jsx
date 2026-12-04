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
import { calendarService } from '../../services/calendarService';
import { campaignService } from '../../services/campaignService';
import { deliverableService } from '../../services/deliverableService';
import {
  notificationService,
  subscribeToNotificationStream,
} from '../../services/notificationService';
import { projectService } from '../../services/projectService';
import { resourceService } from '../../services/resourceService';
import { submissionService } from '../../services/submissionService';
import { taskService } from '../../services/taskService';
import '../admin/AdminWorkspacePage.css';

const EMPLOYEE_CARD_CATALOG = [
  {
    id: 'my-tasks-priority',
    title: 'My Tasks & To-Do List',
    subtitle: 'Prioritized tasks assigned across your deliverables',
    defaultSpan: 1,
    colSpan: 7,
  },
  {
    id: 'pinned-items',
    title: 'Pinned Items',
    subtitle: 'Quick access to projects, tasks, and profile',
    defaultSpan: 1,
    colSpan: 5,
  },
  {
    id: 'upcoming-deadlines',
    title: 'Upcoming Deadlines',
    subtitle: 'Your nearest task due dates',
    defaultSpan: 1,
    colSpan: 6,
  },
  {
    id: 'available-resources',
    title: 'Available Resources',
    subtitle: 'Unlocked task/project resources & uploads',
    defaultSpan: 1,
    colSpan: 6,
  },
  {
    id: 'todo-list',
    title: 'Personal Notes Checklist',
    subtitle: 'Quick personal reminders stored in your browser',
    defaultSpan: 1,
    colSpan: 6,
  },
  {
    id: 'task-pie',
    title: 'Total Task Status',
    subtitle: 'Completion & escalation breakdown',
    defaultSpan: 1,
    colSpan: 6,
  },
  {
    id: 'kpi-carousel',
    title: 'Workspace Counters',
    subtitle: 'Cycle through projects, campaigns, deliverables, and tasks',
    defaultSpan: 2,
    defaultVisible: false,
  },
];

const PRIORITY_RANK = {
  URGENT: 0,
  HIGH: 1,
  MEDIUM: 2,
  LOW: 3,
};

function toSafeHref(url) {
  if (!url) return '#';
  const trimmed = url.trim();
  if (/^(https?:\/\/|\/)/i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export default function EmployeeWorkspacePage() {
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
  } = useWorkspaceLayout(`taskflow_employee_ws_layout_v2_${uid}`, EMPLOYEE_CARD_CATALOG);

  const [customizeMode, setCustomizeMode] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const [campaigns, setCampaigns] = useState([]);
  const [projects, setProjects] = useState([]);
  const [deliverables, setDeliverables] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [deadlines, setDeadlines] = useState([]);
  const [attachedResources, setAttachedResources] = useState([]);
  const [uploadedResources, setUploadedResources] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [lastSyncedAt, setLastSyncedAt] = useState('');
  const [openedLink, setOpenedLink] = useState(null);

  const loadData = useCallback(async () => {
    try {
      const [ca, pr, de, myTasks, dl, notifCounts] = await Promise.all([
        campaignService.getAll().catch(() => []),
        projectService.getAll().catch(() => []),
        deliverableService.getAll().catch(() => []),
        taskService.getMyTasks().catch(() => []),
        calendarService.getDeadlines().catch(() => []),
        notificationService.getUnreadCount().catch(() => ({ unreadCount: 0 })),
      ]);

      setCampaigns(ca);
      setProjects(pr);
      setDeliverables(de);
      setTasks(myTasks);
      setDeadlines(dl);
      setUnreadCount(notifCounts?.unreadCount ?? 0);

      const unlockedTasks = myTasks.filter((t) => !t.locked);
      const [taskResLists, projResLists, subLists] = await Promise.all([
        Promise.all(
          unlockedTasks.slice(0, 12).map((t) =>
            resourceService
              .getForNode(t.id)
              .then((items) =>
                items.map((r) => ({ ...r, parentTitle: t.title, sourceType: 'TASK' }))
              )
              .catch(() => [])
          )
        ),
        Promise.all(
          pr.slice(0, 8).map((p) =>
            resourceService
              .getForNode(p.id)
              .then((items) =>
                items.map((r) => ({ ...r, parentTitle: p.name, sourceType: 'PROJECT' }))
              )
              .catch(() => [])
          )
        ),
        Promise.all(
          unlockedTasks.slice(0, 12).map((t) =>
            submissionService
              .getForTask(t.id)
              .then((subs) =>
                subs.flatMap((sub) =>
                  (sub.resources || []).map((sr) => ({
                    ...sr,
                    taskId: t.id,
                    taskTitle: t.title,
                    reviewStatus: sub.reviewStatus,
                    submittedAt: sub.submittedAt,
                  }))
                )
              )
              .catch(() => [])
          )
        ),
      ]);

      const attachedMap = new Map();
      for (const item of [...taskResLists.flat(), ...projResLists.flat()]) {
        attachedMap.set(item.id, item);
      }
      setAttachedResources(Array.from(attachedMap.values()));
      setUploadedResources(subLists.flat());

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
    const completed = tasks.filter((t) => t.status === 'COMPLETED').length;
    const activeRemaining = tasks.filter(
      (t) => t.status !== 'COMPLETED' && t.status !== 'CANCELLED'
    ).length;
    const urgentOrOverdue = tasks.filter(
      (t) =>
        (t.priority === 'URGENT' || t.overdue || t.status === 'OVERDUE') &&
        t.status !== 'COMPLETED' &&
        t.status !== 'CANCELLED'
    ).length;
    const progressPct = tasks.length ? Math.round((completed / tasks.length) * 100) : 0;

    return [
      {
        label: 'My Projects',
        value: projects.length,
        badge: `${campaigns.length} Campaigns`,
        badgeTone: '',
        subtitle: `${deliverables.length} deliverables visible`,
        icon: 'folder_open',
        iconColor: 'var(--primary)',
        to: '/employee/projects',
      },
      {
        label: 'My Tasks',
        value: tasks.length,
        badge: `${completed} Completed`,
        badgeTone: 'success',
        subtitle: `${activeRemaining} active tasks remaining`,
        icon: 'check_box',
        iconColor: 'var(--secondary)',
        to: '/employee/tasks',
      },
      {
        label: 'Urgent Tasks',
        value: urgentOrOverdue,
        badge: urgentOrOverdue > 0 ? 'Attention' : 'Clear',
        badgeTone: urgentOrOverdue > 0 ? 'danger' : 'success',
        subtitle: `${tasks.filter((t) => t.status === 'REVISION_REQUIRED').length} awaiting revision`,
        icon: 'priority_high',
        iconColor: 'var(--danger)',
        to: '/employee/tasks',
      },
      {
        label: 'Personal Progress',
        value: `${progressPct}%`,
        badge: progressPct >= 50 ? 'On Track' : 'In Progress',
        badgeTone: 'success',
        progress: progressPct,
        icon: 'trending_up',
        iconColor: 'var(--success)',
        to: '/employee/tasks',
      },
    ];
  }, [projects.length, campaigns.length, deliverables.length, tasks]);

  const prioritizedTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...tasks]
      .filter(
        (t) =>
          t.status !== 'CANCELLED' &&
          (!q ||
            t.title.toLowerCase().includes(q) ||
            (t.clientName || '').toLowerCase().includes(q))
      )
      .sort((a, b) => {
        const aDone = a.status === 'COMPLETED' ? 1 : 0;
        const bDone = b.status === 'COMPLETED' ? 1 : 0;
        if (aDone !== bDone) return aDone - bDone;

        const aOver = a.overdue || a.status === 'OVERDUE' ? 0 : 1;
        const bOver = b.overdue || b.status === 'OVERDUE' ? 0 : 1;
        if (aOver !== bOver) return aOver - bOver;

        const pDiff =
          (PRIORITY_RANK[a.priority] ?? 9) - (PRIORITY_RANK[b.priority] ?? 9);
        if (pDiff !== 0) return pDiff;

        return String(a.dueAt || '9999').localeCompare(String(b.dueAt || '9999'));
      });
  }, [tasks, searchQuery]);

  const kpiItems = useMemo(
    () => [
      { label: 'Projects', value: projects.length, to: '/employee/projects' },
      { label: 'Campaigns', value: campaigns.length, to: '/employee/campaigns' },
      { label: 'Deliverables', value: deliverables.length, to: '/employee/deliverables' },
      { label: 'My Tasks', value: tasks.length, to: '/employee/tasks' },
      {
        label: 'Completed',
        value: tasks.filter((t) => t.status === 'COMPLETED').length,
        to: '/employee/tasks',
      },
    ],
    [projects.length, campaigns.length, deliverables.length, tasks]
  );

  const taskStatusPieSegments = useMemo(() => {
    let completed = 0;
    let overdue = 0;
    let urgent = 0;
    let reviewOrRevision = 0;
    let activePending = 0;

    for (const t of tasks) {
      if (t.status === 'COMPLETED') completed++;
      else if (t.status === 'CANCELLED') {
        // Excluded
      } else if (t.overdue || t.status === 'OVERDUE') overdue++;
      else if (t.priority === 'URGENT') urgent++;
      else if (t.status === 'IN_REVIEW' || t.status === 'REVISION_REQUIRED') reviewOrRevision++;
      else activePending++;
    }

    return [
      { label: 'Completed', value: completed, color: '#22C55E' },
      { label: 'Urgent', value: urgent, color: '#F59E0B' },
      { label: 'Overdue', value: overdue, color: '#EF4444' },
      { label: 'In Review / Revision', value: reviewOrRevision, color: '#F0528B' },
      { label: 'Active / Pending', value: activePending, color: '#FF8066' },
    ];
  }, [tasks]);

  const pinOptionGroups = useMemo(
    () => [
      {
        type: 'TASK',
        label: 'Task',
        items: tasks.map((t) => ({
          id: t.id,
          label: `${t.title} (${t.priority})`,
          to: `/employee/tasks?taskId=${t.id}`,
        })),
      },
      {
        type: 'PROJECT',
        label: 'Project',
        items: projects.map((p) => ({
          id: p.id,
          label: `${p.name} — ${p.clientName}`,
          to: '/employee/projects',
        })),
      },
    ],
    [tasks, projects]
  );

  const handleOpenResource = async (res) => {
    try {
      const link = await resourceService.getAccessLink(res.id, 'VIEW');
      setOpenedLink(link);
    } catch {
      setOpenedLink({
        resourceName: res.resourceName,
        error: 'This resource is currently locked or expired.',
      });
    }
  };

  const renderHeaderAction = (cardId) => {
    if (cardId === 'my-tasks-priority') {
      return (
        <Link to="/employee/tasks" className="stitch-inline-link">
          Open board →
        </Link>
      );
    }
    if (cardId === 'available-resources') {
      return (
        <Link to="/employee/resources" className="stitch-inline-link">
          All resources →
        </Link>
      );
    }
    return null;
  };

  const renderCardBody = (cardId) => {
    switch (cardId) {
      case 'my-tasks-priority':
        return prioritizedTasks.length === 0 ? (
          <div className="empty-state">No tasks assigned yet.</div>
        ) : (
          <div className="stitch-divide-list">
            {prioritizedTasks.slice(0, 5).map((t) => {
              const isDone = t.status === 'COMPLETED';
              const isRevision = t.status === 'REVISION_REQUIRED';
              const isReview = t.status === 'IN_REVIEW';
              return (
                <div key={t.id} className="stitch-divide-row">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                    <StitchIcon
                      name={isDone ? 'check_circle' : 'radio_button_unchecked'}
                      size={18}
                      style={{ color: isDone ? 'var(--primary)' : 'var(--text-muted)' }}
                    />
                    <div style={{ minWidth: 0 }}>
                      <div
                        className="stitch-row-title"
                        style={
                          isDone
                            ? { textDecoration: 'line-through', color: 'var(--text-muted)' }
                            : undefined
                        }
                      >
                        {t.title}
                      </div>
                      <div className="stitch-row-sub">
                        {t.clientName} · {(t.status || '').replace(/_/g, ' ')}
                        {t.locked ? ' · Locked' : ''}
                        {t.dueAt ? ` · Due ${t.dueAt.replace('T', ' ').slice(0, 16)}` : ''}
                      </div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                    <span
                      className={`prio-pill prio-${(t.priority || 'MEDIUM').toLowerCase()}`}
                    >
                      {t.priority}
                    </span>
                    <Link
                      to={`/employee/tasks?taskId=${t.id}`}
                      className="btn-sm"
                      style={{ textDecoration: 'none' }}
                    >
                      {isDone
                        ? 'View'
                        : isReview
                          ? 'In Review'
                          : isRevision
                            ? 'Resubmit'
                            : t.locked
                              ? 'Status'
                              : 'Submit'}
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        );

      case 'pinned-items':
        return (
          <PinnedItemsWidget
            storageKey={`taskflow_employee_pins_${uid}`}
            coreLinks={[
              {
                title: 'My Tasks',
                subtitle: `${tasks.length} assigned tasks`,
                to: '/employee/tasks',
              },
              {
                title: 'Projects',
                subtitle: `${projects.length} projects you are in`,
                to: '/employee/projects',
              },
              {
                title: 'Employee Profile',
                subtitle: 'View or request profile updates',
                to: '/employee/profile',
              },
            ]}
            optionGroups={pinOptionGroups}
          />
        );

      case 'upcoming-deadlines':
        return deadlines.length === 0 ? (
          <div className="empty-state">No upcoming task deadlines.</div>
        ) : (
          <div className="stitch-divide-list">
            {deadlines.slice(0, 4).map((dl) => (
              <Link
                key={dl.key}
                to={`/employee/tasks?taskId=${dl.id}`}
                className="stitch-divide-row"
              >
                <div style={{ minWidth: 0 }}>
                  <div className="stitch-row-title">{dl.title}</div>
                  <div className="stitch-row-sub">{dl.clientName}</div>
                </div>
                <span
                  className={`font-mono ${dl.overdue ? 'overdue-pill' : 'kpi-badge'}`}
                >
                  {dl.deadlineAt ? dl.deadlineAt.replace('T', ' ').slice(0, 16) : dl.deadlineDate}
                </span>
              </Link>
            ))}
          </div>
        );

      case 'available-resources':
        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {openedLink && (
              <div
                className={`alert ${openedLink.error ? 'error' : 'success'}`}
                style={{ marginBottom: 0, padding: '8px 12px' }}
              >
                {openedLink.error ? (
                  <span>{openedLink.error}</span>
                ) : (
                  <span>
                    <strong>{openedLink.resourceName}:</strong>{' '}
                    <a
                      href={toSafeHref(openedLink.resourceUrl)}
                      target="_blank"
                      rel="noreferrer"
                      style={{ color: 'inherit', fontWeight: 600 }}
                    >
                      Open Resource Link →
                    </a>
                  </span>
                )}
              </div>
            )}

            {attachedResources.length === 0 && uploadedResources.length === 0 ? (
              <div className="empty-state">
                No unlocked resources or uploaded files yet.
              </div>
            ) : (
              <div className="stitch-divide-list">
                {attachedResources.slice(0, 4).map((r) => (
                  <div key={`att-${r.id}`} className="stitch-divide-row">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                      <StitchIcon
                        name={r.resourceType === 'LINK' ? 'link' : 'description'}
                        size={18}
                        style={{ color: 'var(--primary)' }}
                      />
                      <div style={{ minWidth: 0 }}>
                        <div className="stitch-row-title">{r.resourceName}</div>
                        <div className="stitch-row-sub">
                          {r.parentTitle} · {r.resourceType}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn-sm"
                      onClick={() => handleOpenResource(r)}
                    >
                      {r.accessibleNow ? 'Get Link' : 'Locked'}
                    </button>
                  </div>
                ))}
                {uploadedResources.slice(0, 3).map((u) => (
                  <a
                    key={`up-${u.id}`}
                    href={toSafeHref(u.resourceUrl)}
                    target="_blank"
                    rel="noreferrer"
                    className="stitch-divide-row"
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                      <StitchIcon
                        name="upload_file"
                        size={18}
                        style={{ color: 'var(--on-success-container)' }}
                      />
                      <div style={{ minWidth: 0 }}>
                        <div className="stitch-row-title">{u.resourceName}</div>
                        <div className="stitch-row-sub">
                          {u.taskTitle} · {(u.reviewStatus || '').replace(/_/g, ' ')}
                        </div>
                      </div>
                    </div>
                    <span className="kpi-badge success">Uploaded</span>
                  </a>
                ))}
              </div>
            )}
          </div>
        );

      case 'todo-list':
        return (
          <TodoWidget
            storageKey={`taskflow_employee_todos_${uid}`}
            tasksLink="/employee/tasks"
          />
        );

      case 'task-pie':
        return (
          <SvgDonutChart
            title="My Task Progress & Escalations"
            segments={taskStatusPieSegments}
            totalLabel="Tasks"
          />
        );

      case 'kpi-carousel':
      default:
        return <KpiCarousel items={kpiItems} loading={loading} windowSize={3} />;
    }
  };

  return (
    <AdminLayout
      portal="employee"
      title="Focus & Assigned Work"
      breadcrumb="My Workspace"
      searchValue={searchQuery}
      onSearchChange={setSearchQuery}
      searchPlaceholder="Search my tasks & resources..."
      actions={
        <Link
          to="/employee/tasks"
          className="btn-primary"
          style={{ textDecoration: 'none' }}
        >
          <StitchIcon name="upload_file" size={18} />
          <span>Submit Work</span>
        </Link>
      }
    >
      <StitchKpiStrip items={topKpiItems} loading={loading} />

      <WorkspaceTopBar
        tabs={[
          { label: 'Focus', active: true },
          { label: 'My Tasks', to: '/employee/tasks' },
          { label: 'Resources', to: '/employee/resources' },
          { label: 'Calendar', to: '/employee/calendar' },
          { label: `Notifications (${unreadCount})`, to: '/employee/notifications' },
        ]}
        lastSyncedAt={lastSyncedAt}
        loading={loading}
        onRefresh={loadData}
        customizeMode={customizeMode}
        onToggleCustomize={() => setCustomizeMode((prev) => !prev)}
        layout={layout}
        catalog={EMPLOYEE_CARD_CATALOG}
        onSetCardVisible={setCardVisible}
        onResetLayout={() => {
          resetLayout();
          setCustomizeMode(false);
        }}
      />

      <WorkspaceModularGrid
        layout={layout}
        catalog={EMPLOYEE_CARD_CATALOG}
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
          { code: 'T', label: 'My Tasks', to: '/employee/tasks' },
          { code: 'R', label: 'Resources', to: '/employee/resources' },
          {
            code: 'N',
            label: 'Notifications',
            to: '/employee/notifications',
            highlight: unreadCount > 0,
          },
          { code: 'C', label: 'Calendar', to: '/employee/calendar' },
        ]}
      />
    </AdminLayout>
  );
}
