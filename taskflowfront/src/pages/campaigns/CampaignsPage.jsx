import { useCallback, useEffect, useMemo, useState } from 'react';
import AdminLayout from '../../components/AdminLayout';
import NodeResourcesPanel from '../../components/NodeResourcesPanel';
import { useAuth } from '../../context/AuthContext';
import { campaignService } from '../../services/campaignService';
import { clientService } from '../../services/clientService';
import { deliverableService } from '../../services/deliverableService';
import { employeeService } from '../../services/employeeService';
import { projectService } from '../../services/projectService';
import {
  buildManagerCandidates,
  CAMPAIGN_PROJECT_STATUSES,
  formatEnum,
  formatOptionWithRole,
  statusTone,
} from '../../utils/hierarchyHelpers';
import '../tasks/TasksPage.css';

export default function CampaignsPage({ portal = 'admin' }) {
  const { user } = useAuth();
  const isAdmin = portal === 'admin' || user?.roles?.includes('ROLE_ADMIN');
  const isManagerRole = user?.roles?.includes('ROLE_MANAGER');
  const isLeadRole = user?.roles?.includes('ROLE_TEAM_LEAD');
  const isEmployeePortal = portal === 'employee';
  const canCreateScope = !isEmployeePortal && (isAdmin || isManagerRole);

  const [campaigns, setCampaigns] = useState([]);
  const [clients, setClients] = useState([]);
  const [projects, setProjects] = useState([]);
  const [deliverables, setDeliverables] = useState([]);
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
    clientId: '',
    name: '',
    description: '',
    startDate: '',
    endDate: '',
    managerId: '',
  });
  const [createError, setCreateError] = useState('');
  const [creating, setCreating] = useState(false);

  // Slide-Over Drawer
  const [drawer, setDrawer] = useState({ open: false, campaign: null, tab: 'overview' });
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

      const [campList, projList, delivList, profile, clList, leadsList, mgrList] =
        await Promise.all([
          campaignService.getAll().catch(() => []),
          projectService.getAll().catch(() => []),
          deliverableService.getAll().catch(() => []),
          employeeService.getMyProfile().catch(() => null),
          canFetchClients ? clientService.getAll().catch(() => []) : Promise.resolve([]),
          canFetchLeads
            ? employeeService.getAssignableLeads().catch(() => [])
            : Promise.resolve([]),
          canFetchClients ? clientService.getManagers().catch(() => []) : Promise.resolve([]),
        ]);

      setCampaigns(campList);
      setProjects(projList);
      setDeliverables(delivList);
      setMyProfile(profile);
      setClients(clList);
      setManagerCandidates(buildManagerCandidates(leadsList, mgrList, profile));
    } catch (err) {
      setPageError(err.message || 'Failed to load campaigns');
    } finally {
      setLoading(false);
    }
  }, [isAdmin, isManagerRole, isEmployeePortal]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const clientById = useMemo(() => new Map(clients.map((c) => [c.id, c])), [clients]);

  const manageableClients = useMemo(() => {
    if (!canCreateScope) return [];
    const pid = myProfile?.employeeId;
    return clients.filter((c) => c.active && (isAdmin || c.managerProfileId === pid));
  }, [clients, canCreateScope, isAdmin, myProfile]);

  const uniqueClientsInList = useMemo(() => {
    const map = new Map();
    for (const c of campaigns) map.set(c.clientId, c.clientName);
    return Array.from(map.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [campaigns]);

  const uniqueManagersInList = useMemo(() => {
    const map = new Map();
    for (const c of campaigns) map.set(c.managerProfileId, c.managerName);
    return Array.from(map.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [campaigns]);

  const childCountsByCampaign = useMemo(() => {
    const map = new Map();
    for (const p of projects) {
      if (p.parentType === 'CAMPAIGN') {
        const cur = map.get(p.parentNodeId) || { projects: 0, deliverables: 0 };
        cur.projects += 1;
        map.set(p.parentNodeId, cur);
      }
    }
    for (const d of deliverables) {
      if (d.parentType === 'CAMPAIGN') {
        const cur = map.get(d.parentNodeId) || { projects: 0, deliverables: 0 };
        cur.deliverables += 1;
        map.set(d.parentNodeId, cur);
      }
    }
    return map;
  }, [projects, deliverables]);

  const filteredCampaigns = useMemo(() => {
    const q = search.trim().toLowerCase();
    return campaigns.filter((c) => {
      if (clientFilter !== 'ALL' && c.clientId !== Number(clientFilter)) return false;
      if (statusFilter !== 'ALL' && c.status !== statusFilter) return false;
      if (managerFilter !== 'ALL' && c.managerProfileId !== Number(managerFilter)) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        (c.clientName || '').toLowerCase().includes(q) ||
        (c.managerName || '').toLowerCase().includes(q) ||
        (c.description || '').toLowerCase().includes(q)
      );
    });
  }, [campaigns, search, clientFilter, statusFilter, managerFilter]);

  const stats = useMemo(() => {
    const total = filteredCampaigns.length;
    const active = filteredCampaigns.filter((c) => c.status === 'ACTIVE').length;
    const planned = filteredCampaigns.filter((c) => c.status === 'PLANNED').length;
    const completed = filteredCampaigns.filter((c) => c.status === 'COMPLETED').length;
    return { total, active, planned, completed };
  }, [filteredCampaigns]);

  const canManageClientOfCampaign = useCallback(
    (camp) => {
      if (!camp || isEmployeePortal) return false;
      if (isAdmin) return true;
      if (!isManagerRole || !myProfile) return false;
      return clientById.get(camp.clientId)?.managerProfileId === myProfile.employeeId;
    },
    [isAdmin, isManagerRole, isEmployeePortal, myProfile, clientById]
  );

  const canManageCampaignBranch = useCallback(
    (camp) => {
      if (!camp || isEmployeePortal) return false;
      if (canManageClientOfCampaign(camp)) return true;
      if ((isManagerRole || isLeadRole) && myProfile) {
        return camp.managerProfileId === myProfile.employeeId;
      }
      return false;
    },
    [isEmployeePortal, canManageClientOfCampaign, isManagerRole, isLeadRole, myProfile]
  );

  const selectedCanEditDetails = Boolean(
    drawer.campaign &&
      !isEmployeePortal &&
      (canManageClientOfCampaign(drawer.campaign) ||
        drawer.campaign.createdByUserId === user?.id)
  );
  const selectedCanUpdateStatus = Boolean(
    selectedCanEditDetails || canManageCampaignBranch(drawer.campaign)
  );

  const drawerLinkedProjects = useMemo(() => {
    if (!drawer.campaign) return [];
    return projects.filter(
      (p) => p.parentType === 'CAMPAIGN' && p.parentNodeId === drawer.campaign.id
    );
  }, [projects, drawer.campaign]);

  const drawerLinkedDeliverables = useMemo(() => {
    if (!drawer.campaign) return [];
    return deliverables.filter(
      (d) => d.parentType === 'CAMPAIGN' && d.parentNodeId === drawer.campaign.id
    );
  }, [deliverables, drawer.campaign]);

  const openCreateModal = () => {
    setCreateForm({
      clientId: manageableClients[0]?.id ? String(manageableClients[0].id) : '',
      name: '',
      description: '',
      startDate: '',
      endDate: '',
      managerId: managerCandidates[0]?.employeeId
        ? String(managerCandidates[0].employeeId)
        : '',
    });
    setCreateError('');
    setCreateOpen(true);
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    setCreateError('');
    if (!createForm.clientId) {
      setCreateError('Please select a Client');
      return;
    }
    if (!createForm.name.trim()) {
      setCreateError('Campaign name is required');
      return;
    }
    if (!createForm.managerId) {
      setCreateError('Please assign a Campaign Manager / Team Lead');
      return;
    }

    setCreating(true);
    try {
      const created = await campaignService.create({
        clientId: Number(createForm.clientId),
        name: createForm.name.trim(),
        description: createForm.description.trim() || null,
        startDate: createForm.startDate || null,
        endDate: createForm.endDate || null,
        managerId: Number(createForm.managerId),
      });
      setBanner(`Campaign "${created.name}" created.`);
      setCreateOpen(false);
      await loadData();
    } catch (err) {
      setCreateError(err.message || 'Failed to create campaign');
    } finally {
      setCreating(false);
    }
  };

  const openDrawer = (camp) => {
    setDrawerError('');
    setDrawer({ open: true, campaign: camp, tab: 'overview' });
    setDrawerForm({
      name: camp.name,
      description: camp.description || '',
      startDate: camp.startDate || '',
      endDate: camp.endDate || '',
      status: camp.status,
      managerId: String(camp.managerProfileId),
    });
  };

  const handleSaveDetails = async (e) => {
    e.preventDefault();
    setDrawerError('');
    if (!drawerForm.name.trim()) {
      setDrawerError('Campaign name is required');
      return;
    }
    setDrawerSaving(true);
    try {
      const updated = await campaignService.update(drawer.campaign.id, {
        name: drawerForm.name.trim(),
        description: drawerForm.description.trim() || null,
        startDate: drawerForm.startDate || null,
        endDate: drawerForm.endDate || null,
      });
      setDrawer((prev) => ({ ...prev, campaign: updated }));
      setBanner(`Updated "${updated.name}".`);
      await loadData();
    } catch (err) {
      setDrawerError(err.message || 'Failed to update campaign');
    } finally {
      setDrawerSaving(false);
    }
  };

  const handleStatusChange = async (nextStatus) => {
    setDrawerError('');
    setDrawerSaving(true);
    try {
      const updated = await campaignService.updateStatus(drawer.campaign.id, nextStatus);
      setDrawerForm((prev) => ({ ...prev, status: updated.status }));
      setDrawer((prev) => ({ ...prev, campaign: updated }));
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
      const updated = await campaignService.reassignManager(
        drawer.campaign.id,
        Number(nextManagerId)
      );
      setDrawerForm((prev) => ({ ...prev, managerId: String(updated.managerProfileId) }));
      setDrawer((prev) => ({ ...prev, campaign: updated }));
      setBanner(`Assigned "${updated.name}" to ${updated.managerName}.`);
      await loadData();
    } catch (err) {
      setDrawerError(err.message || 'Could not reassign manager');
    } finally {
      setDrawerSaving(false);
    }
  };

  const subtitle = isAdmin
    ? 'Create and oversee all client campaigns, assigned leads, and schedules'
    : isManagerRole
      ? 'Manage campaigns for your clients and track campaigns linked to your branches'
      : isLeadRole
        ? 'Campaigns you lead or contribute to via projects, deliverables, and tasks'
        : 'Read-only view of campaigns linked to your assigned tasks';

  return (
    <AdminLayout
      portal={portal}
      title="Campaigns"
      subtitle={subtitle}
      actions={
        canCreateScope && (
          <button
            type="button"
            className="btn-primary"
            disabled={manageableClients.length === 0}
            title={
              manageableClients.length === 0
                ? 'You must be assigned as manager of an active Client before creating campaigns'
                : ''
            }
            onClick={openCreateModal}
          >
            + New Campaign
          </button>
        )
      }
    >
      <div className="kpi-grid">
        <div className="kpi-card">
          <span className="kpi-label">Visible Campaigns</span>
          <strong className="kpi-value">{stats.total}</strong>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Active</span>
          <strong className="kpi-value">{stats.active}</strong>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Planned</span>
          <strong className="kpi-value">{stats.planned}</strong>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Completed</span>
          <strong className="kpi-value text-green">{stats.completed}</strong>
        </div>
      </div>

      {canCreateScope && !loading && manageableClients.length === 0 && (
        <div className="alert warning" role="status">
          <span>
            {isAdmin
              ? 'No active Clients exist yet. Create or activate a Client in Clients before creating campaigns.'
              : 'You are not currently assigned as manager of any active Client. Create a Client in Clients or ask an Admin to assign you to an active Client before creating campaigns.'}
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
            placeholder="Search campaign name, client, manager, or description..."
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
              {CAMPAIGN_PROJECT_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {formatEnum(s)}
                </option>
              ))}
            </select>

            {!isEmployeePortal && (
              <select
                aria-label="Filter by manager"
                className="filter-select"
                value={managerFilter}
                onChange={(e) => setManagerFilter(e.target.value)}
              >
                <option value="ALL">All Managers</option>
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
          <div className="empty-state">Loading campaigns...</div>
        ) : filteredCampaigns.length === 0 ? (
          <div className="empty-state">No campaigns match your filters.</div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Campaign</th>
                  <th>Client</th>
                  <th>Campaign Lead</th>
                  <th>Status</th>
                  <th>Schedule</th>
                  <th>Contents</th>
                  <th className="col-actions">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredCampaigns.map((c) => {
                  const counts = childCountsByCampaign.get(c.id) || {
                    projects: 0,
                    deliverables: 0,
                  };
                  return (
                    <tr key={c.id}>
                      <td>
                        <strong>{c.name}</strong>
                        {c.description && (
                          <div className="emp-secondary" style={{ maxWidth: 300 }}>
                            {c.description.slice(0, 72)}
                            {c.description.length > 72 ? '…' : ''}
                          </div>
                        )}
                      </td>
                      <td>{c.clientName}</td>
                      <td>
                        <div>{c.managerName}</div>
                        <div className="emp-secondary">by @{c.createdByUsername}</div>
                      </td>
                      <td>
                        <span className={`ws-status ${statusTone(c.status)}`}>
                          {formatEnum(c.status)}
                        </span>
                      </td>
                      <td>
                        <div className="emp-secondary">Start: {c.startDate || '—'}</div>
                        <div className="emp-secondary">End: {c.endDate || '—'}</div>
                      </td>
                      <td>
                        <div className="emp-secondary">
                          {counts.projects} Projects · {counts.deliverables} Deliverables
                        </div>
                      </td>
                      <td className="col-actions">
                        <button
                          type="button"
                          className="btn-sm"
                          onClick={() => openDrawer(c)}
                        >
                          {isEmployeePortal ? 'View' : 'Open'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* CREATE CAMPAIGN MODAL */}
      {createOpen && (
        <div
          className="modal-backdrop"
          onClick={() => !creating && setCreateOpen(false)}
        >
          <div className="modal-card modal-wide" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>Create Campaign</h3>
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
              <div className="form-grid-2">
                <div className="form-group">
                  <label htmlFor="campClient">Client *</label>
                  <select
                    id="campClient"
                    value={createForm.clientId}
                    onChange={(e) =>
                      setCreateForm({ ...createForm, clientId: e.target.value })
                    }
                    disabled={creating}
                  >
                    <option value="">— Select Client —</option>
                    {manageableClients.map((cl) => (
                      <option key={cl.id} value={cl.id}>
                        {cl.clientName}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-group">
                  <label htmlFor="campManager">Assign To (Manager / Team Lead) *</label>
                  <select
                    id="campManager"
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
                </div>

                <div className="form-group">
                  <label htmlFor="campName">Campaign Name *</label>
                  <input
                    id="campName"
                    type="text"
                    maxLength={255}
                    placeholder="e.g. Q1 Brand Launch"
                    value={createForm.name}
                    onChange={(e) =>
                      setCreateForm({ ...createForm, name: e.target.value })
                    }
                    disabled={creating}
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="campStart">Start Date</label>
                  <input
                    id="campStart"
                    type="date"
                    value={createForm.startDate}
                    onChange={(e) =>
                      setCreateForm({ ...createForm, startDate: e.target.value })
                    }
                    disabled={creating}
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="campEnd">End Date</label>
                  <input
                    id="campEnd"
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
                <label htmlFor="campDesc">Description</label>
                <textarea
                  id="campDesc"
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
                  {creating ? 'Creating...' : 'Create Campaign'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* SLIDE-OVER DRAWER */}
      {drawer.open && drawer.campaign && (
        <div
          className="drawer-backdrop"
          onClick={() =>
            !drawerSaving && setDrawer({ open: false, campaign: null, tab: 'overview' })
          }
        >
          <aside className="ws-drawer" onClick={(e) => e.stopPropagation()}>
            <div className="drawer-head">
              <div>
                <span
                  className="node-tag"
                  style={{ background: 'rgba(168, 85, 247, 0.16)', color: '#d8b4fe' }}
                >
                  CAMPAIGN
                </span>
                <div className="drawer-client-sub">{drawer.campaign.clientName}</div>
              </div>
              <button
                type="button"
                className="modal-close"
                onClick={() =>
                  !drawerSaving &&
                  setDrawer({ open: false, campaign: null, tab: 'overview' })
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
                  label: `Items (${drawerLinkedProjects.length + drawerLinkedDeliverables.length})`,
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
                      <label>Assigned To (Campaign Lead)</label>
                      <select
                        value={drawerForm.managerId}
                        disabled={drawerSaving || !selectedCanEditDetails}
                        onChange={(e) => handleReassignManager(e.target.value)}
                      >
                        {!managerCandidates.some(
                          (m) => m.employeeId === drawer.campaign.managerProfileId
                        ) && (
                          <option value={drawer.campaign.managerProfileId}>
                            {drawer.campaign.managerName} (Current)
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
                    <label>Campaign Name</label>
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
                <h4 style={{ margin: 0 }}>Projects in this Campaign ({drawerLinkedProjects.length})</h4>
                {drawerLinkedProjects.length === 0 ? (
                  <div className="empty-state">No visible projects in this campaign.</div>
                ) : (
                  <div className="resource-list">
                    {drawerLinkedProjects.map((p) => (
                      <div key={p.id} className="resource-card">
                        <div className="resource-card-top">
                          <strong>{p.name}</strong>
                          <span className={`ws-status ${statusTone(p.status)}`}>
                            {formatEnum(p.status)}
                          </span>
                        </div>
                        <div className="emp-secondary">
                          Lead: {p.managerName} · {p.startDate || '—'} → {p.endDate || '—'}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <h4 style={{ margin: '10px 0 0' }}>
                  Direct Deliverables ({drawerLinkedDeliverables.length})
                </h4>
                {drawerLinkedDeliverables.length === 0 ? (
                  <div className="empty-state">No direct deliverables under this campaign.</div>
                ) : (
                  <div className="resource-list">
                    {drawerLinkedDeliverables.map((d) => (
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
              </div>
            )}

            {drawer.tab === 'resources' && (
              <NodeResourcesPanel
                nodeId={drawer.campaign.id}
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