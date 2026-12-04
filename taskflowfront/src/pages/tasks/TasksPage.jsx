import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import AdminLayout from '../../components/AdminLayout';
import StitchIcon from '../../components/StitchIcon';
import { useAuth } from '../../context/AuthContext';
import { campaignService } from '../../services/campaignService';
import { clientService } from '../../services/clientService';
import { deliverableService } from '../../services/deliverableService';
import { employeeService } from '../../services/employeeService';
import { projectService } from '../../services/projectService';
import { resourceService } from '../../services/resourceService';
import { submissionService } from '../../services/submissionService';
import { taskService } from '../../services/taskService';
import { formatOptionWithRole } from '../../utils/hierarchyHelpers';
import '../clients/ClientsPage.css';
import './TasksPage.css';

const TASK_STATUSES = [
  'NOT_STARTED',
  'IN_PROGRESS',
  'IN_REVIEW',
  'REVISION_REQUIRED',
  'OVERDUE',
  'COMPLETED',
  'CANCELLED',
];

const TASK_PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'];
const RESOURCE_TYPES = ['PDF', 'IMAGE', 'DOCUMENT', 'VIDEO', 'LINK', 'OTHER'];
const RESOURCE_CATEGORIES = ['INSTRUCTION', 'REFERENCE', 'ATTACHMENT'];
const SUBMISSION_TYPES = ['PDF', 'IMAGE', 'DOCUMENT', 'OTHER'];

function formatEnum(val) {
  return (val || '').replace(/_/g, ' ');
}

function formatPriorityLabel(val) {
  if (val === 'MEDIUM') return 'MEDIUM (Normal)';
  return val;
}

function formatDateTime(iso) {
  if (!iso) return '—';
  return iso.replace('T', ' ').slice(0, 16);
}

function toDatetimeInput(iso) {
  return iso ? iso.slice(0, 16) : '';
}

function toLocalDateTimePayload(val) {
  if (!val) return null;
  return val.length === 16 ? `${val}:00` : val;
}

