import { useCallback, useEffect, useMemo, useState } from 'react';
import AdminLayout from '../../components/AdminLayout';
import { useAuth } from '../../context/AuthContext';
import { campaignService } from '../../services/campaignService';
import { clientService } from '../../services/clientService';
import { deliverableService } from '../../services/deliverableService';
import { employeeService } from '../../services/employeeService';
import { projectService } from '../../services/projectService';
import { taskService } from '../../services/taskService';
import './WorkspacePage.css';

const CAMPAIGN_PROJECT_STATUSES = [
  'PLANNED',
  'ACTIVE',
  'ON_HOLD',
  'COMPLETED',
  'CANCELLED',
];

const DELIVERABLE_STATUSES = [
  'NOT_STARTED',
  'IN_PROGRESS',
  'IN_REVIEW',
  'COMPLETED',
];

const TASK_STATUSES = [
  'NOT_STARTED',
  'IN_PROGRESS',
  'IN_REVIEW',
  'REVISION_REQUIRED',
  'COMPLETED',
  'CANCELLED',
];

const TASK_PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'];

const NODE_RANK = {
  CLIENT: 0,
  CAMPAIGN: 1,
  PROJECT: 2,
  DELIVERABLE: 3,
  TASK: 4,
};

function formatEnum(val) {
  return (val || '').replace(/_/g, ' ');
}

function toDatetimeInput(iso) {
  return iso ? iso.slice(0, 16) : '';
}

function toLocalDateTimePayload(val) {
  if (!val) return null;
  return val.length === 16 ? `${val}:00` : val;
}

function statusTone(status) {
  switch (status) {
    case 'ACTIVE':
    case 'IN_PROGRESS':
      return 'tone-blue';
    case 'COMPLETED':
      return 'tone-green';
    case 'IN_REVIEW':
    case 'ON_HOLD':
      return 'tone-amber';
    case 'REVISION_REQUIRED':
    case 'CANCELLED':
      return 'tone-red';
    default:
      return 'tone-neutral';
  }
}

