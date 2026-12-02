import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import AdminLayout from '../../components/AdminLayout';
import {
  KpiCarousel,
  PinnedItemsWidget,
  QuickAccessDock,
  SvgDonutChart,
  TodoWidget,
  WorkspaceModularGrid,
  WorkspaceTopBar,
  useWorkspaceLayout,
} from '../../components/workspace/WorkspaceWidgets';
import { useAuth } from '../../context/AuthContext';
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
  { id: 'kpi-carousel', title: 'Workspace Metrics', defaultSpan: 1 },
  { id: 'pinned-items', title: 'Pinned Items', defaultSpan: 1 },
  { id: 'todo-list', title: 'To-do List', defaultSpan: 1 },
  { id: 'tasks-and-resources', title: 'Tasks with Priority & Resources', defaultSpan: 1 },
  { id: 'task-pie', title: 'Total Task Status', defaultSpan: 2 },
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
  } = useWorkspaceLayout(`taskflow_employee_ws_layout_${uid}`, EMPLOYEE_CARD_CATALOG);

  const [customizeMode, setCustomizeMode] = useState(false);

  const [campaigns, setCampaigns] = useState([]);
  const [projects, setProjects] = useState([]);
  const [deliverables, setDeliverables] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [attachedResources, setAttachedResources] = useState([]);
  const [uploadedResources, setUploadedResources] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [lastSyncedAt, setLastSyncedAt] = useState('');
  const [openedLink, setOpenedLink] = useState(null);

  const loadData = useCallback(async () => {
    try {
      const [ca, pr, de, myTasks, notifCounts] = await Promise.all([
        campaignService.getAll().catch(() => []),
        projectService.getAll().catch(() => []),
        deliverableService.getAll().catch(() => []),
        taskService.getMyTasks().catch(() => []),
        notificationService.getUnreadCount().catch(() => ({ unreadCount: 0 })),
      ]);

      setCampaigns(ca);
      setProjects(pr);
      setDeliverables(de);
      setTasks(myTasks);
      setUnreadCount(notifCounts?.unreadCount ?? 0);

      // Load accessible resources attached to unlocked tasks & visible projects,
      // plus resources uploaded by the employee via submissions.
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

  const prioritizedTasks = useMemo(() => {
    return [...tasks]
      .filter((t) => t.status !== 'CANCELLED')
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
  }, [tasks]);

  const taskStatusPieSegments = useMemo(() => {
    let completed = 0;
    let overdue = 0;
    let urgent = 0;
    let reviewOrRevision = 0;
    let activePending = 0;

    for (const t of tasks) {
      if (t.status === 'COMPLETED') {
        completed++;
      } else if (t.status === 'CANCELLED') {
        // Excluded from active SLA counts
      } else if (t.overdue || t.status === 'OVERDUE') {
        overdue++;
      } else if (t.priority === 'URGENT') {
        urgent++;
      } else if (t.status === 'IN_REVIEW' || t.status === 'REVISION_REQUIRED') {
        reviewOrRevision++;
      } else {
        activePending++;
      }
    }

    return [
      { label: 'Completed', value: completed, color: '#22c55e' },
      { label: 'Urgent', value: urgent, color: '#f59e0b' },
      { label: 'Overdue', value: overdue, color: '#ef4444' },
      { label: 'In Review / Revision', value: reviewOrRevision, color: '#a855f7' },
      { label: 'Active / Pending', value: activePending, color: '#3b82f6' },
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

  const renderCardBody = (cardId) => {
    switch (cardId) {
      case 'kpi-carousel':
        return <KpiCarousel items={kpiItems} loading={loading} windowSize={3} />;

      case 'pinned-items':
        return (
          <PinnedItemsWidget
            storageKey={`taskflow_employee_pins_${uid}`}
            coreLinks={[
              {
                title: 'Tasks',
                subtitle: `${tasks.length} assigned tasks`,
                to: '/employee/tasks',
              },
              {
                title: 'Project',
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

      case 'todo-list':
        return (
          <TodoWidget
            storageKey={`taskflow_employee_todos_${uid}`}
            tasksLink="/employee/tasks"
          />
        );

      case 'tasks-and-resources':
        return (
          <div className="ws-dual-split">
            <div className="ws-split-col">
              <div className="ws-split-head">
                <span>Tasks with Priority</span>
                <Link to="/employee/tasks" className="btn-sm" style={{ textDecoration: 'none' }}>
                  All →
                </Link>
              </div>
              {prioritizedTasks.length === 0 ? (
                <div className="empty-state" style={{ padding: '16px 8px' }}>
                  No tasks assigned yet.
                </div>
              ) : (
                <div className="ws-scroll-list">
                  {prioritizedTasks.slice(0, 8).map((t) => (
                    <Link
                      key={t.id}
                      to={`/employee/tasks?taskId=${t.id}`}
                      className="ws-task-row"
                    >
                      <div className="ws-task-row-top">
                        <strong>{t.title}</strong>
                        <span className="parent-chip">{t.priority}</span>
                      </div>
                      <div className="emp-secondary">
                        {(t.status || '').replace(/_/g, ' ')}
                        {t.locked ? ' · Locked' : ''}
                        {t.dueAt ? ` · Due ${t.dueAt.replace('T', ' ').slice(0, 16)}` : ''}
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </div>

            <div className="ws-split-col">
              <div className="ws-split-head">
                <span>Resources & Uploads</span>
                <Link
                  to="/employee/resources"
                  className="btn-sm"
                  style={{ textDecoration: 'none' }}
                >
                  Open Hub →
                </Link>
              </div>

              {openedLink && (
                <div
                  className={`alert ${openedLink.error ? 'error' : 'success'}`}
                  style={{ padding: '8px 10px', fontSize: 12 }}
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
                        style={{ color: '#ffffff' }}
                      >
                        Open Link
                      </a>
                    </span>
                  )}
                </div>
              )}

              {attachedResources.length === 0 && uploadedResources.length === 0 ? (
                <div className="empty-state" style={{ padding: '16px 8px' }}>
                  No unlocked resources or uploaded files yet.
                </div>
              ) : (
                <div className="ws-scroll-list">
                  {attachedResources.slice(0, 5).map((r) => (
                    <div key={`att-${r.id}`} className="ws-task-row">
                      <div className="ws-task-row-top">
                        <strong>{r.resourceName}</strong>
                        <span className="parent-chip">{r.sourceType}</span>
                      </div>
                      <div className="emp-secondary">
                        {r.parentTitle} · {r.resourceType}
                      </div>
                      <div>
                        <button
                          type="button"
                          className="btn-sm"
                          style={{ marginTop: 4 }}
                          onClick={() => handleOpenResource(r)}
                        >
                          {r.accessibleNow ? 'Get Link' : 'Locked'}
                        </button>
                      </div>
                    </div>
                  ))}
                  {uploadedResources.slice(0, 5).map((u) => (
                    <a
                      key={`up-${u.id}`}
                      href={toSafeHref(u.resourceUrl)}
                      target="_blank"
                      rel="noreferrer"
                      className="ws-task-row"
                    >
                      <div className="ws-task-row-top">
                        <strong>{u.resourceName}</strong>
                        <span className="parent-chip">UPLOADED</span>
                      </div>
                      <div className="emp-secondary">
                        Task: {u.taskTitle} · {(u.reviewStatus || '').replace(/_/g, ' ')}
                      </div>
                    </a>
                  ))}
                </div>
              )}
            </div>
          </div>
        );

      case 'task-pie':
      default:
        return (
          <SvgDonutChart
            title="My Task Progress & Escalations"
            segments={taskStatusPieSegments}
            totalLabel="Tasks"
          />
        );
    }
  };

  return (
    <AdminLayout
      portal="employee"
      title="Employee Workspace"
      subtitle="Your prioritized tasks, unlocked & uploaded resources, to-do checklist, and task breakdown"
      actions={
        <Link to="/employee/tasks" className="btn-primary" style={{ textDecoration: 'none' }}>
          Open My Tasks
        </Link>
      }
    >
      <WorkspaceTopBar
        tabs={[
          { label: 'Workspace', active: true },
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