function toSafeHref(url) {
  if (!url) return '#';
  const trimmed = url.trim();
  if (/^(https?:\/\/|\/)/i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

function isAssignableAssignee(emp) {
  const roles = emp?.roles || [];
  return (
    !roles.includes('ROLE_ADMIN') &&
    !roles.includes('ROLE_MANAGER') &&
    (roles.includes('ROLE_TEAM_LEAD') || roles.includes('ROLE_EMPLOYEE'))
  );
}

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

export default function TasksPage({ portal = 'admin' }) {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const handledTaskParamRef = useRef(null);

  const isAdmin = portal === 'admin' || user?.roles?.includes('ROLE_ADMIN');
  const isEmployeePortal = portal === 'employee';
  const canCreateTasks =
    !isEmployeePortal &&
    (isAdmin ||
      user?.roles?.includes('ROLE_MANAGER') ||
      user?.roles?.includes('ROLE_TEAM_LEAD'));

  // View mode: board | list
  const [viewMode, setViewMode] = useState('board');
  const [inspectorTaskId, setInspectorTaskId] = useState(null);

  // Data
  const [tasks, setTasks] = useState([]);
  const [myProfile, setMyProfile] = useState(null);
  const [assignableEmployees, setAssignableEmployees] = useState([]);
  const [parentOptions, setParentOptions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState('');
  const [banner, setBanner] = useState('');

  // Filters
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [priorityFilter, setPriorityFilter] = useState('ALL');
  const [assigneeFilter, setAssigneeFilter] = useState('ALL');
  const [overdueOnly, setOverdueOnly] = useState(false);

  // Create Task Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState({
    parentNodeId: '',
    title: '',
    description: '',
    assignedToId: '',
    startAt: '',
    dueAt: '',
    priority: 'MEDIUM',
  });
  const [createError, setCreateError] = useState('');
  const [creating, setCreating] = useState(false);

  // Task Detail Slide-Over Drawer
  const [drawer, setDrawer] = useState({ open: false, task: null, tab: 'overview' });
  const [drawerForm, setDrawerForm] = useState({
    title: '',
    description: '',
    startAt: '',
    dueAt: '',
    status: '',
    priority: '',
    assignedToId: '',
  });
  const [reassignForm, setReassignForm] = useState({
    assignedToId: '',
    comment: '',
    newDueAt: '',
  });
  const [drawerError, setDrawerError] = useState('');
  const [drawerSaving, setDrawerSaving] = useState(false);

  // Resources inside Drawer
  const [resources, setResources] = useState([]);
  const [resLoading, setResLoading] = useState(false);
  const [resForm, setResForm] = useState({
    resourceName: '',
    resourceUrl: '',
    resourceType: 'PDF',
    resourceCategory: 'INSTRUCTION',
    description: '',
  });
  const [resAdding, setResAdding] = useState(false);
  const [accessedLink, setAccessedLink] = useState(null);

  // Submissions inside Drawer
  const [submissions, setSubmissions] = useState([]);
  const [subLoading, setSubLoading] = useState(false);
  const [subForm, setSubForm] = useState({
    submissionNote: '',
    resourceName: '',
    resourceUrl: '',
    resourceType: 'PDF',
  });
  const [submittingWork, setSubmittingWork] = useState(false);
  const [reviewComments, setReviewComments] = useState({});
  const [reviewingId, setReviewingId] = useState(null);

  const loadTasksAndRefs = useCallback(async () => {
    setPageError('');
    try {
      const canFetchClients =
        isAdmin || user?.roles?.includes('ROLE_MANAGER');

      const [taskList, profile] = await Promise.all([
        isEmployeePortal
          ? taskService.getMyTasks({
              status: statusFilter,
              priority: priorityFilter,
              overdueOnly,
            })
          : taskService.getAll({
              status: statusFilter,
              priority: priorityFilter,
              overdueOnly,
            }),
        employeeService.getMyProfile().catch(() => null),
      ]);

      setTasks(taskList);
      setMyProfile(profile);

      if (canCreateTasks) {
        const [empList, clList, campList, projList, delivList] =
          await Promise.all([
            employeeService.getAll({ enabled: true }).catch(() => []),
            canFetchClients ? clientService.getAll().catch(() => []) : Promise.resolve([]),
            campaignService.getAll().catch(() => []),
            projectService.getAll().catch(() => []),
            deliverableService.getAll().catch(() => []),
          ]);

        const empMap = new Map();
        for (const e of empList) {
          if (isAssignableAssignee(e)) {
            empMap.set(e.employeeId, e);
          }
        }
        if (profile && profile.enabled && isAssignableAssignee(profile)) {
          empMap.set(profile.employeeId, profile);
        }
        setAssignableEmployees(
          Array.from(empMap.values()).sort((a, b) => a.fullName.localeCompare(b.fullName))
        );

        const pid = profile?.employeeId;
        const activeClientIds = new Set(clList.filter((c) => c.active).map((c) => c.id));
        const managedClientIds = new Set(
          clList
            .filter((c) => c.active && (isAdmin || c.managerProfileId === pid))
            .map((c) => c.id)
        );
        const managedCampaignIds = new Set(
          campList
            .filter((c) => isAdmin || c.managerProfileId === pid || managedClientIds.has(c.clientId))
            .map((c) => c.id)
        );
        const managedProjectIds = new Set(
          projList
            .filter(
              (p) =>
                isAdmin ||
                p.managerProfileId === pid ||
                managedClientIds.has(p.clientId) ||
                managedCampaignIds.has(p.parentNodeId)
            )
            .map((p) => p.id)
        );

        const isClientActive = (clientId) =>
          activeClientIds.size === 0 || activeClientIds.has(clientId);

        const parents = [
          ...clList
            .filter((c) => c.active && (isAdmin || c.managerProfileId === pid))
            .map((c) => ({ id: c.id, label: `[Client] ${c.clientName}` })),
          ...campList
            .filter(
              (c) =>
                isClientActive(c.clientId) &&
                (isAdmin || managedCampaignIds.has(c.id))
            )
            .map((c) => ({
              id: c.id,
              label: `[Campaign] ${c.clientName} → ${c.name}`,
            })),
          ...projList
            .filter(
              (p) =>
                isClientActive(p.clientId) &&
                (isAdmin || managedProjectIds.has(p.id))
            )
            .map((p) => ({
              id: p.id,
              label: `[Project] ${p.clientName} → ${p.name}`,
            })),
          ...delivList
            .filter(
              (d) =>
                isClientActive(d.clientId) &&
                (isAdmin ||
                  d.managerProfileId === pid ||
                  managedClientIds.has(d.clientId) ||
                  managedCampaignIds.has(d.parentNodeId) ||
                  managedProjectIds.has(d.parentNodeId))
            )
            .map((d) => ({
              id: d.id,
              label: `[Deliverable] ${d.clientName} → ${d.name}`,
            })),
        ];
        setParentOptions(parents);
      }
    } catch (err) {
      setPageError(err.message || 'Failed to load tasks');
    } finally {
      setLoading(false);
    }
  }, [isEmployeePortal, isAdmin, user, canCreateTasks, statusFilter, priorityFilter, overdueOnly]);

  useEffect(() => {
    loadTasksAndRefs();
  }, [loadTasksAndRefs]);

  const loadDrawerExtras = useCallback(async (task) => {
    setAccessedLink(null);
    setResLoading(true);
    setSubLoading(true);
    try {
      const [resList, subList] = await Promise.all([
        resourceService.getForNode(task.id).catch(() => []),
        submissionService.getForTask(task.id).catch(() => []),
      ]);
      setResources(resList);
      setSubmissions(subList);
    } finally {
      setResLoading(false);
      setSubLoading(false);
    }
  }, []);

  const syncDrawerState = useCallback((task) => {
    setDrawer((prev) => ({
      open: true,
      task,
      tab: prev.task?.id === task.id ? prev.tab : 'overview',
    }));
    setDrawerForm({
      title: task.title,
      description: task.description || '',
      startAt: toDatetimeInput(task.startAt),
      dueAt: toDatetimeInput(task.dueAt),
      status: task.status,
      priority: task.priority,
      assignedToId: String(task.assignedToProfileId),
    });
    setReassignForm({
      assignedToId: String(task.assignedToProfileId),
      comment: '',
      newDueAt: toDatetimeInput(task.dueAt),
    });
  }, []);

  const openTaskDrawer = useCallback(
    async (task, initialTab = 'overview') => {
      setDrawerError('');
      let activeTask = task;
      try {
        const fresh = await taskService.getById(task.id);
        if (fresh) {
          activeTask = fresh;
          setTasks((prev) => prev.map((t) => (t.id === fresh.id ? fresh : t)));
        }
      } catch {
        // Keep masked task summary when still locked for assignee
      }
      setInspectorTaskId(activeTask.id);
      setDrawer({ open: true, task: activeTask, tab: initialTab });
      setDrawerForm({
        title: activeTask.title,
        description: activeTask.description || '',
        startAt: toDatetimeInput(activeTask.startAt),
        dueAt: toDatetimeInput(activeTask.dueAt),
        status: activeTask.status,
        priority: activeTask.priority,
        assignedToId: String(activeTask.assignedToProfileId),
      });
      setReassignForm({
        assignedToId: String(activeTask.assignedToProfileId),
        comment: '',
        newDueAt: toDatetimeInput(activeTask.dueAt),
      });
      await loadDrawerExtras(activeTask);
    },
    [loadDrawerExtras]
  );

  // Open task drawer automatically when navigated with ?taskId=<id>
  useEffect(() => {
    const paramId = searchParams.get('taskId');
    if (!paramId || loading || handledTaskParamRef.current === paramId) return;
    handledTaskParamRef.current = paramId;

    const match = tasks.find((t) => String(t.id) === String(paramId));
    if (match) {
      openTaskDrawer(match);
      setSearchParams({}, { replace: true });
    } else {
      taskService
        .getById(paramId)
        .then((fresh) => {
          if (fresh) openTaskDrawer(fresh);
        })
        .catch(() => {})
        .finally(() => setSearchParams({}, { replace: true }));
    }
  }, [searchParams, setSearchParams, loading, tasks, openTaskDrawer]);

  // Automatically refresh locked tasks and resources right when their unlock time arrives
  useEffect(() => {
    const nowMs = Date.now();
    const candidates = [];

    for (const t of tasks) {
      if (t.locked && t.startAt) {
        const ms = new Date(t.startAt).getTime();
        if (!Number.isNaN(ms) && ms > nowMs - 2000) {
          candidates.push(ms);
        }
      }
    }

    if (drawer.open && drawer.task) {
      if (drawer.task.locked && drawer.task.startAt) {
        const ms = new Date(drawer.task.startAt).getTime();
        if (!Number.isNaN(ms) && ms > nowMs - 2000) {
          candidates.push(ms);
        }
      }
      for (const r of resources) {
        if (!r.accessibleNow && r.releaseAt) {
          const ms = new Date(r.releaseAt).getTime();
          if (!Number.isNaN(ms) && ms > nowMs - 2000) {
            candidates.push(ms);
          }
        }
      }
    }

    if (candidates.length === 0) return undefined;
    const nextTriggerMs = Math.min(...candidates);
    const delayMs = Math.max(1000, nextTriggerMs - nowMs + 600);
    if (delayMs > 2147483647) return undefined;

    const timer = setTimeout(async () => {
      await loadTasksAndRefs();
      if (drawer.open && drawer.task) {
        try {
          const fresh = await taskService.getById(drawer.task.id);
          setDrawer((prev) => ({ ...prev, task: fresh }));
          await loadDrawerExtras(fresh);
        } catch {
          // Still locked
        }
      }
    }, delayMs);

    return () => clearTimeout(timer);
  }, [tasks, drawer.open, drawer.task, resources, loadTasksAndRefs, loadDrawerExtras]);

  const filteredTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tasks.filter((t) => {
      if (assigneeFilter !== 'ALL' && t.assignedToProfileId !== Number(assigneeFilter)) {
        return false;
      }
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        (t.clientName || '').toLowerCase().includes(q) ||
        (t.assignedToName || '').toLowerCase().includes(q) ||
        (t.assignedByName || '').toLowerCase().includes(q) ||
        (t.createdByUsername || '').toLowerCase().includes(q)
      );
    });
  }, [tasks, search, assigneeFilter]);

  const inspectorTask = useMemo(() => {
    if (filteredTasks.length === 0) return null;
    return (
      filteredTasks.find((t) => t.id === inspectorTaskId) || filteredTasks[0]
    );
  }, [filteredTasks, inspectorTaskId]);

  const boardColumns = useMemo(() => {
    return [
      {
        id: 'todo',
        title: 'To Do / Overdue',
        dotClass: 'tone-neutral',
        items: filteredTasks.filter(
          (t) => t.status === 'NOT_STARTED' || t.status === 'OVERDUE'
        ),
      },
      {
        id: 'in-progress',
        title: 'In Progress',
        dotClass: 'tone-blue',
        items: filteredTasks.filter((t) => t.status === 'IN_PROGRESS'),
      },
      {
        id: 'in-review',
        title: 'In Review / Revision',
        dotClass: 'tone-amber',
        items: filteredTasks.filter(
          (t) => t.status === 'IN_REVIEW' || t.status === 'REVISION_REQUIRED'
        ),
      },
      {
        id: 'completed',
        title: 'Completed',
        dotClass: 'tone-green',
        items: filteredTasks.filter((t) => t.status === 'COMPLETED'),
      },
    ];
  }, [filteredTasks]);

  const uniqueAssigneesInList = useMemo(() => {
    const map = new Map();
    for (const t of tasks) {
      map.set(t.assignedToProfileId, t.assignedToName);
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [tasks]);

  const openCreateModal = () => {
    setCreateForm({
      parentNodeId: parentOptions[0]?.id ? String(parentOptions[0].id) : '',
      title: '',
      description: '',
      assignedToId: assignableEmployees[0]?.employeeId
        ? String(assignableEmployees[0].employeeId)
        : '',
      startAt: '',
      dueAt: '',
      priority: 'MEDIUM',
    });
    setCreateError('');
    setCreateOpen(true);
  };

  const handleCreateTask = async (e) => {
    e.preventDefault();
    setCreateError('');

    if (!createForm.parentNodeId) {
      setCreateError('Please select a Client, Campaign, Project, or Deliverable');
      return;
    }
    if (!createForm.title.trim()) {
      setCreateError('Task title is required');
      return;
    }
    if (!createForm.assignedToId) {
      setCreateError('Please select an assignee');
      return;
    }

    setCreating(true);
    try {
      const created = await taskService.create({
        parentNodeId: Number(createForm.parentNodeId),
        title: createForm.title.trim(),
        description: createForm.description.trim() || null,
        assignedToId: Number(createForm.assignedToId),
        startAt: toLocalDateTimePayload(createForm.startAt),
        dueAt: toLocalDateTimePayload(createForm.dueAt),
        priority: createForm.priority,
      });
      setBanner(`Task "${created.title}" assigned to ${created.assignedToName}.`);
      setCreateOpen(false);
      setInspectorTaskId(created.id);
      await loadTasksAndRefs();
    } catch (err) {
      setCreateError(err.message || 'Failed to create task');
    } finally {
      setCreating(false);
    }
  };

  const isAssigneeLockedView = useMemo(() => {
    if (!drawer.task) return false;
    if (isAdmin) return false;
    const isCreator = drawer.task.createdByUserId === user?.id;
    const isSupervisor = portal === 'manager' || portal === 'lead';
    return Boolean(
      drawer.task.locked && (!isSupervisor || (!isCreator && drawer.task.description === null))
    );
  }, [drawer.task, isAdmin, user, portal]);

  const canManageSelectedTask = useMemo(() => {
    if (!drawer.task) return false;
    if (isAdmin) return true;
    if (isEmployeePortal) return false;
    if (drawer.task.createdByUserId === user?.id) return true;
    if (portal === 'manager' || portal === 'lead') {
      return !(
        myProfile &&
        drawer.task.assignedToProfileId === myProfile.employeeId &&
        drawer.task.description === null &&
        drawer.task.locked
      );
    }
    return false;
  }, [drawer.task, isAdmin, isEmployeePortal, portal, myProfile, user]);

  const isMyAssignedTask = Boolean(
    drawer.task && myProfile && drawer.task.assignedToProfileId === myProfile.employeeId
  );

  const latestRevisionFeedback = useMemo(() => {
    if (!submissions.length) return null;
    return submissions.find(
      (s) => s.reviewStatus === 'REVISION_REQUIRED' && s.reviewComment
    );
  }, [submissions]);

  const handleDrawerSave = async (e) => {
    e.preventDefault();
    setDrawerError('');
    if (!drawerForm.title.trim()) {
      setDrawerError('Title is required');
      return;
    }
    setDrawerSaving(true);
    try {
      const updated = await taskService.update(drawer.task.id, {
        title: drawerForm.title.trim(),
        description: drawerForm.description.trim() || null,
        startAt: toLocalDateTimePayload(drawerForm.startAt),
        dueAt: toLocalDateTimePayload(drawerForm.dueAt),
      });
      syncDrawerState(updated);
      setBanner(`Updated "${updated.title}".`);
      await loadTasksAndRefs();
      await loadDrawerExtras(updated);
    } catch (err) {
      setDrawerError(err.message || 'Could not update task');
    } finally {
      setDrawerSaving(false);
    }
  };

  const handleStatusChange = async (nextStatus) => {
    setDrawerError('');
    setDrawerSaving(true);
    try {
      const updated = await taskService.updateStatus(drawer.task.id, nextStatus);
      syncDrawerState(updated);
      await loadTasksAndRefs();
    } catch (err) {
      setDrawerError(err.message || 'Could not update status');
    } finally {
      setDrawerSaving(false);
    }
  };

  const handlePriorityChange = async (nextPriority) => {
    setDrawerError('');
    setDrawerSaving(true);
    try {
      const updated = await taskService.updatePriority(drawer.task.id, nextPriority);
      syncDrawerState(updated);
      await loadTasksAndRefs();
    } catch (err) {
      setDrawerError(err.message || 'Could not update priority');
    } finally {
      setDrawerSaving(false);
    }
  };

  const handleReassignWithComment = async (e) => {
    e.preventDefault();
    setDrawerError('');

    if (!reassignForm.assignedToId) {
      setDrawerError('Please select a Team Lead or Employee.');
      return;
    }
    const isTaskOverdue =
      drawer.task.overdue || drawer.task.status === 'OVERDUE';
    if (isTaskOverdue && !reassignForm.comment.trim()) {
      setDrawerError(
        'Please enter a comment when reassigning or re-issuing an overdue task.'
      );
      return;
    }

    setDrawerSaving(true);
    try {
      const updated = await taskService.reassign(drawer.task.id, {
        assignedToId: Number(reassignForm.assignedToId),
        comment: reassignForm.comment.trim() || null,
        newDueAt: toLocalDateTimePayload(reassignForm.newDueAt),
      });
      syncDrawerState(updated);
      setBanner(`Reassigned "${updated.title}" to ${updated.assignedToName}.`);
      await loadTasksAndRefs();
      await loadDrawerExtras(updated);
    } catch (err) {
      setDrawerError(err.message || 'Could not reassign task');
    } finally {
      setDrawerSaving(false);
    }
  };

  const handleStartTask = async () => {
    setDrawerError('');
    setDrawerSaving(true);
    try {
      const updated = await taskService.start(drawer.task.id);
      syncDrawerState(updated);
      setBanner(`Started "${updated.title}".`);
      await loadTasksAndRefs();
    } catch (err) {
      setDrawerError(err.message || 'Cannot start task');
    } finally {
      setDrawerSaving(false);
    }
  };

  const handleAddResource = async (e) => {
    e.preventDefault();
    setDrawerError('');
    if (!resForm.resourceName.trim() || !resForm.resourceUrl.trim()) {
      setDrawerError('Resource name and URL are required');
      return;
    }
    setResAdding(true);
    try {
      await resourceService.addToNode(drawer.task.id, {
        resourceName: resForm.resourceName.trim(),
        resourceUrl: resForm.resourceUrl.trim(),
        resourceType: resForm.resourceType,
        resourceCategory: resForm.resourceCategory,
        description: resForm.description.trim() || null,
        releaseAt: toLocalDateTimePayload(drawer.task.startAt),
        expiryAt: toLocalDateTimePayload(drawer.task.dueAt),
      });
      setResForm({
        resourceName: '',
        resourceUrl: '',
        resourceType: 'PDF',
        resourceCategory: 'INSTRUCTION',
        description: '',
      });
      await loadDrawerExtras(drawer.task);
    } catch (err) {
      setDrawerError(err.message || 'Failed to add resource');
    } finally {
      setResAdding(false);
    }
  };

  const handleAccessResource = async (res) => {
    setDrawerError('');
    setAccessedLink(null);
    try {
      const linkData = await resourceService.getAccessLink(res.id, 'VIEW');
      setAccessedLink(linkData);
      setResources((prev) =>
        prev.map((item) =>
          item.id === res.id
            ? { ...item, accessibleNow: true, resourceUrl: linkData.resourceUrl }
            : item
        )
      );
    } catch (err) {
      setDrawerError(err.message || 'Resource is currently blocked');
    }
  };

  const handleSubmitWork = async (e) => {
    e.preventDefault();
    setDrawerError('');
    if (!subForm.resourceName.trim() || !subForm.resourceUrl.trim()) {
      setDrawerError('Please attach at least one file/link name and URL');
      return;
    }
    setSubmittingWork(true);
    try {
      await submissionService.submitWork(drawer.task.id, {
        submissionNote: subForm.submissionNote.trim() || null,
        resources: [
          {
            resourceName: subForm.resourceName.trim(),
            resourceUrl: subForm.resourceUrl.trim(),
            resourceType: subForm.resourceType,
          },
        ],
      });
      setSubForm({
        submissionNote: '',
        resourceName: '',
        resourceUrl: '',
        resourceType: 'PDF',
      });
      setBanner('Work submitted for review.');
      await loadTasksAndRefs();
      const freshTask = await taskService.getById(drawer.task.id).catch(() => drawer.task);
      syncDrawerState(freshTask);
      await loadDrawerExtras(freshTask);
    } catch (err) {
      setDrawerError(err.message || 'Submission failed');
    } finally {
      setSubmittingWork(false);
    }
  };

  const handleReviewSubmission = async (submissionId, decision) => {
    setDrawerError('');
    const comment = (reviewComments[submissionId] || '').trim();
    if (decision === 'REVISION_REQUIRED' && !comment) {
      setDrawerError('Please enter a review comment when requesting revisions');
      return;
    }
    setReviewingId(submissionId);
    try {
      await submissionService.review(drawer.task.id, submissionId, {
        reviewStatus: decision,
        reviewComment: comment || null,
      });
      setBanner(
        decision === 'APPROVED' ? 'Submission approved — task completed.' : 'Revision requested.'
      );
      await loadTasksAndRefs();
      const freshTask = await taskService.getById(drawer.task.id).catch(() => drawer.task);
      syncDrawerState(freshTask);
      await loadDrawerExtras(freshTask);
    } catch (err) {
      setDrawerError(err.message || 'Review failed');
    } finally {
      setReviewingId(null);
    }
  };

  return (
    <AdminLayout
      portal={portal}
      title={isEmployeePortal ? 'My Tasks & Execution' : 'Task Board & Execution'}
      breadcrumb={isEmployeePortal ? 'My Tasks' : 'Tasks'}
      searchValue={search}
      onSearchChange={setSearch}
      searchPlaceholder="Search tasks, clients, assignees..."
      actions={
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div className="tasks-view-toggle" role="tablist" aria-label="Task view mode">
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'board'}
              className={`pill-btn ${viewMode === 'board' ? 'active' : ''}`}
              onClick={() => setViewMode('board')}
            >
              Board
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'list'}
              className={`pill-btn ${viewMode === 'list' ? 'active' : ''}`}
              onClick={() => setViewMode('list')}
            >
              List
            </button>
          </div>

          {canCreateTasks && (
            <button
              type="button"
              className="btn-primary"
              disabled={parentOptions.length === 0}
              title={
                parentOptions.length === 0
                  ? 'You must be assigned as manager of at least one Client, Campaign, Project, or Deliverable to create tasks'
                  : ''
              }
              onClick={openCreateModal}
            >
              <StitchIcon name="add" size={18} />
              <span>Create Task</span>
            </button>
          )}
        </div>
      }
    >
      {canCreateTasks && !loading && parentOptions.length === 0 && (
        <div className="alert warning" role="status">
          <span>
            You are not currently assigned as manager of any active Client, Campaign, Project, or
            Deliverable. Ask an Admin or Client Manager to assign you to a Client/Project before
            creating new tasks.
          </span>
        </div>
      )}

      {banner && (
        <div className="alert success" role="status">
          <span>{banner}</span>
          <button type="button" className="alert-close" onClick={() => setBanner('')}>
            ×
          </button>
        </div>
      )}

      {pageError && (
        <div className="alert error" role="alert">
          <span>{pageError}</span>
          <button type="button" className="alert-close" onClick={() => setPageError('')}>
            ×
          </button>
        </div>
      )}

      {/* Filter Bar */}
      <div className="toolbar" style={{ marginBottom: 20 }}>
        <div className="emp-filters">
          {!isEmployeePortal && (
            <select
              aria-label="Filter by assignee"
              className="filter-select"
              value={assigneeFilter}
              onChange={(e) => setAssigneeFilter(e.target.value)}
            >
              <option value="ALL">All Assignees</option>
              {uniqueAssigneesInList.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          )}

          <select
            aria-label="Filter by status"
            className="filter-select"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="ALL">All Statuses</option>
            {TASK_STATUSES.map((s) => (
              <option key={s} value={s}>
                {formatEnum(s)}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by priority"
            className="filter-select"
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
          >
            <option value="ALL">All Priorities</option>
            {TASK_PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {formatPriorityLabel(p)}
              </option>
            ))}
          </select>

          <label className="task-check-pill">
            <input
              type="checkbox"
              checked={overdueOnly}
              onChange={(e) => setOverdueOnly(e.target.checked)}
            />
            <span>Overdue</span>
          </label>
        </div>

        <span className="emp-secondary font-mono tabular-nums">
          {filteredTasks.length} {filteredTasks.length === 1 ? 'task' : 'tasks'}
        </span>
      </div>

      {loading ? (
        <div className="panel-card">
          <div className="empty-state">Loading tasks...</div>
        </div>
      ) : filteredTasks.length === 0 ? (
        <div className="panel-card">
          <div className="empty-state">No tasks match your filters.</div>
        </div>
      ) : viewMode === 'board' ? (
        /* BOARD + INSPECTOR SPLIT (Stitch Screen 10) */
        <div className="tasks-board-layout">
          <div className="ws-board">
            {boardColumns.map((col) => (
              <div key={col.id} className="ws-board-col">
                <div className="ws-board-col-head">
                  <div className="ws-board-col-title">
                    <span className={`dot ${col.dotClass}`} />
                    <span>{col.title}</span>
                  </div>
                  <span className="col-count">{col.items.length}</span>
                </div>

                <div className="ws-board-cards">
                  {col.items.length === 0 ? (
                    <div className="emp-secondary" style={{ padding: '12px 4px', textAlign: 'center' }}>
                      No tasks
                    </div>
                  ) : (
                    col.items.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        className={`ws-kanban-card ${
                          inspectorTask?.id === t.id ? 'selected' : ''
                        }`}
                        onClick={() => {
                          setInspectorTaskId(t.id);
                        }}
                        onDoubleClick={() => openTaskDrawer(t)}
                      >
                        <div className="ws-kanban-top">
                          <span
                            className={`prio-pill prio-${(t.priority || 'MEDIUM').toLowerCase()}`}
                          >
                            {t.priority}
                          </span>
                          <span className="font-mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                            {t.dueAt ? t.dueAt.slice(0, 10) : 'No due'}
                          </span>
                        </div>

                        <div className="ws-kanban-title">
                          {t.title}
                          {t.locked ? ' 🔒' : ''}
                        </div>

                        <div className="ws-kanban-meta">
                          <span>
                            {t.clientName} · {t.assignedToName}
                          </span>
                          {(t.overdue || t.status === 'OVERDUE') && (
                            <span className="overdue-pill">Overdue</span>
                          )}
                        </div>
                      </button>
                    ))
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Right Task Inspector Card (Stitch Screen 10) */}
          <aside className="stitch-side-panel">
            {!inspectorTask ? (
              <div className="empty-state">Select a task card to inspect.</div>
            ) : (
              <>
                <header className="stitch-side-head">
                  <div>
                    <span className="stitch-side-kicker font-mono">
                      TSK-{inspectorTask.id} · {inspectorTask.priority}
                    </span>
                    <h2 className="stitch-side-title">{inspectorTask.title}</h2>
                    <div className="emp-secondary">
                      {inspectorTask.clientName} · {inspectorTask.parentType}
                    </div>
                  </div>
                  <span className={`ws-status ${statusTone(inspectorTask.status)}`}>
                    {formatEnum(inspectorTask.status)}
                  </span>
                </header>

                <p className="stitch-side-desc">
                  {inspectorTask.locked && isEmployeePortal
                    ? `Locked until ${formatDateTime(inspectorTask.startAt)}.`
                    : inspectorTask.description || 'No task instructions provided.'}
                </p>

                <div className="stitch-info-grid">
                  <div className="stitch-info-box">
                    <span>Assignee</span>
                    <strong>{inspectorTask.assignedToName}</strong>
                  </div>
                  <div className="stitch-info-box">
                    <span>Due Date</span>
                    <strong className="font-mono">
                      {formatDateTime(inspectorTask.dueAt)}
                    </strong>
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <button
                    type="button"
                    className="btn-primary"
                    style={{ width: '100%' }}
                    onClick={() =>
                      openTaskDrawer(
                        inspectorTask,
                        isEmployeePortal && !inspectorTask.locked ? 'submissions' : 'overview'
                      )
                    }
                  >
                    {inspectorTask.locked && isEmployeePortal
                      ? 'View Lock Status'
                      : isEmployeePortal
                        ? 'Open & Submit Work'
                        : 'Open Details & Review'}
                  </button>
                  <button
                    type="button"
                    className="btn-secondary"
                    style={{ width: '100%' }}
                    onClick={() => openTaskDrawer(inspectorTask, 'resources')}
                  >
                    View Attached Resources
                  </button>
                </div>
              </>
            )}
          </aside>
        </div>
      ) : (
        /* LIST VIEW */
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Task</th>
                <th>Assigned To</th>
                <th>Assigned By</th>
                <th>Priority</th>
                <th>Status</th>
                <th>Unlock / Due</th>
                <th className="col-actions">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredTasks.map((t) => (
                <tr
                  key={t.id}
                  style={{ cursor: 'pointer' }}
                  onClick={() => openTaskDrawer(t)}
                >
                  <td>
                    <div className="task-title-line">
                      <strong>{t.title}</strong>
                      {t.locked && <span className="lock-pill">Locked</span>}
                      {(t.overdue || t.status === 'OVERDUE') && (
                        <span className="overdue-pill">Overdue</span>
                      )}
                    </div>
                    <div className="emp-secondary">
                      {t.clientName} · {t.parentType}
                    </div>
                  </td>
                  <td>{t.assignedToName}</td>
                  <td>
                    <div>{t.assignedByName || t.createdByUsername}</div>
                    <div className="emp-secondary">@{t.createdByUsername}</div>
                  </td>
                  <td>
                    <span className={`prio-pill prio-${(t.priority || 'MEDIUM').toLowerCase()}`}>
                      {formatPriorityLabel(t.priority)}
                    </span>
                  </td>
                  <td>
                    <span className={`ws-status ${statusTone(t.status)}`}>
                      {formatEnum(t.status)}
                    </span>
                  </td>
                  <td>
                    <div className="emp-secondary font-mono">
                      Unlock: {t.startAt ? formatDateTime(t.startAt) : 'Immediate'}
                    </div>
                    <div className="emp-secondary font-mono">
                      Due: {formatDateTime(t.dueAt)}
                    </div>
                  </td>
                  <td className="col-actions" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      className="btn-sm"
                      onClick={() => openTaskDrawer(t)}
                    >
                      {t.locked && isEmployeePortal ? 'Status' : 'Open'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* CREATE TASK MODAL */}
      {createOpen && (
        <div className="modal-backdrop" onClick={() => !creating && setCreateOpen(false)}>
          <div className="modal-card modal-wide" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>Create &amp; Assign Task</h2>
              <button
                type="button"
                className="modal-close"
                onClick={() => !creating && setCreateOpen(false)}
              >
                ×
              </button>
            </div>

            <form onSubmit={handleCreateTask} className="modal-form">
              {createError && (
                <div className="alert error" role="alert">
                  <span>{createError}</span>
                </div>
              )}

              <div className="form-group">
                <label htmlFor="taskParent">Under Client / Campaign / Project / Deliverable *</label>
                <select
                  id="taskParent"
                  value={createForm.parentNodeId}
                  onChange={(e) =>
                    setCreateForm({ ...createForm, parentNodeId: e.target.value })
                  }
                  disabled={creating}
                >
                  <option value="">— Select parent —</option>
                  {parentOptions.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-grid-2">
                <div className="form-group">
                  <label htmlFor="taskTitle">Task Title *</label>
                  <input
                    id="taskTitle"
                    type="text"
                    maxLength={255}
                    placeholder="e.g. Edit Instagram promotional video"
                    value={createForm.title}
                    onChange={(e) =>
                      setCreateForm({ ...createForm, title: e.target.value })
                    }
                    disabled={creating}
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="taskAssignee">Assign To (Team Lead / Employee) *</label>
                  <select
                    id="taskAssignee"
                    value={createForm.assignedToId}
                    onChange={(e) =>
                      setCreateForm({ ...createForm, assignedToId: e.target.value })
                    }
                    disabled={creating}
                  >
                    <option value="">— Select Team Lead or Employee —</option>
                    {assignableEmployees.map((emp) => (
                      <option key={emp.employeeId} value={emp.employeeId}>
                        {formatOptionWithRole(emp, { includeCode: true })}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-group">
                  <label htmlFor="taskStartAt">Unlock / Start Time</label>
                  <input
                    id="taskStartAt"
                    type="datetime-local"
                    value={createForm.startAt}
                    onChange={(e) =>
                      setCreateForm({ ...createForm, startAt: e.target.value })
                    }
                    disabled={creating}
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="taskDueAt">Due Date / Time</label>
                  <input
                    id="taskDueAt"
                    type="datetime-local"
                    value={createForm.dueAt}
                    onChange={(e) =>
                      setCreateForm({ ...createForm, dueAt: e.target.value })
                    }
                    disabled={creating}
                  />
                </div>
              </div>

              <div className="form-group">
                <label htmlFor="taskPriority">Starting Priority</label>
                <select
                  id="taskPriority"
                  value={createForm.priority}
                  onChange={(e) =>
                    setCreateForm({ ...createForm, priority: e.target.value })
                  }
                  disabled={creating}
                >
                  {TASK_PRIORITIES.map((p) => (
                    <option key={p} value={p}>
                      {formatPriorityLabel(p)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label htmlFor="taskDesc">Instructions (Locked until Unlock Time if set)</label>
                <textarea
                  id="taskDesc"
                  rows={3}
                  placeholder="Instructions hidden from assignee until unlock time..."
                  value={createForm.description}
                  onChange={(e) =>
                    setCreateForm({ ...createForm, description: e.target.value })
                  }
                  disabled={creating}
                />
              </div>

              <div className="modal-actions">
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={creating}
                  onClick={() => setCreateOpen(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn-primary" disabled={creating}>
                  {creating ? 'Creating...' : 'Create Task'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* SLIDE-OVER TASK DETAIL & SUBMISSION/REVIEW DRAWER (Stitch Screen 11) */}
      {drawer.open && drawer.task && (
        <div
          className="drawer-backdrop"
          onClick={() => !drawerSaving && setDrawer({ open: false, task: null, tab: 'overview' })}
        >
          <aside className="ws-drawer" onClick={(e) => e.stopPropagation()}>
            <div className="drawer-head">
              <div>
                <span className="node-tag tag-task font-mono">
                  TSK-{drawer.task.id} · {formatEnum(drawer.task.status)}
                </span>
                <h2 style={{ margin: '8px 0 2px', fontSize: 20 }}>{drawer.task.title}</h2>
                <div className="drawer-client-sub">
                  {drawer.task.clientName} · Assigned by{' '}
                  <strong>{drawer.task.assignedByName || drawer.task.createdByUsername}</strong>
                </div>
              </div>
              <button
                type="button"
                className="modal-close"
                onClick={() => !drawerSaving && setDrawer({ open: false, task: null, tab: 'overview' })}
              >
                ×
              </button>
            </div>

            {drawerError && <div className="alert error">{drawerError}</div>}

            {isAssigneeLockedView ? (
              <div className="locked-box">
                <span className="lock-pill">Locked</span>
                <h3>{drawer.task.title}</h3>
                <p>
                  This task and its attached resources are blocked until{' '}
                  <strong>{formatDateTime(drawer.task.startAt)}</strong>.
                </p>
                <div className="drawer-locked-meta">
                  <span>Assigned by: {drawer.task.assignedByName || drawer.task.createdByUsername}</span>
                  <span>Status: {formatEnum(drawer.task.status)}</span>
                  <span>Priority: {formatPriorityLabel(drawer.task.priority)}</span>
                  {drawer.task.dueAt && <span>Due: {formatDateTime(drawer.task.dueAt)}</span>}
                </div>
                <div style={{ marginTop: 14 }}>
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => openTaskDrawer(drawer.task)}
                  >
                    Refresh Unlock Status
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="drawer-tabs">
                  {[
                    { id: 'overview', label: 'Details' },
                    { id: 'resources', label: `Resources (${resources.length})` },
                    { id: 'submissions', label: `Submissions & Review (${submissions.length})` },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      className={`pill-btn ${drawer.tab === tab.id ? 'active' : ''}`}
                      onClick={() => setDrawer((prev) => ({ ...prev, tab: tab.id }))}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {drawer.tab === 'overview' && (
                  <>
                    <div className="drawer-controls">
                      <div className="form-group">
                        <label>Status</label>
                        <select
                          value={drawerForm.status}
                          disabled={drawerSaving || !canManageSelectedTask}
                          onChange={(e) => handleStatusChange(e.target.value)}
                        >
                          {TASK_STATUSES.map((s) => (
                            <option key={s} value={s}>
                              {formatEnum(s)}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="form-group">
                        <label>Priority</label>
                        <select
                          value={drawerForm.priority}
                          disabled={drawerSaving || !canManageSelectedTask}
                          onChange={(e) => handlePriorityChange(e.target.value)}
                        >
                          {TASK_PRIORITIES.map((p) => (
                            <option key={p} value={p}>
                              {formatPriorityLabel(p)}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {drawer.task.assignmentComment && (
                      <div className="sub-panel" style={{ marginBottom: 14 }}>
                        <div className="emp-secondary" style={{ marginBottom: 4 }}>
                          Assignment / Escalation Comment
                        </div>
                        <div style={{ color: 'var(--text-primary)', fontSize: 13.5 }}>
                          {drawer.task.assignmentComment}
                        </div>
                      </div>
                    )}

                    {isMyAssignedTask &&
                      (drawer.task.status === 'NOT_STARTED' ||
                        drawer.task.status === 'REVISION_REQUIRED') && (
                        <button
                          type="button"
                          className="btn-primary"
                          style={{ width: '100%', marginBottom: 16 }}
                          disabled={drawerSaving}
                          onClick={handleStartTask}
                        >
                          Start Working on Task
                        </button>
                      )}

                    <form onSubmit={handleDrawerSave} className="modal-form">
                      <div className="form-group">
                        <label>Title</label>
                        <input
                          type="text"
                          value={drawerForm.title}
                          disabled={drawerSaving || !canManageSelectedTask}
                          onChange={(e) =>
                            setDrawerForm({ ...drawerForm, title: e.target.value })
                          }
                        />
                      </div>

                      <div className="form-grid-2">
                        <div className="form-group">
                          <label>Unlock / Start Time</label>
                          <input
                            type="datetime-local"
                            value={drawerForm.startAt}
                            disabled={drawerSaving || !canManageSelectedTask}
                            onChange={(e) =>
                              setDrawerForm({ ...drawerForm, startAt: e.target.value })
                            }
                          />
                        </div>
                        <div className="form-group">
                          <label>Due Date / Time</label>
                          <input
                            type="datetime-local"
                            value={drawerForm.dueAt}
                            disabled={drawerSaving || !canManageSelectedTask}
                            onChange={(e) =>
                              setDrawerForm({ ...drawerForm, dueAt: e.target.value })
                            }
                          />
                        </div>
                      </div>

                      <div className="form-group">
                        <label>Instructions</label>
                        <textarea
                          rows={4}
                          value={drawerForm.description}
                          disabled={drawerSaving || !canManageSelectedTask}
                          onChange={(e) =>
                            setDrawerForm({ ...drawerForm, description: e.target.value })
                          }
                        />
                      </div>

                      {canManageSelectedTask && (
                        <div className="modal-actions">
                          <button type="submit" className="btn-primary" disabled={drawerSaving}>
                            {drawerSaving ? 'Saving...' : 'Save Changes'}
                          </button>
                        </div>
                      )}
                    </form>

                    {canManageSelectedTask &&
                      drawer.task.status !== 'COMPLETED' &&
                      drawer.task.status !== 'CANCELLED' && (
                        <form
                          onSubmit={handleReassignWithComment}
                          className="modal-form sub-panel"
                          style={{ marginTop: 18 }}
                        >
                          <h4 style={{ margin: 0 }}>
                            {drawer.task.overdue || drawer.task.status === 'OVERDUE'
                              ? 'Overdue Action — Reassign / Re-issue Task'
                              : 'Reassign / Re-issue Task'}
                          </h4>
                          <div className="form-grid-2">
                            <div className="form-group">
                              <label>Assignee</label>
                              <select
                                value={reassignForm.assignedToId}
                                disabled={drawerSaving}
                                onChange={(e) =>
                                  setReassignForm({
                                    ...reassignForm,
                                    assignedToId: e.target.value,
                                  })
                                }
                              >
                                {!assignableEmployees.some(
                                  (emp) => emp.employeeId === drawer.task.assignedToProfileId
                                ) && (
                                  <option value={drawer.task.assignedToProfileId}>
                                    {drawer.task.assignedToName} (Current)
                                  </option>
                                )}
                                {assignableEmployees.map((emp) => (
                                  <option key={emp.employeeId} value={emp.employeeId}>
                                    {formatOptionWithRole(emp, { includeDesignation: false })}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div className="form-group">
                              <label>Extend Due Date (Optional)</label>
                              <input
                                type="datetime-local"
                                value={reassignForm.newDueAt}
                                disabled={drawerSaving}
                                onChange={(e) =>
                                  setReassignForm({
                                    ...reassignForm,
                                    newDueAt: e.target.value,
                                  })
                                }
                              />
                            </div>
                          </div>

                          <div className="form-group">
                            <label>
                              Comment
                              {drawer.task.overdue || drawer.task.status === 'OVERDUE'
                                ? ' *'
                                : ' (Optional)'}
                            </label>
                            <textarea
                              rows={2}
                              placeholder="Add reassignment instructions or overdue action note..."
                              value={reassignForm.comment}
                              disabled={drawerSaving}
                              onChange={(e) =>
                                setReassignForm({
                                  ...reassignForm,
                                  comment: e.target.value,
                                })
                              }
                            />
                          </div>

                          <div className="modal-actions">
                            <button
                              type="submit"
                              className="btn-secondary"
                              disabled={drawerSaving}
                            >
                              {drawerSaving ? 'Updating...' : 'Confirm Reassignment'}
                            </button>
                          </div>
                        </form>
                      )}
                  </>
                )}

                {drawer.tab === 'resources' && (
                  <div className="drawer-section">
                    {accessedLink && (
                      <div className="alert success" style={{ marginBottom: 12 }}>
                        <div>
                          <strong>{accessedLink.resourceName}:</strong>{' '}
                          <a
                            href={toSafeHref(accessedLink.resourceUrl)}
                            target="_blank"
                            rel="noreferrer"
                            style={{ color: 'inherit', fontWeight: 600 }}
                          >
                            Open Resource Link →
                          </a>
                        </div>
                        <button
                          type="button"
                          className="alert-close"
                          onClick={() => setAccessedLink(null)}
                        >
                          ×
                        </button>
                      </div>
                    )}

                    <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 10 }}>
                      <button
                        type="button"
                        className="btn-sm"
                        disabled={resLoading}
                        onClick={() => loadDrawerExtras(drawer.task)}
                      >
                        {resLoading ? 'Refreshing...' : 'Refresh'}
                      </button>
                    </div>

                    {resLoading ? (
                      <div className="empty-state">Loading resources...</div>
                    ) : resources.length === 0 ? (
                      <div className="empty-state">No resources attached to this task.</div>
                    ) : (
                      <div className="resource-list">
                        {resources.map((r) => (
                          <div key={r.id} className="resource-card">
                            <div className="resource-card-top">
                              <strong>{r.resourceName}</strong>
                              <span className="parent-chip">
                                {r.resourceType} · {r.resourceCategory}
                              </span>
                            </div>
                            <div className="emp-secondary font-mono">
                              {r.releaseAt ? `Unlocks: ${formatDateTime(r.releaseAt)}` : 'Immediate'}
                              {r.expiryAt ? ` · Expires: ${formatDateTime(r.expiryAt)}` : ''}
                            </div>
                            <div style={{ marginTop: 8 }}>
                              <button
                                type="button"
                                className="btn-sm"
                                onClick={() => handleAccessResource(r)}
                              >
                                {r.accessibleNow ? 'Get Access Link' : 'Locked / Expired'}
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {canManageSelectedTask && (
                      <form onSubmit={handleAddResource} className="modal-form sub-panel">
                        <h4 style={{ margin: 0 }}>Attach Task Resource</h4>
                        <div className="emp-secondary">
                          Schedule carried from task:{' '}
                          <strong>
                            {drawer.task.startAt
                              ? `Unlocks ${formatDateTime(drawer.task.startAt)}`
                              : 'Immediate unlock'}
                          </strong>
                          {drawer.task.dueAt
                            ? ` · Expires ${formatDateTime(drawer.task.dueAt)}`
                            : ' · No expiry'}
                        </div>
                        <div className="form-grid-2">
                          <div className="form-group">
                            <label>Name *</label>
                            <input
                              type="text"
                              value={resForm.resourceName}
                              onChange={(e) =>
                                setResForm({ ...resForm, resourceName: e.target.value })
                              }
                            />
                          </div>
                          <div className="form-group">
                            <label>URL / Path *</label>
                            <input
                              type="text"
                              value={resForm.resourceUrl}
                              onChange={(e) =>
                                setResForm({ ...resForm, resourceUrl: e.target.value })
                              }
                            />
                          </div>
                          <div className="form-group">
                            <label>Type</label>
                            <select
                              value={resForm.resourceType}
                              onChange={(e) =>
                                setResForm({ ...resForm, resourceType: e.target.value })
                              }
                            >
                              {RESOURCE_TYPES.map((rt) => (
                                <option key={rt} value={rt}>
                                  {rt}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="form-group">
                            <label>Category</label>
                            <select
                              value={resForm.resourceCategory}
                              onChange={(e) =>
                                setResForm({ ...resForm, resourceCategory: e.target.value })
                              }
                            >
                              {RESOURCE_CATEGORIES.map((rc) => (
                                <option key={rc} value={rc}>
                                  {rc}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                        <button type="submit" className="btn-primary" disabled={resAdding}>
                          {resAdding ? 'Attaching...' : 'Attach Resource'}
                        </button>
                      </form>
                    )}
                  </div>
                )}

                {drawer.tab === 'submissions' && (
                  <div className="drawer-section">
                    {latestRevisionFeedback && (
                      <div className="review-box" style={{ marginTop: 0 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                          <strong>Reviewer Feedback · {latestRevisionFeedback.reviewedByName}</strong>
                          <span className="font-mono" style={{ fontSize: 11 }}>
                            {formatDateTime(latestRevisionFeedback.reviewedAt)}
                          </span>
                        </div>
                        <div>{latestRevisionFeedback.reviewComment}</div>
                      </div>
                    )}

                    {isMyAssignedTask &&
                      drawer.task.status !== 'IN_REVIEW' &&
                      drawer.task.status !== 'COMPLETED' &&
                      drawer.task.status !== 'CANCELLED' && (
                        <form onSubmit={handleSubmitWork} className="modal-form sub-panel">
                          <h4 style={{ margin: 0 }}>
                            {drawer.task.status === 'REVISION_REQUIRED'
                              ? 'Submit Updated Work'
                              : 'Submit Work for Review'}
                          </h4>
                          <div className="form-grid-2">
                            <div className="form-group">
                              <label>Deliverable Name *</label>
                              <input
                                type="text"
                                placeholder="e.g. Final_Reel_v1.mp4"
                                value={subForm.resourceName}
                                onChange={(e) =>
                                  setSubForm({ ...subForm, resourceName: e.target.value })
                                }
                              />
                            </div>
                            <div className="form-group">
                              <label>Type</label>
                              <select
                                value={subForm.resourceType}
                                onChange={(e) =>
                                  setSubForm({ ...subForm, resourceType: e.target.value })
                                }
                              >
                                {SUBMISSION_TYPES.map((st) => (
                                  <option key={st} value={st}>
                                    {st}
                                  </option>
                                ))}
                              </select>
                            </div>
                          </div>
                          <div className="form-group">
                            <label>Submission File URL *</label>
                            <input
                              type="text"
                              placeholder="https://..."
                              value={subForm.resourceUrl}
                              onChange={(e) =>
                                setSubForm({ ...subForm, resourceUrl: e.target.value })
                              }
                            />
                          </div>
                          <div className="form-group">
                            <label>Submission Notes</label>
                            <textarea
                              rows={2}
                              placeholder="Describe changes or deliverables..."
                              value={subForm.submissionNote}
                              onChange={(e) =>
                                setSubForm({ ...subForm, submissionNote: e.target.value })
                              }
                            />
                          </div>
                          <button type="submit" className="btn-primary" disabled={submittingWork}>
                            {submittingWork ? 'Submitting...' : 'Submit for Review'}
                          </button>
                        </form>
                      )}

                    {subLoading ? (
                      <div className="empty-state">Loading submissions...</div>
                    ) : submissions.length === 0 ? (
                      <div className="empty-state">No submissions yet.</div>
                    ) : (
                      <div className="resource-list">
                        {submissions.map((sub) => (
                          <div key={sub.id} className="resource-card">
                            <div className="resource-card-top">
                              <strong>Submission #{sub.submissionNumber}</strong>
                              <span
                                className={`ws-status ${statusTone(
                                  sub.reviewStatus === 'APPROVED'
                                    ? 'COMPLETED'
                                    : sub.reviewStatus === 'REVISION_REQUIRED'
                                      ? 'REVISION_REQUIRED'
                                      : 'IN_REVIEW'
                                )}`}
                              >
                                {formatEnum(sub.reviewStatus)}
                              </span>
                            </div>
                            <div className="emp-secondary font-mono">
                              By {sub.submittedByName} · {formatDateTime(sub.submittedAt)}
                            </div>
                            {sub.submissionNote && (
                              <p className="sub-note">{sub.submissionNote}</p>
                            )}
                            <div className="sub-links">
                              {(sub.resources || []).map((sr) => (
                                <a
                                  key={sr.id}
                                  href={toSafeHref(sr.resourceUrl)}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="btn-sm"
                                  style={{ textDecoration: 'none' }}
                                >
                                  {sr.resourceName} ({sr.resourceType})
                                </a>
                              ))}
                            </div>

                            {sub.reviewComment && (
                              <div className="review-box">
                                <strong>Review ({sub.reviewedByName}):</strong> {sub.reviewComment}
                              </div>
                            )}

                            {canManageSelectedTask && sub.reviewStatus === 'PENDING' && (
                              <div className="review-actions">
                                <input
                                  type="text"
                                  placeholder="Review comment (required for revision)"
                                  value={reviewComments[sub.id] || ''}
                                  onChange={(e) =>
                                    setReviewComments({
                                      ...reviewComments,
                                      [sub.id]: e.target.value,
                                    })
                                  }
                                />
                                <div style={{ display: 'flex', gap: 8 }}>
                                  <button
                                    type="button"
                                    className="btn-secondary"
                                    style={{ flex: 1 }}
                                    disabled={reviewingId === sub.id}
                                    onClick={() =>
                                      handleReviewSubmission(sub.id, 'REVISION_REQUIRED')
                                    }
                                  >
                                    Request Revision
                                  </button>
                                  <button
                                    type="button"
                                    className="btn-success"
                                    style={{ flex: 1 }}
                                    disabled={reviewingId === sub.id}
                                    onClick={() => handleReviewSubmission(sub.id, 'APPROVED')}
                                  >
                                    Approve Work
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </aside>
        </div>
      )}
    </AdminLayout>
  );
}