export default function WorkspacePage({ portal = 'admin' }) {
  const { user } = useAuth();
  const isAdmin = portal === 'admin' || user?.roles?.includes('ROLE_ADMIN');
  const isManagerRole = user?.roles?.includes('ROLE_MANAGER');

  // Core data
  const [clients, setClients] = useState([]);
  const [campaigns, setCampaigns] = useState([]);
  const [projects, setProjects] = useState([]);
  const [deliverables, setDeliverables] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [myProfile, setMyProfile] = useState(null);
  const [assignableEmployees, setAssignableEmployees] = useState([]);
  const [managerCandidates, setManagerCandidates] = useState([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [banner, setBanner] = useState('');

  // Tree & Navigation State
  const [treeSearch, setTreeSearch] = useState('');
  const [expandedNodes, setExpandedNodes] = useState({});
  // selectedNode: null (All Work) | { type: 'CLIENT'|'CAMPAIGN'|'PROJECT'|'DELIVERABLE', id: number }
  const [selectedNode, setSelectedNode] = useState(null);
  const [viewMode, setViewMode] = useState('boxes'); // 'boxes' | 'board' | 'list'
  const [taskStatusFilter, setTaskStatusFilter] = useState('ALL');
  const [taskPriorityFilter, setTaskPriorityFilter] = useState('ALL');
  const [overdueOnly, setOverdueOnly] = useState(false);

  // Inline Quick Add Task inside boxes: { [parentNodeId]: { title, assignedToId, busy } }
  const [quickTasks, setQuickTasks] = useState({});

  // Create Modal
  const [createModal, setCreateModal] = useState({
    open: false,
    entityType: 'PROJECT', // CAMPAIGN | PROJECT | DELIVERABLE | TASK
    parentNodeId: '',
  });
  const [createForm, setCreateForm] = useState({
    titleOrName: '',
    description: '',
    startDate: '',
    endDate: '',
    startAt: '',
    dueAt: '',
    priority: 'MEDIUM',
    assigneeOrManagerId: '',
  });
  const [createError, setCreateError] = useState('');
  const [creating, setCreating] = useState(false);

  // Right Slide-Over Drawer
  const [drawer, setDrawer] = useState({ open: false, type: null, item: null });
  const [drawerForm, setDrawerForm] = useState({
    titleOrName: '',
    description: '',
    startDate: '',
    endDate: '',
    startAt: '',
    dueAt: '',
    status: '',
    priority: '',
    assigneeOrManagerId: '',
  });
  const [drawerError, setDrawerError] = useState('');
  const [drawerSaving, setDrawerSaving] = useState(false);

  const loadWorkspace = useCallback(async () => {
    setError('');
    try {
      const canFetchClients = isAdmin || isManagerRole;

      const [
        profileRes,
        empRes,
        mgrRes,
        clientRes,
        campRes,
        projRes,
        delivRes,
        taskRes,
      ] = await Promise.all([
        employeeService.getMyProfile().catch(() => null),
        employeeService.getAll({ enabled: true }).catch(() => []),
        canFetchClients ? clientService.getManagers().catch(() => []) : Promise.resolve([]),
        canFetchClients ? clientService.getAll().catch(() => []) : Promise.resolve([]),
        campaignService.getAll().catch(() => []),
        projectService.getAll().catch(() => []),
        deliverableService.getAll().catch(() => []),
        taskService.getAll().catch(() => []),
      ]);

      setMyProfile(profileRes);

      // Deduplicate assignable employees (include self if missing)
      const empMap = new Map();
      for (const e of empRes) empMap.set(e.employeeId, e);
      if (profileRes && profileRes.enabled) {
        empMap.set(profileRes.employeeId, profileRes);
      }

      // Merge manager candidates (ROLE_MANAGER + ROLE_TEAM_LEAD)
      const mgrMap = new Map();
      for (const m of mgrRes) {
        mgrMap.set(m.employeeId, m);
        if (!empMap.has(m.employeeId)) empMap.set(m.employeeId, m);
      }
      for (const e of empMap.values()) {
        if (
          e.roles?.includes('ROLE_MANAGER') ||
          e.roles?.includes('ROLE_TEAM_LEAD')
        ) {
          mgrMap.set(e.employeeId, e);
        }
      }

      setAssignableEmployees(
        Array.from(empMap.values()).sort((a, b) => a.fullName.localeCompare(b.fullName))
      );
      setManagerCandidates(
        Array.from(mgrMap.values()).sort((a, b) => a.fullName.localeCompare(b.fullName))
      );

      // For Team Leads (who cannot call GET /api/clients), synthesize visible clients from items
      let resolvedClients = clientRes;
      if (!canFetchClients) {
        const synthesized = new Map();
        for (const item of [...campRes, ...projRes, ...delivRes, ...taskRes]) {
          if (item.clientId && !synthesized.has(item.clientId)) {
            synthesized.set(item.clientId, {
              id: item.clientId,
              clientName: item.clientName || `Client #${item.clientId}`,
              active: true,
              managerProfileId: null,
            });
          }
        }
        resolvedClients = Array.from(synthesized.values()).sort((a, b) =>
          a.clientName.localeCompare(b.clientName)
        );
      }

      setClients(resolvedClients);
      setCampaigns(campRes);
      setProjects(projRes);
      setDeliverables(delivRes);
      setTasks(taskRes);

      // Auto-select first active client on initial load if nothing selected yet
      setSelectedNode((prev) => {
        if (prev) return prev;
        if (resolvedClients.length > 0) {
          setExpandedNodes((exp) => ({ ...exp, [resolvedClients[0].id]: true }));
          return { type: 'CLIENT', id: resolvedClients[0].id };
        }
        return null;
      });
    } catch (err) {
      setError(err.message || 'Failed to load workspace data');
    } finally {
      setLoading(false);
    }
  }, [isAdmin, isManagerRole]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  // Lookup maps
  const clientById = useMemo(
    () => new Map(clients.map((c) => [c.id, c])),
    [clients]
  );
  const campaignById = useMemo(
    () => new Map(campaigns.map((c) => [c.id, c])),
    [campaigns]
  );
  const projectById = useMemo(
    () => new Map(projects.map((p) => [p.id, p])),
    [projects]
  );
  const deliverableById = useMemo(
    () => new Map(deliverables.map((d) => [d.id, d])),
    [deliverables]
  );

  // Determine whether current user can manage a branch/parent node
  const canManageNode = useCallback(
    (nodeType, nodeId) => {
      if (isAdmin) return true;
      if (!myProfile) return false;
      const pid = myProfile.employeeId;

      if (nodeType === 'CLIENT') {
        const cl = clientById.get(nodeId);
        return Boolean(cl && cl.managerProfileId === pid);
      }
      if (nodeType === 'CAMPAIGN') {
        const camp = campaignById.get(nodeId);
        if (!camp) return false;
        if (camp.managerProfileId === pid) return true;
        return canManageNode('CLIENT', camp.clientId);
      }
      if (nodeType === 'PROJECT') {
        const proj = projectById.get(nodeId);
        if (!proj) return false;
        if (proj.managerProfileId === pid) return true;
        return canManageNode(proj.parentType, proj.parentNodeId);
      }
      if (nodeType === 'DELIVERABLE') {
        const deliv = deliverableById.get(nodeId);
        if (!deliv) return false;
        if (deliv.managerProfileId === pid) return true;
        return canManageNode(deliv.parentType, deliv.parentNodeId);
      }
      return false;
    },
    [isAdmin, myProfile, clientById, campaignById, projectById, deliverableById]
  );

  // Collect all descendant node IDs of a selected node (including itself)
  const isInSelectedScope = useCallback(
    (itemParentId, itemClientId, itemId) => {
      if (!selectedNode) return true;
      if (selectedNode.type === 'CLIENT') {
        return itemClientId === selectedNode.id;
      }
      if (itemId === selectedNode.id || itemParentId === selectedNode.id) {
        return true;
      }

      // Walk upward via project / deliverable / campaign maps
      let cursorId = itemParentId;
      for (let i = 0; i < 4 && cursorId; i += 1) {
        if (cursorId === selectedNode.id) return true;
        const proj = projectById.get(cursorId);
        if (proj) {
          cursorId = proj.parentNodeId;
          continue;
        }
        const deliv = deliverableById.get(cursorId);
        if (deliv) {
          cursorId = deliv.parentNodeId;
          continue;
        }
        const camp = campaignById.get(cursorId);
        if (camp) {
          cursorId = camp.clientId;
          continue;
        }
        break;
      }
      return false;
    },
    [selectedNode, projectById, deliverableById, campaignById]
  );

  // Scoped items for main canvas
  const scopedCampaigns = useMemo(() => {
    if (!selectedNode) return campaigns;
    if (selectedNode.type === 'CLIENT') {
      return campaigns.filter((c) => c.clientId === selectedNode.id);
    }
    if (selectedNode.type === 'CAMPAIGN') {
      return campaigns.filter((c) => c.id === selectedNode.id);
    }
    return [];
  }, [campaigns, selectedNode]);

  const scopedProjects = useMemo(() => {
    return projects.filter((p) =>
      isInSelectedScope(p.parentNodeId, p.clientId, p.id)
    );
  }, [projects, isInSelectedScope]);

  const scopedDeliverables = useMemo(() => {
    return deliverables.filter((d) =>
      isInSelectedScope(d.parentNodeId, d.clientId, d.id)
    );
  }, [deliverables, isInSelectedScope]);

  const scopedTasks = useMemo(() => {
    return tasks.filter((t) => {
      if (!isInSelectedScope(t.parentNodeId, t.clientId, t.id)) return false;
      if (taskStatusFilter !== 'ALL' && t.status !== taskStatusFilter) return false;
      if (taskPriorityFilter !== 'ALL' && t.priority !== taskPriorityFilter) return false;
      if (overdueOnly && !t.overdue) return false;
      return true;
    });
  }, [tasks, isInSelectedScope, taskStatusFilter, taskPriorityFilter, overdueOnly]);

  // Breadcrumb path for current selectedNode
  const breadcrumbs = useMemo(() => {
    const trail = [];
    if (!selectedNode) return trail;

    let current = selectedNode;
    for (let i = 0; i < 5 && current; i += 1) {
      if (current.type === 'CLIENT') {
        const cl = clientById.get(current.id);
        trail.unshift({ type: 'CLIENT', id: current.id, label: cl?.clientName || `Client #${current.id}` });
        break;
      }
      if (current.type === 'CAMPAIGN') {
        const camp = campaignById.get(current.id);
        trail.unshift({ type: 'CAMPAIGN', id: current.id, label: camp?.name || `Campaign #${current.id}` });
        current = camp ? { type: 'CLIENT', id: camp.clientId } : null;
        continue;
      }
      if (current.type === 'PROJECT') {
        const proj = projectById.get(current.id);
        trail.unshift({ type: 'PROJECT', id: current.id, label: proj?.name || `Project #${current.id}` });
        current = proj ? { type: proj.parentType, id: proj.parentNodeId } : null;
        continue;
      }
      if (current.type === 'DELIVERABLE') {
        const deliv = deliverableById.get(current.id);
        trail.unshift({ type: 'DELIVERABLE', id: current.id, label: deliv?.name || `Deliverable #${current.id}` });
        current = deliv ? { type: deliv.parentType, id: deliv.parentNodeId } : null;
        continue;
      }
      break;
    }
    return trail;
  }, [selectedNode, clientById, campaignById, projectById, deliverableById]);

  const selectedClient = useMemo(() => {
    if (!selectedNode) return null;
    if (selectedNode.type === 'CLIENT') return clientById.get(selectedNode.id) || null;
    if (selectedNode.type === 'CAMPAIGN') {
      const c = campaignById.get(selectedNode.id);
      return c ? clientById.get(c.clientId) : null;
    }
    if (selectedNode.type === 'PROJECT') {
      const p = projectById.get(selectedNode.id);
      return p ? clientById.get(p.clientId) : null;
    }
    if (selectedNode.type === 'DELIVERABLE') {
      const d = deliverableById.get(selectedNode.id);
      return d ? clientById.get(d.clientId) : null;
    }
    return null;
  }, [selectedNode, clientById, campaignById, projectById, deliverableById]);

  // Which entity types can be created under selectedNode?
  const allowedCreateTypes = useMemo(() => {
    if (!selectedNode) return [];
    const clientActive = selectedClient ? selectedClient.active !== false : true;
    if (!clientActive) return [];

    const parentRank = NODE_RANK[selectedNode.type];
    const types = [];

    if (selectedNode.type === 'CLIENT' && canManageNode('CLIENT', selectedNode.id)) {
      types.push('CAMPAIGN');
    }
    if (parentRank < NODE_RANK.PROJECT && canManageNode(selectedNode.type, selectedNode.id)) {
      types.push('PROJECT');
    }
    if (parentRank < NODE_RANK.DELIVERABLE && canManageNode(selectedNode.type, selectedNode.id)) {
      types.push('DELIVERABLE');
    }
    if (parentRank < NODE_RANK.TASK && canManageNode(selectedNode.type, selectedNode.id)) {
      types.push('TASK');
    }
    return types;
  }, [selectedNode, selectedClient, canManageNode]);

  // Tree search filtering
  const treeClients = useMemo(() => {
    const q = treeSearch.trim().toLowerCase();
    if (!q) return clients;
    return clients.filter((cl) => {
      if (cl.clientName.toLowerCase().includes(q)) return true;
      if (campaigns.some((c) => c.clientId === cl.id && c.name.toLowerCase().includes(q))) return true;
      if (projects.some((p) => p.clientId === cl.id && p.name.toLowerCase().includes(q))) return true;
      if (deliverables.some((d) => d.clientId === cl.id && d.name.toLowerCase().includes(q))) return true;
      return false;
    });
  }, [clients, campaigns, projects, deliverables, treeSearch]);

  const toggleExpand = (id, e) => {
    e.stopPropagation();
    setExpandedNodes((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const selectNode = (type, id) => {
    setSelectedNode({ type, id });
    setExpandedNodes((prev) => ({ ...prev, [id]: true }));
  };

  // Open Create Modal
  const openCreateModal = (entityType, parentNodeId) => {
    const defaultPerson =
      entityType === 'TASK'
        ? assignableEmployees[0]?.employeeId || ''
        : managerCandidates[0]?.employeeId || myProfile?.employeeId || '';

    setCreateForm({
      titleOrName: '',
      description: '',
      startDate: '',
      endDate: '',
      startAt: '',
      dueAt: '',
      priority: 'MEDIUM',
      assigneeOrManagerId: defaultPerson ? String(defaultPerson) : '',
    });
    setCreateError('');
    setCreateModal({
      open: true,
      entityType,
      parentNodeId: String(parentNodeId || selectedNode?.id || ''),
    });
  };

  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    setCreateError('');

    const titleOrName = createForm.titleOrName.trim();
    if (!titleOrName) {
      setCreateError('Name / Title is required');
      return;
    }
    if (!createForm.assigneeOrManagerId) {
      setCreateError(
        createModal.entityType === 'TASK'
          ? 'Please select an assignee'
          : 'Please select a manager'
      );
      return;
    }

    const parentId = Number(createModal.parentNodeId);
    const personId = Number(createForm.assigneeOrManagerId);

    setCreating(true);
    try {
      if (createModal.entityType === 'CAMPAIGN') {
        const created = await campaignService.create({
          clientId: parentId,
          name: titleOrName,
          description: createForm.description.trim() || null,
          startDate: createForm.startDate || null,
          endDate: createForm.endDate || null,
          managerId: personId,
        });
        setBanner(`Campaign "${created.name}" created.`);
      } else if (createModal.entityType === 'PROJECT') {
        const created = await projectService.create({
          parentNodeId: parentId,
          name: titleOrName,
          description: createForm.description.trim() || null,
          startDate: createForm.startDate || null,
          endDate: createForm.endDate || null,
          managerId: personId,
        });
        setBanner(`Project "${created.name}" created.`);
      } else if (createModal.entityType === 'DELIVERABLE') {
        const created = await deliverableService.create({
          parentNodeId: parentId,
          name: titleOrName,
          description: createForm.description.trim() || null,
          startDate: createForm.startDate || null,
          dueDate: createForm.endDate || null,
          managerId: personId,
        });
        setBanner(`Deliverable "${created.name}" created.`);
      } else if (createModal.entityType === 'TASK') {
        const created = await taskService.create({
          parentNodeId: parentId,
          title: titleOrName,
          description: createForm.description.trim() || null,
          assignedToId: personId,
          startAt: toLocalDateTimePayload(createForm.startAt),
          dueAt: toLocalDateTimePayload(createForm.dueAt),
          priority: createForm.priority,
        });
        setBanner(`Task "${created.title}" created.`);
      }

      setCreateModal({ open: false, entityType: 'PROJECT', parentNodeId: '' });
      setExpandedNodes((prev) => ({ ...prev, [parentId]: true }));
      await loadWorkspace();
    } catch (err) {
      setCreateError(err.message || 'Creation failed');
    } finally {
      setCreating(false);
    }
  };

  // Inline quick "+ Add task..." inside any Project/Deliverable/Campaign box
  const handleQuickTaskAdd = async (e, parentNodeId) => {
    e.preventDefault();
    const state = quickTasks[parentNodeId] || {};
    const title = (state.title || '').trim();
    const assignedToId =
      state.assignedToId || assignableEmployees[0]?.employeeId || myProfile?.employeeId;

    if (!title || !assignedToId) return;

    setQuickTasks((prev) => ({
      ...prev,
      [parentNodeId]: { ...state, busy: true },
    }));

    try {
      const created = await taskService.create({
        parentNodeId,
        title,
        description: null,
        assignedToId: Number(assignedToId),
        startAt: null,
        dueAt: null,
        priority: 'MEDIUM',
      });
      setQuickTasks((prev) => ({
        ...prev,
        [parentNodeId]: { title: '', assignedToId: String(assignedToId), busy: false },
      }));
      setBanner(`Task "${created.title}" added.`);
      await loadWorkspace();
    } catch (err) {
      setError(err.message || 'Could not add task');
      setQuickTasks((prev) => ({
        ...prev,
        [parentNodeId]: { ...state, busy: false },
      }));
    }
  };

  // Open Right Slide-Over Detail Drawer
  const openDrawer = (type, item) => {
    setDrawerError('');
    setDrawer({ open: true, type, item });
    setDrawerForm({
      titleOrName: type === 'TASK' ? item.title : item.name,
      description: item.description || '',
      startDate: item.startDate || '',
      endDate: type === 'DELIVERABLE' ? item.dueDate || '' : item.endDate || '',
      startAt: toDatetimeInput(item.startAt),
      dueAt: toDatetimeInput(item.dueAt),
      status: item.status,
      priority: item.priority || 'MEDIUM',
      assigneeOrManagerId:
        type === 'TASK'
          ? String(item.assignedToProfileId)
          : String(item.managerProfileId),
    });
  };

  const canEditDrawerItem = useMemo(() => {
    if (!drawer.open || !drawer.item) return false;
    const item = drawer.item;
    if (drawer.type === 'CAMPAIGN') return canManageNode('CLIENT', item.clientId);
    if (drawer.type === 'PROJECT') return canManageNode('CLIENT', item.clientId);
    if (drawer.type === 'DELIVERABLE') return canManageNode(item.parentType, item.parentNodeId);
    if (drawer.type === 'TASK') return canManageNode(item.parentType, item.parentNodeId);
    return false;
  }, [drawer, canManageNode]);

  const canUpdateDrawerStatus = useMemo(() => {
    if (!drawer.open || !drawer.item) return false;
    if (canEditDrawerItem) return true;
    if (drawer.type === 'DELIVERABLE') {
      return Boolean(myProfile && drawer.item.managerProfileId === myProfile.employeeId);
    }
    return false;
  }, [drawer, canEditDrawerItem, myProfile]);

  const handleDrawerSaveDetails = async (e) => {
    e.preventDefault();
    setDrawerError('');
    const titleOrName = drawerForm.titleOrName.trim();
    if (!titleOrName) {
      setDrawerError('Name / Title cannot be empty');
      return;
    }

    setDrawerSaving(true);
    try {
      let updated;
      if (drawer.type === 'CAMPAIGN') {
        updated = await campaignService.update(drawer.item.id, {
          name: titleOrName,
          description: drawerForm.description.trim() || null,
          startDate: drawerForm.startDate || null,
          endDate: drawerForm.endDate || null,
        });
      } else if (drawer.type === 'PROJECT') {
        updated = await projectService.update(drawer.item.id, {
          name: titleOrName,
          description: drawerForm.description.trim() || null,
          startDate: drawerForm.startDate || null,
          endDate: drawerForm.endDate || null,
        });
      } else if (drawer.type === 'DELIVERABLE') {
        updated = await deliverableService.update(drawer.item.id, {
          name: titleOrName,
          description: drawerForm.description.trim() || null,
          startDate: drawerForm.startDate || null,
          dueDate: drawerForm.endDate || null,
        });
      } else if (drawer.type === 'TASK') {
        updated = await taskService.update(drawer.item.id, {
          title: titleOrName,
          description: drawerForm.description.trim() || null,
          startAt: toLocalDateTimePayload(drawerForm.startAt),
          dueAt: toLocalDateTimePayload(drawerForm.dueAt),
        });
      }

      setDrawer((prev) => ({ ...prev, item: updated }));
      setBanner('Changes saved.');
      await loadWorkspace();
    } catch (err) {
      setDrawerError(err.message || 'Failed to save changes');
    } finally {
      setDrawerSaving(false);
    }
  };

  const handleDrawerStatusChange = async (nextStatus) => {
    setDrawerError('');
    setDrawerSaving(true);
    try {
      let updated;
      if (drawer.type === 'CAMPAIGN') {
        updated = await campaignService.updateStatus(drawer.item.id, nextStatus);
      } else if (drawer.type === 'PROJECT') {
        updated = await projectService.updateStatus(drawer.item.id, nextStatus);
      } else if (drawer.type === 'DELIVERABLE') {
        updated = await deliverableService.updateStatus(drawer.item.id, nextStatus);
      } else if (drawer.type === 'TASK') {
        updated = await taskService.updateStatus(drawer.item.id, nextStatus);
      }
      setDrawerForm((prev) => ({ ...prev, status: nextStatus }));
      setDrawer((prev) => ({ ...prev, item: updated }));
      await loadWorkspace();
    } catch (err) {
      setDrawerError(err.message || 'Failed to update status');
    } finally {
      setDrawerSaving(false);
    }
  };

  const handleDrawerPriorityChange = async (nextPriority) => {
    setDrawerError('');
    setDrawerSaving(true);
    try {
      const updated = await taskService.updatePriority(drawer.item.id, nextPriority);
      setDrawerForm((prev) => ({ ...prev, priority: nextPriority }));
      setDrawer((prev) => ({ ...prev, item: updated }));
      await loadWorkspace();
    } catch (err) {
      setDrawerError(err.message || 'Failed to update priority');
    } finally {
      setDrawerSaving(false);
    }
  };

  const handleDrawerReassign = async (nextPersonId) => {
    setDrawerError('');
    if (!nextPersonId) return;
    setDrawerSaving(true);
    try {
      let updated;
      if (drawer.type === 'CAMPAIGN') {
        updated = await campaignService.reassignManager(drawer.item.id, Number(nextPersonId));
      } else if (drawer.type === 'PROJECT') {
        updated = await projectService.reassignManager(drawer.item.id, Number(nextPersonId));
      } else if (drawer.type === 'DELIVERABLE') {
        updated = await deliverableService.reassignManager(drawer.item.id, Number(nextPersonId));
      } else if (drawer.type === 'TASK') {
        updated = await taskService.reassign(drawer.item.id, Number(nextPersonId));
      }
      setDrawerForm((prev) => ({ ...prev, assigneeOrManagerId: String(nextPersonId) }));
      setDrawer((prev) => ({ ...prev, item: updated }));
      setBanner('Reassignment updated.');
      await loadWorkspace();
    } catch (err) {
      setDrawerError(err.message || 'Failed to reassign');
    } finally {
      setDrawerSaving(false);
    }
  };

  const handleStartMyTask = async (task) => {
    setDrawerError('');
    setDrawerSaving(true);
    try {
      const updated = await taskService.start(task.id);
      if (drawer.open && drawer.item?.id === task.id) {
        setDrawer((prev) => ({ ...prev, item: updated }));
        setDrawerForm((prev) => ({ ...prev, status: updated.status }));
      }
      setBanner(`Task "${updated.title}" is now IN PROGRESS.`);
      await loadWorkspace();
    } catch (err) {
      setDrawerError(err.message || 'Could not start task');
    } finally {
      setDrawerSaving(false);
    }
  };

  // Render a reusable Project Box (used both inside Campaign Boxes & as direct Projects)
  const renderProjectBox = (proj, compactParentLabel) => {
    const childDeliverables = deliverables.filter((d) => d.parentNodeId === proj.id);
    const childTasks = scopedTasks.filter((t) => t.parentNodeId === proj.id);
    const canManageThisProj = canManageNode('PROJECT', proj.id);
    const quick = quickTasks[proj.id] || {
      title: '',
      assignedToId: String(assignableEmployees[0]?.employeeId || ''),
      busy: false,
    };

    return (
      <div key={proj.id} className="ws-box project-box">
        <div className="ws-box-head">
          <div className="ws-box-title-group">
            <span className="node-tag tag-project">PROJECT</span>
            {compactParentLabel && (
              <span className="parent-chip">{compactParentLabel}</span>
            )}
          </div>
          <span className={`ws-status ${statusTone(proj.status)}`}>
            {formatEnum(proj.status)}
          </span>
        </div>

        <div className="ws-box-title-row">
          <button
            type="button"
            className="ws-box-title-btn"
            onClick={() => selectNode('PROJECT', proj.id)}
          >
            {proj.name}
          </button>
          <button
            type="button"
            className="btn-sm"
            onClick={() => openDrawer('PROJECT', proj)}
          >
            Details
          </button>
        </div>

        <div className="ws-box-meta">
          <span>Lead: <strong>{proj.managerName}</strong></span>
          {(proj.startDate || proj.endDate) && (
            <span>
              {proj.startDate || '—'} → {proj.endDate || '—'}
            </span>
          )}
        </div>

        {/* Deliverables summary inside project box */}
        {childDeliverables.length > 0 && (
          <div className="ws-substrip">
            <div className="ws-substrip-label">Deliverables ({childDeliverables.length})</div>
            <div className="ws-deliv-pills">
              {childDeliverables.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  className="ws-deliv-pill"
                  onClick={() => openDrawer('DELIVERABLE', d)}
                >
                  <span className={`dot ${statusTone(d.status)}`} />
                  <span>{d.name}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Task list inside Project box */}
        <div className="ws-box-tasks">
          <div className="ws-substrip-header">
            <span className="ws-substrip-label">Tasks ({childTasks.length})</span>
            {canManageThisProj && (
              <button
                type="button"
                className="ws-mini-link"
                onClick={() => openCreateModal('DELIVERABLE', proj.id)}
              >
                + Deliverable
              </button>
            )}
          </div>

          {childTasks.length === 0 ? (
            <div className="ws-empty-inline">No tasks directly under this project yet.</div>
          ) : (
            <div className="ws-task-list">
              {childTasks.map((t) => (
                <div
                  key={t.id}
                  className="ws-task-row"
                  onClick={() => openDrawer('TASK', t)}
                >
                  <span className={`dot ${statusTone(t.status)}`} />
                  <span className="ws-task-row-title">{t.title}</span>
                  {t.overdue && <span className="overdue-pill">Overdue</span>}
                  <span className={`prio-pill prio-${t.priority.toLowerCase()}`}>
                    {t.priority}
                  </span>
                  <span className="ws-task-assignee">{t.assignedToName}</span>
                </div>
              ))}
            </div>
          )}

          {/* Inline quick + Add Task right inside Project Box */}
          {canManageThisProj && assignableEmployees.length > 0 && (
            <form
              className="ws-quick-add"
              onSubmit={(e) => handleQuickTaskAdd(e, proj.id)}
            >
              <input
                type="text"
                placeholder="+ Add task to project..."
                value={quick.title}
                disabled={quick.busy}
                onChange={(e) =>
                  setQuickTasks((prev) => ({
                    ...prev,
                    [proj.id]: { ...quick, title: e.target.value },
                  }))
                }
              />
              <select
                aria-label="Task assignee"
                value={quick.assignedToId}
                disabled={quick.busy}
                onChange={(e) =>
                  setQuickTasks((prev) => ({
                    ...prev,
                    [proj.id]: { ...quick, assignedToId: e.target.value },
                  }))
                }
              >
                {assignableEmployees.map((emp) => (
                  <option key={emp.employeeId} value={emp.employeeId}>
                    {emp.fullName}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="btn-sm"
                disabled={quick.busy || !quick.title.trim()}
              >
                {quick.busy ? '...' : 'Add'}
              </button>
            </form>
          )}
        </div>
      </div>
    );
  };

  // Direct projects (not under a campaign in the current view, OR all when inside Campaign/Project)
  const directProjectsInView = useMemo(() => {
    if (!selectedNode || selectedNode.type === 'CLIENT') {
      return scopedProjects.filter((p) => p.parentType === 'CLIENT');
    }
    return scopedProjects;
  }, [scopedProjects, selectedNode]);

  // Direct deliverables not already rendered inside a project box in Boxes view
  const standaloneDeliverablesInView = useMemo(() => {
    if (selectedNode?.type === 'DELIVERABLE') {
      return scopedDeliverables;
    }
    return scopedDeliverables.filter((d) => d.parentType !== 'PROJECT');
  }, [scopedDeliverables, selectedNode]);

  // Tasks directly under the selected node (or under Deliverables/Client/Campaign)
  const standaloneTasksInView = useMemo(() => {
    if (selectedNode?.type === 'PROJECT') return [];
    return scopedTasks.filter((t) => t.parentType !== 'PROJECT');
  }, [scopedTasks, selectedNode]);

  return (
    <AdminLayout
      portal={portal}
      title="Workspaces"
      subtitle="Navigate Clients, Campaigns, Projects, Deliverables, and Tasks in one interactive view"
      actions={
        selectedNode && (
          <div className="ws-header-actions">
            {allowedCreateTypes.includes('CAMPAIGN') && (
              <button
                type="button"
                className="btn-secondary"
                onClick={() => openCreateModal('CAMPAIGN', selectedNode.id)}
              >
                + Campaign
              </button>
            )}
            {allowedCreateTypes.includes('PROJECT') && (
              <button
                type="button"
                className="btn-secondary"
                onClick={() => openCreateModal('PROJECT', selectedNode.id)}
              >
                + Project
              </button>
            )}
            {allowedCreateTypes.includes('DELIVERABLE') && (
              <button
                type="button"
                className="btn-secondary"
                onClick={() => openCreateModal('DELIVERABLE', selectedNode.id)}
              >
                + Deliverable
              </button>
            )}
            {allowedCreateTypes.includes('TASK') && (
              <button
                type="button"
                className="btn-primary"
                onClick={() => openCreateModal('TASK', selectedNode.id)}
              >
                + New Task
              </button>
            )}
          </div>
        )
      }
    >
      {banner && (
        <div className="alert success" role="status">
          <span>{banner}</span>
          <button type="button" className="alert-close" onClick={() => setBanner('')}>
            ×
          </button>
        </div>
      )}

      {error && (
        <div className="alert error" role="alert">
          <span>{error}</span>
          <button type="button" className="alert-close" onClick={() => setError('')}>
            ×
          </button>
        </div>
      )}

      <div className="ws-split">
        {/* LEFT HIERARCHY TREE */}
        <aside className="ws-tree-panel">
          <div className="ws-tree-header">
            <span>Spaces & Hierarchy</span>
            <button
              type="button"
              className={`ws-all-btn ${selectedNode === null ? 'active' : ''}`}
              onClick={() => setSelectedNode(null)}
            >
              All
            </button>
          </div>

          <input
            type="search"
            className="ws-tree-search"
            placeholder="Filter tree..."
            value={treeSearch}
            onChange={(e) => setTreeSearch(e.target.value)}
          />

          <div className="ws-tree-scroll">
            {loading ? (
              <div className="ws-tree-empty">Loading hierarchy...</div>
            ) : treeClients.length === 0 ? (
              <div className="ws-tree-empty">No clients or workspaces available.</div>
            ) : (
              treeClients.map((cl) => {
                const clCampaigns = campaigns.filter((c) => c.clientId === cl.id);
                const clDirectProjects = projects.filter(
                  (p) => p.clientId === cl.id && p.parentType === 'CLIENT'
                );
                const clExpanded = Boolean(expandedNodes[cl.id]);
                const isClSelected =
                  selectedNode?.type === 'CLIENT' && selectedNode.id === cl.id;

                return (
                  <div key={cl.id} className="tree-client-block">
                    <div
                      className={`tree-row ${isClSelected ? 'selected' : ''}`}
                      onClick={() => selectNode('CLIENT', cl.id)}
                    >
                      <button
                        type="button"
                        className="tree-chevron"
                        onClick={(e) => toggleExpand(cl.id, e)}
                        aria-label="Toggle client"
                      >
                        {clCampaigns.length + clDirectProjects.length > 0
                          ? clExpanded
                            ? '▾'
                            : '▸'
                          : '•'}
                      </button>
                      <span className={`client-dot ${cl.active === false ? 'off' : 'on'}`} />
                      <span className="tree-label">{cl.clientName}</span>
                    </div>

                    {clExpanded && (
                      <div className="tree-children">
                        {clCampaigns.map((camp) => {
                          const campProjects = projects.filter(
                            (p) => p.parentNodeId === camp.id
                          );
                          const campExpanded = Boolean(expandedNodes[camp.id]);
                          const isCampSelected =
                            selectedNode?.type === 'CAMPAIGN' && selectedNode.id === camp.id;

                          return (
                            <div key={camp.id}>
                              <div
                                className={`tree-row tree-indent-1 ${isCampSelected ? 'selected' : ''}`}
                                onClick={() => selectNode('CAMPAIGN', camp.id)}
                              >
                                <button
                                  type="button"
                                  className="tree-chevron"
                                  onClick={(e) => toggleExpand(camp.id, e)}
                                >
                                  {campProjects.length > 0 ? (campExpanded ? '▾' : '▸') : '•'}
                                </button>
                                <span className="tree-badge">C</span>
                                <span className="tree-label">{camp.name}</span>
                              </div>

                              {campExpanded &&
                                campProjects.map((proj) => {
                                  const projDelivs = deliverables.filter(
                                    (d) => d.parentNodeId === proj.id
                                  );
                                  const projExpanded = Boolean(expandedNodes[proj.id]);
                                  const isProjSelected =
                                    selectedNode?.type === 'PROJECT' &&
                                    selectedNode.id === proj.id;

                                  return (
                                    <div key={proj.id}>
                                      <div
                                        className={`tree-row tree-indent-2 ${isProjSelected ? 'selected' : ''}`}
                                        onClick={() => selectNode('PROJECT', proj.id)}
                                      >
                                        <button
                                          type="button"
                                          className="tree-chevron"
                                          onClick={(e) => toggleExpand(proj.id, e)}
                                        >
                                          {projDelivs.length > 0
                                            ? projExpanded
                                              ? '▾'
                                              : '▸'
                                            : '•'}
                                        </button>
                                        <span className="tree-badge badge-p">P</span>
                                        <span className="tree-label">{proj.name}</span>
                                      </div>

                                      {projExpanded &&
                                        projDelivs.map((deliv) => (
                                          <div
                                            key={deliv.id}
                                            className={`tree-row tree-indent-3 ${
                                              selectedNode?.type === 'DELIVERABLE' &&
                                              selectedNode.id === deliv.id
                                                ? 'selected'
                                                : ''
                                            }`}
                                            onClick={() => selectNode('DELIVERABLE', deliv.id)}
                                          >
                                            <span className="tree-chevron">•</span>
                                            <span className="tree-badge badge-d">D</span>
                                            <span className="tree-label">{deliv.name}</span>
                                          </div>
                                        ))}
                                    </div>
                                  );
                                })}
                            </div>
                          );
                        })}

                        {clDirectProjects.map((proj) => (
                          <div
                            key={proj.id}
                            className={`tree-row tree-indent-1 ${
                              selectedNode?.type === 'PROJECT' && selectedNode.id === proj.id
                                ? 'selected'
                                : ''
                            }`}
                            onClick={() => selectNode('PROJECT', proj.id)}
                          >
                            <span className="tree-chevron">•</span>
                            <span className="tree-badge badge-p">P</span>
                            <span className="tree-label">{proj.name}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </aside>

        {/* MAIN WORKSPACE CANVAS */}
        <section className="ws-canvas">
          <div className="ws-canvas-bar">
            <div className="ws-breadcrumbs">
              <button
                type="button"
                className={`crumb-btn ${!selectedNode ? 'current' : ''}`}
                onClick={() => setSelectedNode(null)}
              >
                All Clients
              </button>
              {breadcrumbs.map((crumb, idx) => (
                <span key={`${crumb.type}-${crumb.id}`} className="crumb-segment">
                  <span className="crumb-sep">/</span>
                  <button
                    type="button"
                    className={`crumb-btn ${idx === breadcrumbs.length - 1 ? 'current' : ''}`}
                    onClick={() => selectNode(crumb.type, crumb.id)}
                  >
                    {crumb.label}
                  </button>
                </span>
              ))}
            </div>

            <div className="ws-controls">
              <select
                aria-label="Filter tasks by status"
                className="filter-select"
                value={taskStatusFilter}
                onChange={(e) => setTaskStatusFilter(e.target.value)}
              >
                <option value="ALL">All Task Statuses</option>
                {TASK_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {formatEnum(s)}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter tasks by priority"
                className="filter-select"
                value={taskPriorityFilter}
                onChange={(e) => setTaskPriorityFilter(e.target.value)}
              >
                <option value="ALL">All Priorities</option>
                {TASK_PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>

              <label className="ws-overdue-toggle">
                <input
                  type="checkbox"
                  checked={overdueOnly}
                  onChange={(e) => setOverdueOnly(e.target.checked)}
                />
                <span>Overdue</span>
              </label>

              <div className="filter-pills" role="group" aria-label="Workspace view mode">
                {[
                  { id: 'boxes', label: 'Boxes' },
                  { id: 'board', label: 'Board' },
                  { id: 'list', label: 'List' },
                ].map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    className={`pill-btn ${viewMode === v.id ? 'active' : ''}`}
                    onClick={() => setViewMode(v.id)}
                  >
                    {v.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {selectedClient && selectedClient.active === false && (
            <div className="alert warning">
              <span>
                This client is currently <strong>Inactive</strong>. New campaigns, projects,
                deliverables, and tasks cannot be added until an Admin reactivates the client.
              </span>
            </div>
          )}

          {loading ? (
            <div className="panel-card empty-state">Loading workspace...</div>
          ) : viewMode === 'boxes' ? (
            <div className="ws-boxes-view">
              {/* CAMPAIGN BOXES (with nested Project Boxes inside or next to them) */}
              {scopedCampaigns.length > 0 && (
                <div className="ws-section">
                  <div className="ws-section-head">
                    <h2>Campaigns ({scopedCampaigns.length})</h2>
                  </div>

                  <div className="ws-campaign-stack">
                    {scopedCampaigns.map((camp) => {
                      const campProjects = scopedProjects.filter(
                        (p) => p.parentNodeId === camp.id
                      );
                      const campDirectDeliverables = scopedDeliverables.filter(
                        (d) => d.parentNodeId === camp.id
                      );
                      const canManageCamp = canManageNode('CAMPAIGN', camp.id);

                      return (
                        <div key={camp.id} className="ws-box campaign-box">
                          <div className="ws-box-head">
                            <div className="ws-box-title-group">
                              <span className="node-tag tag-campaign">CAMPAIGN</span>
                              <span className="parent-chip">{camp.clientName}</span>
                            </div>
                            <span className={`ws-status ${statusTone(camp.status)}`}>
                              {formatEnum(camp.status)}
                            </span>
                          </div>

                          <div className="ws-box-title-row">
                            <button
                              type="button"
                              className="ws-box-title-btn ws-campaign-title"
                              onClick={() => selectNode('CAMPAIGN', camp.id)}
                            >
                              {camp.name}
                            </button>
                            <div className="action-row">
                              {canManageCamp && selectedClient?.active !== false && (
                                <button
                                  type="button"
                                  className="btn-sm"
                                  onClick={() => openCreateModal('PROJECT', camp.id)}
                                >
                                  + Project
                                </button>
                              )}
                              {canManageCamp && selectedClient?.active !== false && (
                                <button
                                  type="button"
                                  className="btn-sm"
                                  onClick={() => openCreateModal('TASK', camp.id)}
                                >
                                  + Task
                                </button>
                              )}
                              <button
                                type="button"
                                className="btn-sm"
                                onClick={() => openDrawer('CAMPAIGN', camp)}
                              >
                                Details
                              </button>
                            </div>
                          </div>

                          <div className="ws-box-meta">
                            <span>Manager: <strong>{camp.managerName}</strong></span>
                            {(camp.startDate || camp.endDate) && (
                              <span>
                                {camp.startDate || '—'} → {camp.endDate || '—'}
                              </span>
                            )}
                          </div>

                          {campDirectDeliverables.length > 0 && (
                            <div className="ws-substrip">
                              <div className="ws-substrip-label">
                                Campaign Deliverables ({campDirectDeliverables.length})
                              </div>
                              <div className="ws-deliv-pills">
                                {campDirectDeliverables.map((d) => (
                                  <button
                                    key={d.id}
                                    type="button"
                                    className="ws-deliv-pill"
                                    onClick={() => openDrawer('DELIVERABLE', d)}
                                  >
                                    <span className={`dot ${statusTone(d.status)}`} />
                                    <span>{d.name}</span>
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}

                          {campProjects.length > 0 ? (
                            <div className="ws-nested-projects-grid">
                              {campProjects.map((proj) => renderProjectBox(proj, null))}
                            </div>
                          ) : (
                            <div className="ws-empty-inline" style={{ marginTop: 12 }}>
                              No projects inside this campaign yet.
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* DIRECT PROJECTS GRID */}
              {directProjectsInView.length > 0 && (
                <div className="ws-section">
                  <div className="ws-section-head">
                    <h2>
                      {selectedNode?.type === 'PROJECT'
                        ? 'Selected Project'
                        : 'Direct Projects'}{' '}
                      ({directProjectsInView.length})
                    </h2>
                  </div>
                  <div className="ws-projects-grid">
                    {directProjectsInView.map((proj) =>
                      renderProjectBox(
                        proj,
                        proj.parentType === 'CLIENT' ? proj.clientName : null
                      )
                    )}
                  </div>
                </div>
              )}

              {/* DELIVERABLES OUTSIDE PROJECT BOXES */}
              {standaloneDeliverablesInView.length > 0 && (
                <div className="ws-section">
                  <div className="ws-section-head">
                    <h2>Deliverables ({standaloneDeliverablesInView.length})</h2>
                  </div>
                  <div className="ws-projects-grid">
                    {standaloneDeliverablesInView.map((deliv) => {
                      const delivTasks = scopedTasks.filter(
                        (t) => t.parentNodeId === deliv.id
                      );
                      const canManageDeliv = canManageNode('DELIVERABLE', deliv.id);
                      const quick = quickTasks[deliv.id] || {
                        title: '',
                        assignedToId: String(assignableEmployees[0]?.employeeId || ''),
                        busy: false,
                      };

                      return (
                        <div key={deliv.id} className="ws-box deliverable-box">
                          <div className="ws-box-head">
                            <span className="node-tag tag-deliverable">DELIVERABLE</span>
                            <span className={`ws-status ${statusTone(deliv.status)}`}>
                              {formatEnum(deliv.status)}
                            </span>
                          </div>
                          <div className="ws-box-title-row">
                            <button
                              type="button"
                              className="ws-box-title-btn"
                              onClick={() => selectNode('DELIVERABLE', deliv.id)}
                            >
                              {deliv.name}
                            </button>
                            <button
                              type="button"
                              className="btn-sm"
                              onClick={() => openDrawer('DELIVERABLE', deliv)}
                            >
                              Details
                            </button>
                          </div>
                          <div className="ws-box-meta">
                            <span>Lead: <strong>{deliv.managerName}</strong></span>
                            {deliv.dueDate && <span>Due: {deliv.dueDate}</span>}
                          </div>

                          <div className="ws-box-tasks">
                            <div className="ws-substrip-label">
                              Tasks ({delivTasks.length})
                            </div>
                            {delivTasks.length === 0 ? (
                              <div className="ws-empty-inline">No tasks yet.</div>
                            ) : (
                              <div className="ws-task-list">
                                {delivTasks.map((t) => (
                                  <div
                                    key={t.id}
                                    className="ws-task-row"
                                    onClick={() => openDrawer('TASK', t)}
                                  >
                                    <span className={`dot ${statusTone(t.status)}`} />
                                    <span className="ws-task-row-title">{t.title}</span>
                                    <span className={`prio-pill prio-${t.priority.toLowerCase()}`}>
                                      {t.priority}
                                    </span>
                                    <span className="ws-task-assignee">{t.assignedToName}</span>
                                  </div>
                                ))}
                              </div>
                            )}

                            {canManageDeliv && assignableEmployees.length > 0 && (
                              <form
                                className="ws-quick-add"
                                onSubmit={(e) => handleQuickTaskAdd(e, deliv.id)}
                              >
                                <input
                                  type="text"
                                  placeholder="+ Add task..."
                                  value={quick.title}
                                  disabled={quick.busy}
                                  onChange={(e) =>
                                    setQuickTasks((prev) => ({
                                      ...prev,
                                      [deliv.id]: { ...quick, title: e.target.value },
                                    }))
                                  }
                                />
                                <select
                                  value={quick.assignedToId}
                                  disabled={quick.busy}
                                  onChange={(e) =>
                                    setQuickTasks((prev) => ({
                                      ...prev,
                                      [deliv.id]: { ...quick, assignedToId: e.target.value },
                                    }))
                                  }
                                >
                                  {assignableEmployees.map((emp) => (
                                    <option key={emp.employeeId} value={emp.employeeId}>
                                      {emp.fullName}
                                    </option>
                                  ))}
                                </select>
                                <button
                                  type="submit"
                                  className="btn-sm"
                                  disabled={quick.busy || !quick.title.trim()}
                                >
                                  Add
                                </button>
                              </form>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* DIRECT TASKS (e.g., tasks directly under a Client or Campaign) */}
              {standaloneTasksInView.length > 0 &&
                selectedNode?.type !== 'DELIVERABLE' && (
                  <div className="ws-section">
                    <div className="ws-section-head">
                      <h2>Tasks ({standaloneTasksInView.length})</h2>
                    </div>
                    <div className="panel-card" style={{ padding: 14 }}>
                      <div className="ws-task-list">
                        {standaloneTasksInView.map((t) => (
                          <div
                            key={t.id}
                            className="ws-task-row"
                            onClick={() => openDrawer('TASK', t)}
                          >
                            <span className={`dot ${statusTone(t.status)}`} />
                            <span className="parent-chip">{t.parentType}</span>
                            <span className="ws-task-row-title">{t.title}</span>
                            {t.overdue && <span className="overdue-pill">Overdue</span>}
                            <span className={`prio-pill prio-${t.priority.toLowerCase()}`}>
                              {t.priority}
                            </span>
                            <span className="ws-task-assignee">{t.assignedToName}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

              {scopedCampaigns.length === 0 &&
                directProjectsInView.length === 0 &&
                standaloneDeliverablesInView.length === 0 &&
                standaloneTasksInView.length === 0 && (
                  <div className="panel-card empty-state">
                    Nothing here yet. Use the <strong>+ Campaign</strong>,{' '}
                    <strong>+ Project</strong>, <strong>+ Deliverable</strong>, or{' '}
                    <strong>+ New Task</strong> buttons above to start organizing work.
                  </div>
                )}
            </div>
          ) : viewMode === 'board' ? (
            /* KANBAN BOARD VIEW */
            <div className="ws-board">
              {TASK_STATUSES.map((colStatus) => {
                const colTasks = scopedTasks.filter((t) => t.status === colStatus);
                return (
                  <div key={colStatus} className="ws-board-col">
                    <div className="ws-board-col-head">
                      <span className={`ws-status ${statusTone(colStatus)}`}>
                        {formatEnum(colStatus)}
                      </span>
                      <span className="col-count">{colTasks.length}</span>
                    </div>
                    <div className="ws-board-cards">
                      {colTasks.length === 0 ? (
                        <div className="ws-empty-inline">No tasks</div>
                      ) : (
                        colTasks.map((t) => (
                          <div
                            key={t.id}
                            className="ws-kanban-card"
                            onClick={() => openDrawer('TASK', t)}
                          >
                            <div className="ws-kanban-top">
                              <span className={`prio-pill prio-${t.priority.toLowerCase()}`}>
                                {t.priority}
                              </span>
                              {t.overdue && <span className="overdue-pill">Overdue</span>}
                            </div>
                            <div className="ws-kanban-title">{t.title}</div>
                            <div className="ws-kanban-meta">
                              <span>{t.assignedToName}</span>
                              {t.dueAt && <span>{t.dueAt.slice(0, 10)}</span>}
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            /* LIST VIEW */
            <div className="panel-card">
              {scopedTasks.length === 0 ? (
                <div className="empty-state">No tasks match your scope and filters.</div>
              ) : (
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Task</th>
                        <th>Parent</th>
                        <th>Assignee</th>
                        <th>Priority</th>
                        <th>Status</th>
                        <th>Due</th>
                      </tr>
                    </thead>
                    <tbody>
                      {scopedTasks.map((t) => (
                        <tr
                          key={t.id}
                          style={{ cursor: 'pointer' }}
                          onClick={() => openDrawer('TASK', t)}
                        >
                          <td>
                            <strong>{t.title}</strong>
                            {t.overdue && (
                              <span className="overdue-pill" style={{ marginLeft: 8 }}>
                                Overdue
                              </span>
                            )}
                          </td>
                          <td>
                            <span className="parent-chip">{t.parentType}</span>
                          </td>
                          <td>{t.assignedToName}</td>
                          <td>
                            <span className={`prio-pill prio-${t.priority.toLowerCase()}`}>
                              {t.priority}
                            </span>
                          </td>
                          <td>
                            <span className={`ws-status ${statusTone(t.status)}`}>
                              {formatEnum(t.status)}
                            </span>
                          </td>
                          <td>{t.dueAt ? t.dueAt.replace('T', ' ').slice(0, 16) : '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      {/* CREATE MODAL (Campaign / Project / Deliverable / Task) */}
      {createModal.open && (
        <div
          className="modal-backdrop"
          onClick={() => !creating && setCreateModal({ ...createModal, open: false })}
        >
          <div className="modal-card modal-wide" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>New {formatEnum(createModal.entityType)}</h3>
              <button
                type="button"
                className="modal-close"
                onClick={() => !creating && setCreateModal({ ...createModal, open: false })}
              >
                ×
              </button>
            </div>

            {createError && <div className="alert error">{createError}</div>}

            <form onSubmit={handleCreateSubmit} className="modal-form">
              <div className="form-group">
                <label htmlFor="createTitle">
                  {createModal.entityType === 'TASK' ? 'Task Title *' : 'Name *'}
                </label>
                <input
                  id="createTitle"
                  type="text"
                  maxLength={255}
                  placeholder={`Enter ${createModal.entityType.toLowerCase()} name`}
                  value={createForm.titleOrName}
                  onChange={(e) =>
                    setCreateForm({ ...createForm, titleOrName: e.target.value })
                  }
                  disabled={creating}
                />
              </div>

              <div className="form-group">
                <label htmlFor="createPerson">
                  {createModal.entityType === 'TASK' ? 'Assign To *' : 'Manager / Lead *'}
                </label>
                <select
                  id="createPerson"
                  value={createForm.assigneeOrManagerId}
                  onChange={(e) =>
                    setCreateForm({ ...createForm, assigneeOrManagerId: e.target.value })
                  }
                  disabled={creating}
                >
                  <option value="">— Select —</option>
                  {(createModal.entityType === 'TASK'
                    ? assignableEmployees
                    : managerCandidates
                  ).map((p) => (
                    <option key={p.employeeId} value={p.employeeId}>
                      {p.fullName} ({p.employeeCode}) — {p.designation}
                    </option>
                  ))}
                </select>
              </div>

              {createModal.entityType === 'TASK' ? (
                <div className="form-grid-2">
                  <div className="form-group">
                    <label htmlFor="createStartAt">Start Date/Time</label>
                    <input
                      id="createStartAt"
                      type="datetime-local"
                      value={createForm.startAt}
                      onChange={(e) =>
                        setCreateForm({ ...createForm, startAt: e.target.value })
                      }
                      disabled={creating}
                    />
                  </div>
                  <div className="form-group">
                    <label htmlFor="createDueAt">Due Date/Time</label>
                    <input
                      id="createDueAt"
                      type="datetime-local"
                      value={createForm.dueAt}
                      onChange={(e) =>
                        setCreateForm({ ...createForm, dueAt: e.target.value })
                      }
                      disabled={creating}
                    />
                  </div>
                  <div className="form-group">
                    <label htmlFor="createPriority">Priority</label>
                    <select
                      id="createPriority"
                      value={createForm.priority}
                      onChange={(e) =>
                        setCreateForm({ ...createForm, priority: e.target.value })
                      }
                      disabled={creating}
                    >
                      {TASK_PRIORITIES.map((p) => (
                        <option key={p} value={p}>
                          {p}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              ) : (
                <div className="form-grid-2">
                  <div className="form-group">
                    <label htmlFor="createStartDate">Start Date</label>
                    <input
                      id="createStartDate"
                      type="date"
                      value={createForm.startDate}
                      onChange={(e) =>
                        setCreateForm({ ...createForm, startDate: e.target.value })
                      }
                      disabled={creating}
                    />
                  </div>
                  <div className="form-group">
                    <label htmlFor="createEndDate">
                      {createModal.entityType === 'DELIVERABLE' ? 'Due Date' : 'End Date'}
                    </label>
                    <input
                      id="createEndDate"
                      type="date"
                      value={createForm.endDate}
                      onChange={(e) =>
                        setCreateForm({ ...createForm, endDate: e.target.value })
                      }
                      disabled={creating}
                    />
                  </div>
                </div>
              )}

              <div className="form-group">
                <label htmlFor="createDesc">Description</label>
                <textarea
                  id="createDesc"
                  rows={3}
                  placeholder="Scope, goals, or instructions"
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
                  onClick={() => setCreateModal({ ...createModal, open: false })}
                >
                  Cancel
                </button>
                <button type="submit" className="btn-primary" disabled={creating}>
                  {creating ? 'Creating...' : `Create ${formatEnum(createModal.entityType)}`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* RIGHT SLIDE-OVER DETAIL DRAWER */}
      {drawer.open && drawer.item && (
        <div
          className="drawer-backdrop"
          onClick={() => !drawerSaving && setDrawer({ open: false, type: null, item: null })}
        >
          <aside className="ws-drawer" onClick={(e) => e.stopPropagation()}>
            <div className="drawer-head">
              <div>
                <span className={`node-tag tag-${drawer.type.toLowerCase()}`}>
                  {drawer.type}
                </span>
                <div className="drawer-client-sub">{drawer.item.clientName}</div>
              </div>
              <button
                type="button"
                className="modal-close"
                onClick={() => !drawerSaving && setDrawer({ open: false, type: null, item: null })}
              >
                ×
              </button>
            </div>

            {drawerError && <div className="alert error">{drawerError}</div>}

            {/* Quick actions bar (Status, Priority, Reassign, Drill Down) */}
            <div className="drawer-controls">
              <div className="form-group">
                <label>Status</label>
                <select
                  value={drawerForm.status}
                  disabled={drawerSaving || !canUpdateDrawerStatus}
                  onChange={(e) => handleDrawerStatusChange(e.target.value)}
                >
                  {(drawer.type === 'TASK'
                    ? TASK_STATUSES
                    : drawer.type === 'DELIVERABLE'
                      ? DELIVERABLE_STATUSES
                      : CAMPAIGN_PROJECT_STATUSES
                  ).map((st) => (
                    <option key={st} value={st}>
                      {formatEnum(st)}
                    </option>
                  ))}
                </select>
              </div>

              {drawer.type === 'TASK' && (
                <div className="form-group">
                  <label>Priority</label>
                  <select
                    value={drawerForm.priority}
                    disabled={drawerSaving || !canEditDrawerItem}
                    onChange={(e) => handleDrawerPriorityChange(e.target.value)}
                  >
                    {TASK_PRIORITIES.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="form-group">
                <label>{drawer.type === 'TASK' ? 'Assignee' : 'Manager / Lead'}</label>
                <select
                  value={drawerForm.assigneeOrManagerId}
                  disabled={drawerSaving || !canEditDrawerItem}
                  onChange={(e) => handleDrawerReassign(e.target.value)}
                >
                  {(drawer.type === 'TASK'
                    ? assignableEmployees
                    : managerCandidates
                  ).map((p) => (
                    <option key={p.employeeId} value={p.employeeId}>
                      {p.fullName}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {drawer.type === 'TASK' &&
              myProfile &&
              drawer.item.assignedToProfileId === myProfile.employeeId &&
              (drawer.item.status === 'NOT_STARTED' ||
                drawer.item.status === 'REVISION_REQUIRED') && (
                <button
                  type="button"
                  className="btn-primary"
                  style={{ width: '100%', marginBottom: 16 }}
                  disabled={drawerSaving}
                  onClick={() => handleStartMyTask(drawer.item)}
                >
                  Start Working on Task
                </button>
              )}

            <form onSubmit={handleDrawerSaveDetails} className="modal-form">
              <div className="form-group">
                <label>{drawer.type === 'TASK' ? 'Title' : 'Name'}</label>
                <input
                  type="text"
                  value={drawerForm.titleOrName}
                  disabled={drawerSaving || !canEditDrawerItem}
                  onChange={(e) =>
                    setDrawerForm({ ...drawerForm, titleOrName: e.target.value })
                  }
                />
              </div>

              {drawer.type === 'TASK' ? (
                <div className="form-grid-2">
                  <div className="form-group">
                    <label>Start Date/Time</label>
                    <input
                      type="datetime-local"
                      value={drawerForm.startAt}
                      disabled={drawerSaving || !canEditDrawerItem}
                      onChange={(e) =>
                        setDrawerForm({ ...drawerForm, startAt: e.target.value })
                      }
                    />
                  </div>
                  <div className="form-group">
                    <label>Due Date/Time</label>
                    <input
                      type="datetime-local"
                      value={drawerForm.dueAt}
                      disabled={drawerSaving || !canEditDrawerItem}
                      onChange={(e) =>
                        setDrawerForm({ ...drawerForm, dueAt: e.target.value })
                      }
                    />
                  </div>
                </div>
              ) : (
                <div className="form-grid-2">
                  <div className="form-group">
                    <label>Start Date</label>
                    <input
                      type="date"
                      value={drawerForm.startDate}
                      disabled={drawerSaving || !canEditDrawerItem}
                      onChange={(e) =>
                        setDrawerForm({ ...drawerForm, startDate: e.target.value })
                      }
                    />
                  </div>
                  <div className="form-group">
                    <label>{drawer.type === 'DELIVERABLE' ? 'Due Date' : 'End Date'}</label>
                    <input
                      type="date"
                      value={drawerForm.endDate}
                      disabled={drawerSaving || !canEditDrawerItem}
                      onChange={(e) =>
                        setDrawerForm({ ...drawerForm, endDate: e.target.value })
                      }
                    />
                  </div>
                </div>
              )}

              <div className="form-group">
                <label>Description</label>
                <textarea
                  rows={4}
                  value={drawerForm.description}
                  disabled={drawerSaving || !canEditDrawerItem}
                  onChange={(e) =>
                    setDrawerForm({ ...drawerForm, description: e.target.value })
                  }
                />
              </div>

              <div className="drawer-meta-footer">
                <span>Created by @{drawer.item.createdByUsername}</span>
                {drawer.type !== 'TASK' && (
                  <button
                    type="button"
                    className="link-btn"
                    onClick={() => {
                      selectNode(drawer.type, drawer.item.id);
                      setDrawer({ open: false, type: null, item: null });
                    }}
                  >
                    Open in Workspace →
                  </button>
                )}
              </div>

              {canEditDrawerItem && (
                <div className="modal-actions">
                  <button type="submit" className="btn-primary" disabled={drawerSaving}>
                    {drawerSaving ? 'Saving...' : 'Save Changes'}
                  </button>
                </div>
              )}
            </form>
          </aside>
        </div>
      )}
    </AdminLayout>
  );
}