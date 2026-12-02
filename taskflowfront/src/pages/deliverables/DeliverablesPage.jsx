import { useCallback, useEffect, useMemo, useState } from 'react';
import AdminLayout from '../../components/AdminLayout';
import NodeResourcesPanel from '../../components/NodeResourcesPanel';
import { useAuth } from '../../context/AuthContext';
import { campaignService } from '../../services/campaignService';
import { clientService } from '../../services/clientService';
import { deliverableService } from '../../services/deliverableService';
import { employeeService } from '../../services/employeeService';
import { projectService } from '../../services/projectService';
import { taskService } from '../../services/taskService';
import {
  buildManagerCandidates,
  DELIVERABLE_STATUSES,
  formatEnum,
  formatOptionWithRole,
  statusTone,
} from '../../utils/hierarchyHelpers';
import '../tasks/TasksPage.css';

export default function DeliverablesPage({ portal = 'admin' }) {
  const { user } = useAuth();
  const isAdmin = portal === 'admin' || user?.roles?.includes('ROLE_ADMIN');
  const isManagerRole = user?.roles?.includes('ROLE_MANAGER');
  const isLeadRole = user?.roles?.includes('ROLE_TEAM_LEAD');
  const isLeadOnly = isLeadRole && !isAdmin && !isManagerRole;
  const isEmployeePortal = portal === 'employee';
  const canCreateScope = !isEmployeePortal && (isAdmin || isManagerRole || isLeadRole);

  const [deliverables, setDeliverables] = useState([]);
  const [clients, setClients] = useState([]);
  const [campaigns, setCampaigns] = useState([]);
  const [projects, setProjects] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [managerCandidates, setManagerCandidates] = useState([]);
  const [myProfile, setMyProfile] = useState(null);

  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState('');
  const [banner, setBanner] = useState('');

  // Filters
  const [search, setSearch] = useState('');
  const [clientFilter, setClientFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [managerFilter, setManagerFilter] = useState('ALL');

  // Create Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState({
    parentNodeId: '',
    name: '',
    description: '',
    startDate: '',
    dueDate: '',
    managerId: '',
  });
  const [createError, setCreateError] = useState('');
  const [creating, setCreating] = useState(false);

  // Slide-Over Drawer
  const [drawer, setDrawer] = useState({ open: false, deliverable: null, tab: 'overview' });
  const [drawerForm, setDrawerForm] = useState({
    name: '',
    description: '',
    startDate: '',
    dueDate: '',
    status: '',
    managerId: '',
  });
  const [drawerError, setDrawerError] = useState('');
  const [drawerSaving, setDrawerSaving] = useState(false);

  const loadData = useCallback(async () => {
    setPageError('');
    try {
      const canFetchClients = isAdmin || isManagerRole;
      const canFetchLeads = !isEmployeePortal;

      const [delivList, campList, projList, taskList, profile, clList, leadsList, mgrList] =
        await Promise.all([
          deliverableService.getAll().catch(() => []),
          campaignService.getAll().catch(() => []),
          projectService.getAll().catch(() => []),
          (isEmployeePortal ? taskService.getMyTasks() : taskService.getAll()).catch(() => []),
          employeeService.getMyProfile().catch(() => null),
          canFetchClients ? clientService.getAll().catch(() => []) : Promise.resolve([]),
          canFetchLeads
            ? employeeService.getAssignableLeads().catch(() => [])
            : Promise.resolve([]),
          canFetchClients ? clientService.getManagers().catch(() => []) : Promise.resolve([]),
        ]);

      setDeliverables(delivList);
      setCampaigns(campList);
      setProjects(projList);
      setTasks(taskList);
      setMyProfile(profile);
      setClients(clList);
      setManagerCandidates(buildManagerCandidates(leadsList, mgrList, profile));
    } catch (err) {
      setPageError(err.message || 'Failed to load deliverables');
    } finally {
      setLoading(false);
    }
  }, [isAdmin, isManagerRole, isEmployeePortal]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const clientById = useMemo(() => new Map(clients.map((c) => [c.id, c])), [clients]);
  const campaignById = useMemo(() => new Map(campaigns.map((c) => [c.id, c])), [campaigns]);
  const projectById = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);

  const canManageNodeBranch = useCallback(
    (nodeType, nodeId) => {
      if (isEmployeePortal) return false;
      if (isAdmin) return true;
      if (!myProfile) return false;
      const pid = myProfile.employeeId;

      if (nodeType === 'CLIENT') {
        return clientById.get(nodeId)?.managerProfileId === pid;
      }
      if (nodeType === 'CAMPAIGN') {
        const c = campaignById.get(nodeId);
        if (!c) return false;
        return c.managerProfileId === pid || canManageNodeBranch('CLIENT', c.clientId);
      }
      if (nodeType === 'PROJECT') {
        const p = projectById.get(nodeId);
        if (!p) return false;
        return (
          p.managerProfileId === pid || canManageNodeBranch(p.parentType, p.parentNodeId)
        );
      }
      return false;
    },
    [isEmployeePortal, isAdmin, myProfile, clientById, campaignById, projectById]
  );

  // Parent options allowed for creating deliverables (Client, Campaign, or Project in user's branch)
  const parentOptions = useMemo(() => {
    if (!canCreateScope) return [];
    const activeClientIds = new Set(clients.filter((c) => c.active).map((c) => c.id));
    const isClientActive = (cid) => activeClientIds.size === 0 || activeClientIds.has(cid);

    return [
      ...clients
        .filter((c) => c.active && canManageNodeBranch('CLIENT', c.id))
        .map((c) => ({ id: c.id, label: `[Client] ${c.clientName}` })),
      ...campaigns
        .filter((c) => isClientActive(c.clientId) && canManageNodeBranch('CAMPAIGN', c.id))
        .map((c) => ({ id: c.id, label: `[Campaign] ${c.clientName} → ${c.name}` })),
      ...projects
        .filter((p) => isClientActive(p.clientId) && canManageNodeBranch('PROJECT', p.id))
        .map((p) => ({ id: p.id, label: `[Project] ${p.clientName} → ${p.name}` })),
    ];
  }, [canCreateScope, clients, campaigns, projects, canManageNodeBranch]);

  const getParentName = useCallback(
    (deliv) => {
      if (deliv.parentType === 'PROJECT') {
        return projectById.get(deliv.parentNodeId)?.name || `Project #${deliv.parentNodeId}`;
      }
      if (deliv.parentType === 'CAMPAIGN') {
        return campaignById.get(deliv.parentNodeId)?.name || `Campaign #${deliv.parentNodeId}`;
      }
      return deliv.clientName;
    },
    [projectById, campaignById]
  );

  const uniqueClientsInList = useMemo(() => {
    const map = new Map();
    for (const d of deliverables) map.set(d.clientId, d.clientName);
    return Array.from(map.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [deliverables]);

  const uniqueManagersInList = useMemo(() => {
    const map = new Map();
    for (const d of deliverables) map.set(d.managerProfileId, d.managerName);
    return Array.from(map.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [deliverables]);

  const taskCountByDeliverable = useMemo(() => {
    const map = new Map();
    for (const t of tasks) {
      if (t.parentType === 'DELIVERABLE') {
        map.set(t.parentNodeId, (map.get(t.parentNodeId) || 0) + 1);
      }
    }
    return map;
  }, [tasks]);

  const filteredDeliverables = useMemo(() => {
    const q = search.trim().toLowerCase();
    return deliverables.filter((d) => {
      if (clientFilter !== 'ALL' && d.clientId !== Number(clientFilter)) return false;
      if (statusFilter !== 'ALL' && d.status !== statusFilter) return false;
      if (managerFilter !== 'ALL' && d.managerProfileId !== Number(managerFilter)) return false;
      if (!q) return true;
      return (
        d.name.toLowerCase().includes(q) ||
        (d.clientName || '').toLowerCase().includes(q) ||
        (d.managerName || '').toLowerCase().includes(q) ||
        (getParentName(d) || '').toLowerCase().includes(q) ||
        (d.description || '').toLowerCase().includes(q)
      );
    });
  }, [deliverables, search, clientFilter, statusFilter, managerFilter, getParentName]);

  const stats = useMemo(() => {
    const total = filteredDeliverables.length;
    const inProgress = filteredDeliverables.filter((d) => d.status === 'IN_PROGRESS').length;
    const inReview = filteredDeliverables.filter((d) => d.status === 'IN_REVIEW').length;
    const completed = filteredDeliverables.filter((d) => d.status === 'COMPLETED').length;
    return { total, inProgress, inReview, completed };
  }, [filteredDeliverables]);

  const selectedCanEditDetails = Boolean(
    drawer.deliverable &&
      !isEmployeePortal &&
      (canManageNodeBranch(
        drawer.deliverable.parentType,
        drawer.deliverable.parentNodeId
      ) ||
        drawer.deliverable.createdByUserId === user?.id)
  );

  const selectedCanUpdateStatus = Boolean(
    drawer.deliverable &&
      !isEmployeePortal &&
      (selectedCanEditDetails ||
        (myProfile && drawer.deliverable.managerProfileId === myProfile.employeeId))
  );

  const drawerTasks = useMemo(() => {
    if (!drawer.deliverable) return [];
    return tasks.filter(
      (t) => t.parentType === 'DELIVERABLE' && t.parentNodeId === drawer.deliverable.id
    );
  }, [tasks, drawer.deliverable]);

  const openCreateModal = () => {
    const defaultManagerId = isLeadOnly
      ? myProfile?.employeeId
        ? String(myProfile.employeeId)
        : ''
      : managerCandidates[0]?.employeeId
        ? String(managerCandidates[0].employeeId)
        : '';

    setCreateForm({
      parentNodeId: parentOptions[0]?.id ? String(parentOptions[0].id) : '',
      name: '',
      description: '',
      startDate: '',
      dueDate: '',
      managerId: defaultManagerId,
    });
    setCreateError('');
    setCreateOpen(true);
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    setCreateError('');
    if (!createForm.parentNodeId) {
      setCreateError('Please select a Client, Campaign, or Project');
      return;
    }
    if (!createForm.name.trim()) {
      setCreateError('Deliverable name is required');
      return;
    }
    const effectiveManagerId = isLeadOnly
      ? myProfile?.employeeId
      : Number(createForm.managerId);
    if (!effectiveManagerId) {
      setCreateError('Please assign a Deliverable Lead (Manager / Team Lead)');
      return;
    }

    setCreating(true);
    try {
      const created = await deliverableService.create({
        parentNodeId: Number(createForm.parentNodeId),
        name: createForm.name.trim(),
        description: createForm.description.trim() || null,
        startDate: createForm.startDate || null,
        dueDate: createForm.dueDate || null,
        managerId: effectiveManagerId,
      });
      setBanner(`Deliverable "${created.name}" created.`);
      setCreateOpen(false);
      await loadData();
    } catch (err) {
      setCreateError(err.message || 'Failed to create deliverable');
    } finally {
      setCreating(false);
    }
  };

  const openDrawer = (deliv) => {
    setDrawerError('');
    setDrawer({ open: true, deliverable: deliv, tab: 'overview' });
    setDrawerForm({
      name: deliv.name,
      description: deliv.description || '',
      startDate: deliv.startDate || '',
      dueDate: deliv.dueDate || '',
      status: deliv.status,
      managerId: String(deliv.managerProfileId),
    });
  };

  const handleSaveDetails = async (e) => {
    e.preventDefault();
    setDrawerError('');
    if (!drawerForm.name.trim()) {
      setDrawerError('Deliverable name is required');
      return;
    }
    setDrawerSaving(true);
    try {
      const updated = await deliverableService.update(drawer.deliverable.id, {
        name: drawerForm.name.trim(),
        description: drawerForm.description.trim() || null,
        startDate: drawerForm.startDate || null,
        dueDate: drawerForm.dueDate || null,
      });
      setDrawer((prev) => ({ ...prev, deliverable: updated }));
      setBanner(`Updated "${updated.name}".`);
      await loadData();
    } catch (err) {
      setDrawerError(err.message || 'Failed to update deliverable');
    } finally {
      setDrawerSaving(false);
    }
  };

  const handleStatusChange = async (nextStatus) => {
    setDrawerError('');
    setDrawerSaving(true);
    try {
      const updated = await deliverableService.updateStatus(
        drawer.deliverable.id,
        nextStatus
      );
      setDrawerForm((prev) => ({ ...prev, status: updated.status }));
      setDrawer((prev) => ({ ...prev, deliverable: updated }));
      await loadData();
    } catch (err) {
      setDrawerError(err.message || 'Could not update status');
    } finally {
      setDrawerSaving(false);
    }
  };

  const handleReassignManager = async (nextManagerId) => {
    setDrawerError('');
    setDrawerSaving(true);
    try {
      const updated = await deliverableService.reassignManager(
        drawer.deliverable.id,
        Number(nextManagerId)
      );
      setDrawerForm((prev) => ({ ...prev, managerId: String(updated.managerProfileId) }));
      setDrawer((prev) => ({ ...prev, deliverable: updated }));
      setBanner(`Assigned "${updated.name}" to ${updated.managerName}.`);
      await loadData();
    } catch (err) {
      setDrawerError(err.message || 'Could not reassign deliverable lead');
    } finally {
      setDrawerSaving(false);
    }
  };

  const subtitle = isAdmin
    ? 'Manage all deliverables across clients, campaigns, and projects'
    : isManagerRole
      ? 'Deliverables within your client, campaign, and project branches'
      : isLeadRole
        ? 'Deliverables in your campaign/project branches and deliverables you lead'
        : 'Read-only view of deliverables containing your assigned tasks';

  return (
    <AdminLayout
      portal={portal}
      title="Deliverables"
      subtitle={subtitle}
      actions={
        canCreateScope && (
          <button
            type="button"
            className="btn-primary"
            disabled={parentOptions.length === 0}
            title={
              parentOptions.length === 0
                ? 'You must manage an active Client, Campaign, or Project to create deliverables'
                : ''
            }
            onClick={openCreateModal}
          >
            + New Deliverable
          </button>
        )
      }
    >
      <div className="kpi-grid">
        <div className="kpi-card">
          <span className="kpi-label">Visible Deliverables</span>
          <strong className="kpi-value">{stats.total}</strong>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">In Progress</span>
          <strong className="kpi-value">{stats.inProgress}</strong>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">In Review</span>
          <strong className="kpi-value">{stats.inReview}</strong>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Completed</span>
          <strong className="kpi-value text-green">{stats.completed}</strong>
        </div>
      </div>

      {canCreateScope && !loading && parentOptions.length === 0 && (
        <div className="alert warning" role="status">
          <span>
            {isAdmin
              ? 'No active Clients, Campaigns, or Projects exist yet. Create an active Client/Project first.'
              : isLeadRole
                ? 'You are not currently assigned as lead of any active Campaign or Project. Ask an Admin or Client Manager to assign you to a Campaign or Project before creating deliverables.'
                : 'You are not currently assigned as manager of any active Client, Campaign, or Project. Create a Client in Clients or ask an Admin to assign you to a branch before creating deliverables.'}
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

      <div className="panel-card">
        <div className="toolbar emp-toolbar">
          <input
            type="search"
            className="search-input"
            placeholder="Search deliverable name, parent, client, or lead..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />

          <div className="emp-filters">
            <select
              aria-label="Filter by client"
              className="filter-select"
              value={clientFilter}
              onChange={(e) => setClientFilter(e.target.value)}
            >
              <option value="ALL">All Clients</option>
              {uniqueClientsInList.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by status"
              className="filter-select"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="ALL">All Statuses</option>
              {DELIVERABLE_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {formatEnum(s)}
                </option>
              ))}
            </select>

            {!isEmployeePortal && (
              <select
                aria-label="Filter by lead"
                className="filter-select"
                value={managerFilter}
                onChange={(e) => setManagerFilter(e.target.value)}
              >
                <option value="ALL">All Leads</option>
                {uniqueManagersInList.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        {loading ? (
          <div className="empty-state">Loading deliverables...</div>
        ) : filteredDeliverables.length === 0 ? (
          <div className="empty-state">No deliverables match your filters.</div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Deliverable</th>
                  <th>Parent</th>
                  <th>Lead</th>
                  <th>Status</th>
                  <th>Start / Due</th>
                  <th>Tasks</th>
                  <th className="col-actions">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredDeliverables.map((d) => (
                  <tr key={d.id}>
                    <td>
                      <strong>{d.name}</strong>
                      <div className="emp-secondary">{d.clientName}</div>
                    </td>
                    <td>
                      <span className="parent-chip">{d.parentType}</span>{' '}
                      <span className="emp-secondary">{getParentName(d)}</span>
                    </td>
                    <td>
                      <div>{d.managerName}</div>
                      <div className="emp-secondary">by @{d.createdByUsername}</div>
                    </td>
                    <td>
                      <span className={`ws-status ${statusTone(d.status)}`}>
                        {formatEnum(d.status)}
                      </span>
                    </td>
                    <td>
                      <div className="emp-secondary">Start: {d.startDate || '—'}</div>
                      <div className="emp-secondary">Due: {d.dueDate || '—'}</div>
                    </td>
                    <td>
                      <span className="emp-secondary">
                        {taskCountByDeliverable.get(d.id) || 0} tasks
                      </span>
                    </td>
                    <td className="col-actions">
                      <button
                        type="button"
                        className="btn-sm"
                        onClick={() => openDrawer(d)}
                      >
                        {isEmployeePortal ? 'View' : 'Open'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* CREATE DELIVERABLE MODAL */}
      {createOpen && (
        <div
          className="modal-backdrop"
          onClick={() => !creating && setCreateOpen(false)}
        >
          <div className="modal-card modal-wide" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>Create Deliverable</h3>
              <button
                type="button"
                className="modal-close"
                onClick={() => !creating && setCreateOpen(false)}
              >
                ×
              </button>
            </div>

            {createError && <div className="alert error">{createError}</div>}

            <form onSubmit={handleCreate} className="modal-form">
              <div className="form-group">
                <label htmlFor="delivParent">Parent (Client / Campaign / Project) *</label>
                <select
                  id="delivParent"
                  value={createForm.parentNodeId}
                  onChange={(e) =>
                    setCreateForm({ ...createForm, parentNodeId: e.target.value })
                  }
                  disabled={creating}
                >
                  <option value="">— Select Parent —</option>
                  {parentOptions.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-grid-2">
                <div className="form-group">
                  <label htmlFor="delivName">Deliverable Name *</label>
                  <input
                    id="delivName"
                    type="text"
                    maxLength={255}
                    placeholder="e.g. Hero Video Package"
                    value={createForm.name}
                    onChange={(e) =>
                      setCreateForm({ ...createForm, name: e.target.value })
                    }
                    disabled={creating}
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="delivManager">
                    {isLeadOnly
                      ? 'Assigned To (Auto-assigned to you)'
                      : 'Assign To (Manager / Team Lead) *'}
                  </label>
                  {isLeadOnly ? (
                    <input
                      id="delivManager"
                      type="text"
                      readOnly
                      disabled
                      value={formatOptionWithRole(myProfile, {
                        includeCode: true,
                        fallbackRole: 'ROLE_TEAM_LEAD',
                      })}
                    />
                  ) : (
                    <select
                      id="delivManager"
                      value={createForm.managerId}
                      onChange={(e) =>
                        setCreateForm({ ...createForm, managerId: e.target.value })
                      }
                      disabled={creating}
                    >
                      <option value="">— Select Manager or Team Lead —</option>
                      {managerCandidates.map((m) => (
                        <option key={m.employeeId} value={m.employeeId}>
                          {formatOptionWithRole(m, { includeCode: true })}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <div className="form-group">
                  <label htmlFor="delivStart">Start Date</label>
                  <input
                    id="delivStart"
                    type="date"
                    value={createForm.startDate}
                    onChange={(e) =>
                      setCreateForm({ ...createForm, startDate: e.target.value })
                    }
                    disabled={creating}
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="delivDue">Due Date</label>
                  <input
                    id="delivDue"
                    type="date"
                    value={createForm.dueDate}
                    onChange={(e) =>
                      setCreateForm({ ...createForm, dueDate: e.target.value })
                    }
                    disabled={creating}
                  />
                </div>
              </div>

              <div className="form-group">
                <label htmlFor="delivDesc">Description</label>
                <textarea
                  id="delivDesc"
                  rows={3}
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
                  {creating ? 'Creating...' : 'Create Deliverable'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* SLIDE-OVER DRAWER */}
      {drawer.open && drawer.deliverable && (
        <div
          className="drawer-backdrop"
          onClick={() =>
            !drawerSaving && setDrawer({ open: false, deliverable: null, tab: 'overview' })
          }
        >
          <aside className="ws-drawer" onClick={(e) => e.stopPropagation()}>
            <div className="drawer-head">
              <div>
                <span className="node-tag tag-deliverable">DELIVERABLE</span>
                <div className="drawer-client-sub">
                  {drawer.deliverable.clientName} · {drawer.deliverable.parentType}:{' '}
                  {getParentName(drawer.deliverable)}
                </div>
              </div>
              <button
                type="button"
                className="modal-close"
                onClick={() =>
                  !drawerSaving &&
                  setDrawer({ open: false, deliverable: null, tab: 'overview' })
                }
              >
                ×
              </button>
            </div>

            {drawerError && <div className="alert error">{drawerError}</div>}

            <div className="drawer-tabs">
              {[
                { id: 'overview', label: 'Details' },
                { id: 'tasks', label: `Tasks (${drawerTasks.length})` },
                { id: 'resources', label: 'Resources' },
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
                      disabled={drawerSaving || !selectedCanUpdateStatus}
                      onChange={(e) => handleStatusChange(e.target.value)}
                    >
                      {DELIVERABLE_STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {formatEnum(s)}
                        </option>
                      ))}
                    </select>
                  </div>

                  {!isEmployeePortal && (
                    <div className="form-group">
                      <label>Assigned To (Deliverable Lead)</label>
                      <select
                        value={drawerForm.managerId}
                        disabled={drawerSaving || !selectedCanEditDetails}
                        onChange={(e) => handleReassignManager(e.target.value)}
                      >
                        {!managerCandidates.some(
                          (m) => m.employeeId === drawer.deliverable.managerProfileId
                        ) && (
                          <option value={drawer.deliverable.managerProfileId}>
                            {drawer.deliverable.managerName} (Current)
                          </option>
                        )}
                        {managerCandidates.map((m) => (
                          <option key={m.employeeId} value={m.employeeId}>
                            {formatOptionWithRole(m, { includeDesignation: false })}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                <form onSubmit={handleSaveDetails} className="modal-form">
                  <div className="form-group">
                    <label>Deliverable Name</label>
                    <input
                      type="text"
                      value={drawerForm.name}
                      disabled={drawerSaving || !selectedCanEditDetails}
                      onChange={(e) =>
                        setDrawerForm({ ...drawerForm, name: e.target.value })
                      }
                    />
                  </div>

                  <div className="form-grid-2">
                    <div className="form-group">
                      <label>Start Date</label>
                      <input
                        type="date"
                        value={drawerForm.startDate}
                        disabled={drawerSaving || !selectedCanEditDetails}
                        onChange={(e) =>
                          setDrawerForm({ ...drawerForm, startDate: e.target.value })
                        }
                      />
                    </div>
                    <div className="form-group">
                      <label>Due Date</label>
                      <input
                        type="date"
                        value={drawerForm.dueDate}
                        disabled={drawerSaving || !selectedCanEditDetails}
                        onChange={(e) =>
                          setDrawerForm({ ...drawerForm, dueDate: e.target.value })
                        }
                      />
                    </div>
                  </div>

                  <div className="form-group">
                    <label>Description</label>
                    <textarea
                      rows={4}
                      value={drawerForm.description}
                      disabled={drawerSaving || !selectedCanEditDetails}
                      onChange={(e) =>
                        setDrawerForm({ ...drawerForm, description: e.target.value })
                      }
                    />
                  </div>

                  {selectedCanEditDetails && (
                    <div className="modal-actions">
                      <button type="submit" className="btn-primary" disabled={drawerSaving}>
                        {drawerSaving ? 'Saving...' : 'Save Changes'}
                      </button>
                    </div>
                  )}
                </form>
              </>
            )}

            {drawer.tab === 'tasks' && (
              <div className="drawer-section">
                <h4 style={{ margin: 0 }}>Tasks under this Deliverable ({drawerTasks.length})</h4>
                {drawerTasks.length === 0 ? (
                  <div className="empty-state">No visible tasks under this deliverable.</div>
                ) : (
                  <div className="resource-list">
                    {drawerTasks.map((t) => (
                      <div key={t.id} className="resource-card">
                        <div className="resource-card-top">
                          <strong>{t.title}</strong>
                          <span className={`ws-status ${statusTone(t.status)}`}>
                            {formatEnum(t.status)}
                          </span>
                        </div>
                        <div className="emp-secondary">
                          Assigned to {t.assignedToName} · Priority: {t.priority}
                          {t.locked ? ' · Locked' : ''}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {drawer.tab === 'resources' && (
              <NodeResourcesPanel
                nodeId={drawer.deliverable.id}
                canManage={selectedCanUpdateStatus}
                onError={setDrawerError}
              />
            )}
          </aside>
        </div>
      )}
    </AdminLayout>
  );
}