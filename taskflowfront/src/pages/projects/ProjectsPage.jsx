import { useCallback, useEffect, useMemo, useState } from 'react';
import AdminLayout from '../../components/AdminLayout';
import NodeResourcesPanel from '../../components/NodeResourcesPanel';
import StitchIcon from '../../components/StitchIcon';
import { useAuth } from '../../context/AuthContext';
import { campaignService } from '../../services/campaignService';
import { clientService } from '../../services/clientService';
import { deliverableService } from '../../services/deliverableService';
import { employeeService } from '../../services/employeeService';
import { projectService } from '../../services/projectService';
import { taskService } from '../../services/taskService';
import {
  buildManagerCandidates,
  CAMPAIGN_PROJECT_STATUSES,
  formatEnum,
  formatOptionWithRole,
  statusTone,
} from '../../utils/hierarchyHelpers';
import '../tasks/TasksPage.css';

export default function ProjectsPage({ portal = 'admin' }) {
  const { user } = useAuth();
  const isAdmin = portal === 'admin' || user?.roles?.includes('ROLE_ADMIN');
  const isManagerRole = user?.roles?.includes('ROLE_MANAGER');
  const isLeadRole = user?.roles?.includes('ROLE_TEAM_LEAD');
  const isLeadOnly = isLeadRole && !isAdmin && !isManagerRole;
  const isEmployeePortal = portal === 'employee';
  const canCreateScope = !isEmployeePortal && (isAdmin || isManagerRole || isLeadRole);

  const [projects, setProjects] = useState([]);
  const [clients, setClients] = useState([]);
  const [campaigns, setCampaigns] = useState([]);
  const [deliverables, setDeliverables] = useState([]);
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
  const [parentTypeFilter, setParentTypeFilter] = useState('ALL');
  const [managerFilter, setManagerFilter] = useState('ALL');

  // Create Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState({
    parentNodeId: '',
    name: '',
    description: '',
    startDate: '',
    endDate: '',
    managerId: '',
  });
  const [createError, setCreateError] = useState('');
  const [creating, setCreating] = useState(false);

  // Slide-Over Drawer
  const [drawer, setDrawer] = useState({ open: false, project: null, tab: 'overview' });
  const [drawerForm, setDrawerForm] = useState({
    name: '',
    description: '',
    startDate: '',
    endDate: '',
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

      const [projList, campList, delivList, taskList, profile, clList, leadsList, mgrList] =
        await Promise.all([
          projectService.getAll().catch(() => []),
          campaignService.getAll().catch(() => []),
          deliverableService.getAll().catch(() => []),
          (isEmployeePortal ? taskService.getMyTasks() : taskService.getAll()).catch(() => []),
          employeeService.getMyProfile().catch(() => null),
          canFetchClients ? clientService.getAll().catch(() => []) : Promise.resolve([]),
          canFetchLeads
            ? employeeService.getAssignableLeads().catch(() => [])
            : Promise.resolve([]),
          canFetchClients ? clientService.getManagers().catch(() => []) : Promise.resolve([]),
        ]);

      setProjects(projList);
      setCampaigns(campList);
      setDeliverables(delivList);
      setTasks(taskList);
      setMyProfile(profile);
      setClients(clList);
      setManagerCandidates(buildManagerCandidates(leadsList, mgrList, profile));
    } catch (err) {
      setPageError(err.message || 'Failed to load projects');
    } finally {
      setLoading(false);
    }
  }, [isAdmin, isManagerRole, isEmployeePortal]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const clientById = useMemo(() => new Map(clients.map((c) => [c.id, c])), [clients]);
  const campaignById = useMemo(() => new Map(campaigns.map((c) => [c.id, c])), [campaigns]);

  const parentOptions = useMemo(() => {
    if (!canCreateScope) return [];
    const pid = myProfile?.employeeId;
    const activeClientIds = new Set(clients.filter((c) => c.active).map((c) => c.id));
    const managedClientIds = new Set(
      clients.filter((c) => c.active && (isAdmin || c.managerProfileId === pid)).map((c) => c.id)
    );
    const isClientActive = (cid) => activeClientIds.size === 0 || activeClientIds.has(cid);

    return [
      ...clients
        .filter((c) => c.active && (isAdmin || c.managerProfileId === pid))
        .map((c) => ({ id: c.id, label: `[Client] ${c.clientName}` })),
      ...campaigns
        .filter(
          (c) =>
            isClientActive(c.clientId) &&
            (isAdmin || c.managerProfileId === pid || managedClientIds.has(c.clientId))
        )
        .map((c) => ({ id: c.id, label: `[Campaign] ${c.clientName} → ${c.name}` })),
    ];
  }, [canCreateScope, clients, campaigns, isAdmin, myProfile]);

  const getParentName = useCallback(
    (proj) => {
      if (proj.parentType === 'CAMPAIGN') {
        return campaignById.get(proj.parentNodeId)?.name || `Campaign #${proj.parentNodeId}`;
      }
      return proj.clientName;
    },
    [campaignById]
  );

  const projectProgressMap = useMemo(() => {
    const map = new Map();
    for (const p of projects) {
      const linkedDelivs = deliverables.filter(
        (d) => d.parentType === 'PROJECT' && d.parentNodeId === p.id
      );
      const completedDelivs = linkedDelivs.filter((d) => d.status === 'COMPLETED').length;
      const pct =
        p.status === 'COMPLETED'
          ? 100
          : linkedDelivs.length > 0
            ? Math.round((completedDelivs / linkedDelivs.length) * 100)
            : p.status === 'ACTIVE'
              ? 55
              : 10;
      map.set(p.id, { delivCount: linkedDelivs.length, pct });
    }
    return map;
  }, [projects, deliverables]);

  const uniqueClientsInList = useMemo(() => {
    const map = new Map();
    for (const p of projects) map.set(p.clientId, p.clientName);
    return Array.from(map.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [projects]);

  const uniqueManagersInList = useMemo(() => {
    const map = new Map();
    for (const p of projects) map.set(p.managerProfileId, p.managerName);
    return Array.from(map.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [projects]);

  const filteredProjects = useMemo(() => {
    const q = search.trim().toLowerCase();
    return projects.filter((p) => {
      if (clientFilter !== 'ALL' && p.clientId !== Number(clientFilter)) return false;
      if (statusFilter !== 'ALL' && p.status !== statusFilter) return false;
      if (parentTypeFilter !== 'ALL' && p.parentType !== parentTypeFilter) return false;
      if (managerFilter !== 'ALL' && p.managerProfileId !== Number(managerFilter)) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.clientName || '').toLowerCase().includes(q) ||
        (p.managerName || '').toLowerCase().includes(q) ||
        (getParentName(p) || '').toLowerCase().includes(q) ||
        (p.description || '').toLowerCase().includes(q)
      );
    });
  }, [projects, search, clientFilter, statusFilter, parentTypeFilter, managerFilter, getParentName]);

  const counts = useMemo(() => {
    return {
      total: projects.length,
      active: projects.filter((p) => p.status === 'ACTIVE').length,
      planned: projects.filter((p) => p.status === 'PLANNED').length,
      completed: projects.filter((p) => p.status === 'COMPLETED').length,
    };
  }, [projects]);

  const canManageProjectParentBranch = useCallback(
    (proj) => {
      if (!proj || isEmployeePortal) return false;
      if (isAdmin) return true;
      if (!myProfile) return false;
      const pid = myProfile.employeeId;
      if (clientById.get(proj.clientId)?.managerProfileId === pid) return true;
      if (
        proj.parentType === 'CAMPAIGN' &&
        campaignById.get(proj.parentNodeId)?.managerProfileId === pid
      ) {
        return true;
      }
      return false;
    },
    [isEmployeePortal, isAdmin, myProfile, clientById, campaignById]
  );

  const canManageProjectNode = useCallback(
    (proj) => {
      if (!proj || isEmployeePortal) return false;
      if (canManageProjectParentBranch(proj)) return true;
      if ((isManagerRole || isLeadRole) && myProfile) {
        return proj.managerProfileId === myProfile.employeeId;
      }
      return false;
    },
    [isEmployeePortal, canManageProjectParentBranch, isManagerRole, isLeadRole, myProfile]
  );

  const selectedCanEditDetails = Boolean(
    drawer.project &&
      !isEmployeePortal &&
      (canManageProjectParentBranch(drawer.project) ||
        drawer.project.createdByUserId === user?.id)
  );
  const selectedCanUpdateStatus = Boolean(
    selectedCanEditDetails || canManageProjectNode(drawer.project)
  );

  const drawerDeliverables = useMemo(() => {
    if (!drawer.project) return [];
    return deliverables.filter(
      (d) => d.parentType === 'PROJECT' && d.parentNodeId === drawer.project.id
    );
  }, [deliverables, drawer.project]);

  const drawerDirectTasks = useMemo(() => {
    if (!drawer.project) return [];
    return tasks.filter(
      (t) => t.parentType === 'PROJECT' && t.parentNodeId === drawer.project.id
    );
  }, [tasks, drawer.project]);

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
      endDate: '',
      managerId: defaultManagerId,
    });
    setCreateError('');
    setCreateOpen(true);
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    setCreateError('');
    if (!createForm.parentNodeId) {
      setCreateError('Please select a Client or Campaign');
      return;
    }
    if (!createForm.name.trim()) {
      setCreateError('Project name is required');
      return;
    }
    const effectiveManagerId = isLeadOnly
      ? myProfile?.employeeId
      : Number(createForm.managerId);
    if (!effectiveManagerId) {
      setCreateError('Please assign a Project Manager / Team Lead');
      return;
    }

    setCreating(true);
    try {
      const created = await projectService.create({
        parentNodeId: Number(createForm.parentNodeId),
        name: createForm.name.trim(),
        description: createForm.description.trim() || null,
        startDate: createForm.startDate || null,
        endDate: createForm.endDate || null,
        managerId: effectiveManagerId,
      });
      setBanner(`Project "${created.name}" created.`);
      setCreateOpen(false);
      await loadData();
    } catch (err) {
      setCreateError(err.message || 'Failed to create project');
    } finally {
      setCreating(false);
    }
  };

  const openDrawer = (proj) => {
    setDrawerError('');
    setDrawer({ open: true, project: proj, tab: 'overview' });
    setDrawerForm({
      name: proj.name,
      description: proj.description || '',
      startDate: proj.startDate || '',
      endDate: proj.endDate || '',
      status: proj.status,
      managerId: String(proj.managerProfileId),
    });
  };

  const handleSaveDetails = async (e) => {
    e.preventDefault();
    setDrawerError('');
    if (!drawerForm.name.trim()) {
      setDrawerError('Project name is required');
      return;
    }
    setDrawerSaving(true);
    try {
      const updated = await projectService.update(drawer.project.id, {
        name: drawerForm.name.trim(),
        description: drawerForm.description.trim() || null,
        startDate: drawerForm.startDate || null,
        endDate: drawerForm.endDate || null,
      });
      setDrawer((prev) => ({ ...prev, project: updated }));
      setBanner(`Updated "${updated.name}".`);
      await loadData();
    } catch (err) {
      setDrawerError(err.message || 'Failed to update project');
    } finally {
      setDrawerSaving(false);
    }
  };

  const handleStatusChange = async (nextStatus) => {
    setDrawerError('');
    setDrawerSaving(true);
    try {
      const updated = await projectService.updateStatus(drawer.project.id, nextStatus);
      setDrawerForm((prev) => ({ ...prev, status: updated.status }));
      setDrawer((prev) => ({ ...prev, project: updated }));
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
      const updated = await projectService.reassignManager(
        drawer.project.id,
        Number(nextManagerId)
      );
      setDrawerForm((prev) => ({ ...prev, managerId: String(updated.managerProfileId) }));
      setDrawer((prev) => ({ ...prev, project: updated }));
      setBanner(`Assigned "${updated.name}" to ${updated.managerName}.`);
      await loadData();
    } catch (err) {
      setDrawerError(err.message || 'Could not reassign project manager');
    } finally {
      setDrawerSaving(false);
    }
  };

  return (
    <AdminLayout
      portal={portal}
      title="Projects"
      breadcrumb="Projects"
      searchValue={search}
      onSearchChange={setSearch}
      searchPlaceholder="Search projects..."
      actions={
        canCreateScope && (
          <button
            type="button"
            className="btn-primary"
            disabled={parentOptions.length === 0}
            title={
              parentOptions.length === 0
                ? 'You must manage an active Client or Campaign to create projects'
                : ''
            }
            onClick={openCreateModal}
          >
            <StitchIcon name="add" size={18} />
            <span>New Project</span>
          </button>
        )
      }
    >
      {canCreateScope && !loading && parentOptions.length === 0 && (
        <div className="alert warning" role="status">
          <span>
            {isAdmin
              ? 'No active Clients or Campaigns exist yet. Create or activate a Client in Clients first.'
              : isLeadRole
                ? 'You are not currently assigned as lead of any active Campaign. Ask an Admin or Client Manager to assign you to a Campaign before creating projects.'
                : 'You are not currently assigned as manager of any active Client or Campaign. Create a Client in Clients or ask an Admin to assign you to a Client/Campaign before creating projects.'}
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

      {/* Filter Bar matching Stitch Screen 08 */}
      <div className="toolbar" style={{ marginBottom: 20 }}>
        <div className="filter-pills">
          {[
            { id: 'ALL', label: `All Projects (${counts.total})` },
            { id: 'ACTIVE', label: `Active (${counts.active})` },
            { id: 'PLANNED', label: `Planned (${counts.planned})` },
            { id: 'COMPLETED', label: `Completed (${counts.completed})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              className={`pill-btn ${statusFilter === tab.id ? 'active' : ''}`}
              onClick={() => setStatusFilter(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </div>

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
            aria-label="Filter by parent type"
            className="filter-select"
            value={parentTypeFilter}
            onChange={(e) => setParentTypeFilter(e.target.value)}
          >
            <option value="ALL">All Parents</option>
            <option value="CLIENT">Direct under Client</option>
            <option value="CAMPAIGN">Under Campaign</option>
          </select>

          {!isEmployeePortal && (
            <select
              aria-label="Filter by manager"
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

      {/* Stitch Projects Table */}
      <div className="table-wrap">
        {loading ? (
          <div className="empty-state">Loading projects...</div>
        ) : filteredProjects.length === 0 ? (
          <div className="empty-state">No projects match your filters.</div>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>Project</th>
                <th>Client / Parent</th>
                <th>Manager</th>
                <th>Deliverables</th>
                <th>Progress</th>
                <th>Due Date</th>
                <th>Status</th>
                <th className="col-actions">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredProjects.map((p) => {
                const pStat = projectProgressMap.get(p.id) || { delivCount: 0, pct: 0 };
                return (
                  <tr
                    key={p.id}
                    style={{ cursor: 'pointer' }}
                    onClick={() => openDrawer(p)}
                  >
                    <td>
                      <div className="dept-name">{p.name}</div>
                      <div className="dept-desc">
                        {p.description || p.clientName}
                      </div>
                    </td>
                    <td className="text-muted">
                      {p.clientName}
                      {p.parentType === 'CAMPAIGN' ? ` → ${getParentName(p)}` : ''}
                    </td>
                    <td>{p.managerName}</td>
                    <td className="font-mono tabular-nums">{pStat.delivCount}</td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <div className="stitch-progress-track" style={{ width: 88 }}>
                          <div
                            className={`stitch-progress-fill ${
                              pStat.pct >= 90 ? 'is-success' : ''
                            }`}
                            style={{ width: `${pStat.pct}%` }}
                          />
                        </div>
                        <span className="font-mono tabular-nums" style={{ fontSize: 12 }}>
                          {pStat.pct}%
                        </span>
                      </div>
                    </td>
                    <td className="font-mono tabular-nums text-muted">
                      {p.endDate || '—'}
                    </td>
                    <td>
                      <span className={`ws-status ${statusTone(p.status)}`}>
                        {formatEnum(p.status)}
                      </span>
                    </td>
                    <td className="col-actions" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        className="btn-sm"
                        onClick={() => openDrawer(p)}
                      >
                        {isEmployeePortal ? 'View' : 'Open'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* CREATE PROJECT MODAL */}
      {createOpen && (
        <div
          className="modal-backdrop"
          onClick={() => !creating && setCreateOpen(false)}
        >
          <div className="modal-card modal-wide" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>Create Project</h3>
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
                <label htmlFor="projParent">Parent (Client or Campaign) *</label>
                <select
                  id="projParent"
                  value={createForm.parentNodeId}
                  onChange={(e) =>
                    setCreateForm({ ...createForm, parentNodeId: e.target.value })
                  }
                  disabled={creating}
                >
                  <option value="">— Select Client or Campaign —</option>
                  {parentOptions.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-grid-2">
                <div className="form-group">
                  <label htmlFor="projName">Project Name *</label>
                  <input
                    id="projName"
                    type="text"
                    maxLength={255}
                    placeholder="e.g. Website Redesign"
                    value={createForm.name}
                    onChange={(e) =>
                      setCreateForm({ ...createForm, name: e.target.value })
                    }
                    disabled={creating}
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="projManager">
                    {isLeadOnly
                      ? 'Assigned To (Auto-assigned to you)'
                      : 'Assign To (Manager / Team Lead) *'}
                  </label>
                  {isLeadOnly ? (
                    <input
                      id="projManager"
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
                      id="projManager"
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
                  <label htmlFor="projStart">Start Date</label>
                  <input
                    id="projStart"
                    type="date"
                    value={createForm.startDate}
                    onChange={(e) =>
                      setCreateForm({ ...createForm, startDate: e.target.value })
                    }
                    disabled={creating}
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="projEnd">End Date</label>
                  <input
                    id="projEnd"
                    type="date"
                    value={createForm.endDate}
                    onChange={(e) =>
                      setCreateForm({ ...createForm, endDate: e.target.value })
                    }
                    disabled={creating}
                  />
                </div>
              </div>

              <div className="form-group">
                <label htmlFor="projDesc">Description</label>
                <textarea
                  id="projDesc"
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
                  {creating ? 'Creating...' : 'Create Project'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* SLIDE-OVER DRAWER */}
      {drawer.open && drawer.project && (
        <div
          className="drawer-backdrop"
          onClick={() =>
            !drawerSaving && setDrawer({ open: false, project: null, tab: 'overview' })
          }
        >
          <aside className="ws-drawer" onClick={(e) => e.stopPropagation()}>
            <div className="drawer-head">
              <div>
                <span className="node-tag tag-project">PROJECT</span>
                <div className="drawer-client-sub">
                  {drawer.project.clientName} · {drawer.project.parentType}:{' '}
                  {getParentName(drawer.project)}
                </div>
              </div>
              <button
                type="button"
                className="modal-close"
                onClick={() =>
                  !drawerSaving &&
                  setDrawer({ open: false, project: null, tab: 'overview' })
                }
              >
                ×
              </button>
            </div>

            {drawerError && <div className="alert error">{drawerError}</div>}

            <div className="drawer-tabs">
              {[
                { id: 'overview', label: 'Details' },
                {
                  id: 'children',
                  label: `Work (${drawerDeliverables.length + drawerDirectTasks.length})`,
                },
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
                      {CAMPAIGN_PROJECT_STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {formatEnum(s)}
                        </option>
                      ))}
                    </select>
                  </div>

                  {!isEmployeePortal && (
                    <div className="form-group">
                      <label>Assigned To (Project Lead)</label>
                      <select
                        value={drawerForm.managerId}
                        disabled={drawerSaving || !selectedCanEditDetails}
                        onChange={(e) => handleReassignManager(e.target.value)}
                      >
                        {!managerCandidates.some(
                          (m) => m.employeeId === drawer.project.managerProfileId
                        ) && (
                          <option value={drawer.project.managerProfileId}>
                            {drawer.project.managerName} (Current)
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
                    <label>Project Name</label>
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
                      <label>End Date</label>
                      <input
                        type="date"
                        value={drawerForm.endDate}
                        disabled={drawerSaving || !selectedCanEditDetails}
                        onChange={(e) =>
                          setDrawerForm({ ...drawerForm, endDate: e.target.value })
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

            {drawer.tab === 'children' && (
              <div className="drawer-section">
                <h4 style={{ margin: 0 }}>Deliverables ({drawerDeliverables.length})</h4>
                {drawerDeliverables.length === 0 ? (
                  <div className="empty-state">No visible deliverables under this project.</div>
                ) : (
                  <div className="resource-list">
                    {drawerDeliverables.map((d) => (
                      <div key={d.id} className="resource-card">
                        <div className="resource-card-top">
                          <strong>{d.name}</strong>
                          <span className={`ws-status ${statusTone(d.status)}`}>
                            {formatEnum(d.status)}
                          </span>
                        </div>
                        <div className="emp-secondary">
                          Lead: {d.managerName} · Due: {d.dueDate || '—'}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <h4 style={{ margin: '10px 0 0' }}>Direct Tasks ({drawerDirectTasks.length})</h4>
                {drawerDirectTasks.length === 0 ? (
                  <div className="empty-state">No visible direct tasks under this project.</div>
                ) : (
                  <div className="resource-list">
                    {drawerDirectTasks.map((t) => (
                      <div key={t.id} className="resource-card">
                        <div className="resource-card-top">
                          <strong>{t.title}</strong>
                          <span className={`ws-status ${statusTone(t.status)}`}>
                            {formatEnum(t.status)}
                          </span>
                        </div>
                        <div className="emp-secondary">
                          Assigned to {t.assignedToName} · Priority: {t.priority}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {drawer.tab === 'resources' && (
              <NodeResourcesPanel
                nodeId={drawer.project.id}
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
