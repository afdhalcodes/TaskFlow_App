import { useCallback, useEffect, useMemo, useState } from 'react';
import AdminLayout from '../../components/AdminLayout';
import StitchIcon from '../../components/StitchIcon';
import { useAuth } from '../../context/AuthContext';
import { campaignService } from '../../services/campaignService';
import { clientService } from '../../services/clientService';
import { employeeService } from '../../services/employeeService';
import './ClientsPage.css';

const INITIAL_FORM = {
  clientName: '',
  contactPerson: '',
  email: '',
  phone: '',
  address: '',
  description: '',
  deadlineDate: '',
  managerId: '',
};

export default function ClientsPage({ portal = 'admin' }) {
  const isAdmin = portal === 'admin';
  const { user } = useAuth();

  const [clients, setClients] = useState([]);
  const [campaigns, setCampaigns] = useState([]);
  const [managers, setManagers] = useState([]);
  const [myProfile, setMyProfile] = useState(null);
  const [selectedClientId, setSelectedClientId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState('');
  const [banner, setBanner] = useState('');

  // Filters
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL'); // ALL | ACTIVE | INACTIVE
  const [managerFilter, setManagerFilter] = useState('ALL'); // ALL | MINE | <profileId>

  // Create / Edit Modal
  const [formModal, setFormModal] = useState({ open: false, mode: 'create', client: null });
  const [form, setForm] = useState(INITIAL_FORM);
  const [formError, setFormError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [saving, setSaving] = useState(false);

  // Reassign Manager Modal
  const [reassignModal, setReassignModal] = useState({ open: false, client: null });
  const [nextManagerId, setNextManagerId] = useState('');
  const [reassignError, setReassignError] = useState('');
  const [reassigning, setReassigning] = useState(false);

  // Detail Modal
  const [detailModal, setDetailModal] = useState({ open: false, client: null, loading: false });

  // Status toggling
  const [togglingId, setTogglingId] = useState(null);

  const loadManagers = useCallback(async (profile) => {
    try {
      const list = await clientService.getManagers();
      setManagers(list);
      return;
    } catch {
      // Fallback if /api/clients/managers hasn't been deployed yet
    }

    try {
      const list = await employeeService.getAll({ role: 'ROLE_MANAGER', enabled: true });
      const merged = [...list];
      if (profile && !merged.some((m) => m.employeeId === profile.employeeId)) {
        merged.unshift(profile);
      }
      setManagers(merged);
    } catch {
      setManagers(profile ? [profile] : []);
    }
  }, []);

  const loadData = useCallback(async () => {
    setPageError('');
    try {
      const [clientList, campList, profile] = await Promise.all([
        clientService.getAll(),
        campaignService.getAll().catch(() => []),
        employeeService.getMyProfile().catch(() => null),
      ]);
      setClients(clientList);
      setCampaigns(campList);
      setMyProfile(profile);
      await loadManagers(profile);
    } catch (err) {
      setPageError(err.message || 'Failed to load clients');
    } finally {
      setLoading(false);
    }
  }, [loadManagers]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const canModifyClient = useCallback(
    (client) => {
      if (isAdmin || user?.roles?.includes('ROLE_ADMIN')) return true;
      return Boolean(myProfile && client.managerProfileId === myProfile.employeeId);
    },
    [isAdmin, user, myProfile]
  );

  const campaignCountByClient = useMemo(() => {
    const map = new Map();
    for (const c of campaigns) {
      if (!map.has(c.clientId)) map.set(c.clientId, []);
      map.get(c.clientId).push(c);
    }
    return map;
  }, [campaigns]);

  const filteredClients = useMemo(() => {
    const q = search.trim().toLowerCase();
    return clients.filter((c) => {
      if (statusFilter === 'ACTIVE' && !c.active) return false;
      if (statusFilter === 'INACTIVE' && c.active) return false;

      if (managerFilter === 'MINE') {
        if (!myProfile || c.managerProfileId !== myProfile.employeeId) return false;
      } else if (managerFilter !== 'ALL') {
        if (c.managerProfileId !== Number(managerFilter)) return false;
      }

      if (!q) return true;
      return (
        c.clientName.toLowerCase().includes(q) ||
        c.contactPerson.toLowerCase().includes(q) ||
        (c.email || '').toLowerCase().includes(q) ||
        (c.phone || '').toLowerCase().includes(q) ||
        (c.managerName || '').toLowerCase().includes(q)
      );
    });
  }, [clients, search, statusFilter, managerFilter, myProfile]);

  const selectedClient = useMemo(() => {
    if (filteredClients.length === 0) return null;
    return (
      filteredClients.find((c) => c.id === selectedClientId) || filteredClients[0]
    );
  }, [filteredClients, selectedClientId]);

  const stats = useMemo(() => {
    const total = clients.length;
    const activeCount = clients.filter((c) => c.active).length;
    const assignedToMe = myProfile
      ? clients.filter((c) => c.managerProfileId === myProfile.employeeId).length
      : 0;
    const uniqueManagers = new Set(clients.map((c) => c.managerProfileId)).size;

    return {
      total,
      active: activeCount,
      inactive: total - activeCount,
      assignedToMe,
      uniqueManagers,
    };
  }, [clients, myProfile]);

  const openCreateModal = () => {
    const defaultManagerId =
      !isAdmin && myProfile
        ? String(myProfile.employeeId)
        : managers.length === 1
          ? String(managers[0].employeeId)
          : '';
    setForm({ ...INITIAL_FORM, managerId: defaultManagerId });
    setFormError('');
    setFieldErrors({});
    setFormModal({ open: true, mode: 'create', client: null });
  };

  const openEditModal = (client) => {
    setForm({
      clientName: client.clientName,
      contactPerson: client.contactPerson,
      email: client.email || '',
      phone: client.phone || '',
      address: client.address || '',
      description: client.description || '',
      deadlineDate: client.deadlineDate || '',
      managerId: String(client.managerProfileId),
    });
    setFormError('');
    setFieldErrors({});
    setFormModal({ open: true, mode: 'edit', client });
  };

  const closeFormModal = () => {
    if (saving) return;
    setFormModal({ open: false, mode: 'create', client: null });
  };

  const validateForm = () => {
    const errs = {};
    if (!form.clientName.trim()) {
      errs.clientName = 'Client name is required';
    } else if (form.clientName.trim().length > 150) {
      errs.clientName = 'Client name cannot exceed 150 characters';
    }
    if (!form.contactPerson.trim()) {
      errs.contactPerson = 'Contact person is required';
    } else if (form.contactPerson.trim().length > 150) {
      errs.contactPerson = 'Contact person cannot exceed 150 characters';
    }
    if (form.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      errs.email = 'Please provide a valid email address';
    }
    if (form.phone.trim().length > 20) {
      errs.phone = 'Phone number cannot exceed 20 characters';
    }
    if (form.address.length > 500) {
      errs.address = 'Address cannot exceed 500 characters';
    }
    if (form.description.length > 1000) {
      errs.description = 'Description cannot exceed 1000 characters';
    }
    if (formModal.mode === 'create' && !form.managerId) {
      errs.managerId = 'Manager assignment is required';
    }
    return errs;
  };

  const handleSaveClient = async (e) => {
    e.preventDefault();
    setFormError('');
    setFieldErrors({});

    const nextErrors = validateForm();
    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setSaving(true);
    try {
      const basePayload = {
        clientName: form.clientName.trim(),
        contactPerson: form.contactPerson.trim(),
        email: form.email.trim() ? form.email.trim() : null,
        phone: form.phone.trim() ? form.phone.trim() : null,
        address: form.address.trim() ? form.address.trim() : null,
        description: form.description.trim() ? form.description.trim() : null,
        deadlineDate: form.deadlineDate || null,
      };

      if (formModal.mode === 'create') {
        const created = await clientService.create({
          ...basePayload,
          managerId: Number(form.managerId),
        });
        setBanner(`Client "${created.clientName}" created.`);
        setSelectedClientId(created.id);
      } else {
        const updated = await clientService.update(formModal.client.id, basePayload);
        setBanner(`Client "${updated.clientName}" updated.`);
      }

      setFormModal({ open: false, mode: 'create', client: null });
      await loadData();
    } catch (err) {
      setFormError(err.message || 'Failed to save client');
      if (err.validationErrors) {
        setFieldErrors(err.validationErrors);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (client) => {
    setPageError('');
    setBanner('');
    setTogglingId(client.id);
    try {
      const updated = await clientService.updateStatus(client.id, !client.active);
      setBanner(
        `Client "${updated.clientName}" is now ${updated.active ? 'Active' : 'Inactive'}.`
      );
      await loadData();
    } catch (err) {
      setPageError(err.message || 'Failed to update client status');
    } finally {
      setTogglingId(null);
    }
  };

  const openReassignModal = (client) => {
    setReassignModal({ open: true, client });
    setNextManagerId(String(client.managerProfileId));
    setReassignError('');
  };

  const closeReassignModal = () => {
    if (reassigning) return;
    setReassignModal({ open: false, client: null });
  };

  const handleReassignManager = async (e) => {
    e.preventDefault();
    setReassignError('');

    if (!nextManagerId) {
      setReassignError('Please select a manager');
      return;
    }
    if (Number(nextManagerId) === reassignModal.client.managerProfileId) {
      setReassignError('Please choose a different manager than the currently assigned one');
      return;
    }

    setReassigning(true);
    try {
      const updated = await clientService.reassignManager(
        reassignModal.client.id,
        Number(nextManagerId)
      );
      setBanner(`Reassigned "${updated.clientName}" to ${updated.managerName}.`);
      setReassignModal({ open: false, client: null });
      await loadData();
    } catch (err) {
      setReassignError(err.message || 'Failed to reassign manager');
    } finally {
      setReassigning(false);
    }
  };

  const openDetails = async (client) => {
    setDetailModal({ open: true, client, loading: true });
    try {
      const fresh = await clientService.getById(client.id);
      setDetailModal({ open: true, client: fresh, loading: false });
    } catch {
      setDetailModal((prev) => ({ ...prev, loading: false }));
    }
  };

  const selectedCampaigns = selectedClient
    ? campaignCountByClient.get(selectedClient.id) || []
    : [];

  return (
    <AdminLayout
      portal={portal}
      title="Client Directory"
      breadcrumb="Clients"
      searchValue={search}
      onSearchChange={setSearch}
      searchPlaceholder="Search clients or managers..."
      actions={
        <button type="button" className="btn-primary" onClick={openCreateModal}>
          <StitchIcon name="add" size={18} />
          <span>New Client</span>
        </button>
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

      {pageError && (
        <div className="alert error" role="alert">
          <span>{pageError}</span>
          <button type="button" className="alert-close" onClick={() => setPageError('')}>
            ×
          </button>
        </div>
      )}

      {/* Filter Bar matching Stitch Screen 06 */}
      <div className="toolbar" style={{ marginBottom: 20 }}>
        <div className="filter-pills" role="group" aria-label="Status filter">
          {[
            { key: 'ALL', label: `All Clients (${stats.total})` },
            { key: 'ACTIVE', label: `Active (${stats.active})` },
            { key: 'INACTIVE', label: `Inactive (${stats.inactive})` },
          ].map((st) => (
            <button
              key={st.key}
              type="button"
              className={`pill-btn ${statusFilter === st.key ? 'active' : ''}`}
              onClick={() => setStatusFilter(st.key)}
            >
              {st.label}
            </button>
          ))}
        </div>

        <div className="emp-filters">
          <select
            aria-label="Filter by assigned manager"
            className="filter-select"
            value={managerFilter}
            onChange={(e) => setManagerFilter(e.target.value)}
          >
            <option value="ALL">All Managers</option>
            {myProfile && <option value="MINE">Assigned to Me</option>}
            {managers.map((m) => (
              <option key={m.employeeId} value={m.employeeId}>
                {m.fullName}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* 8/4 Split Layout matching Stitch Screen 06 */}
      <div className="stitch-split-8-4">
        <section className="table-wrap">
          {loading ? (
            <div className="empty-state">Loading clients...</div>
          ) : filteredClients.length === 0 ? (
            <div className="empty-state">No clients match your filter.</div>
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Client</th>
                  <th>Manager</th>
                  <th>Campaigns</th>
                  <th>Status</th>
                  <th className="col-actions">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredClients.map((client) => {
                  const editable = canModifyClient(client);
                  const isMine =
                    myProfile && client.managerProfileId === myProfile.employeeId;
                  const isSelected = selectedClient?.id === client.id;
                  const clientCamps = campaignCountByClient.get(client.id) || [];
                  return (
                    <tr
                      key={client.id}
                      className={isSelected ? 'is-selected' : ''}
                      style={{ cursor: 'pointer' }}
                      onClick={() => setSelectedClientId(client.id)}
                    >
                      <td>
                        <div className="dept-name">{client.clientName}</div>
                        <div className="dept-desc">
                          {client.description || client.contactPerson}
                        </div>
                      </td>
                      <td>
                        <span>{client.managerName}</span>
                        {isMine && <span className="head-tag">You</span>}
                      </td>
                      <td className="font-mono tabular-nums">{clientCamps.length}</td>
                      <td>
                        <span className={`status-badge ${client.active ? 'active' : 'inactive'}`}>
                          {client.active ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td className="col-actions" onClick={(e) => e.stopPropagation()}>
                        <div className="action-row">
                          <button
                            type="button"
                            className="btn-icon-only"
                            title="View Full Details"
                            aria-label={`View ${client.clientName}`}
                            onClick={() => openDetails(client)}
                          >
                            <StitchIcon name="visibility" size={18} />
                          </button>
                          <button
                            type="button"
                            className="btn-icon-only"
                            disabled={!editable}
                            title={
                              editable
                                ? `Edit ${client.clientName}`
                                : 'Only Admin or assigned Manager can edit'
                            }
                            aria-label={`Edit ${client.clientName}`}
                            onClick={() => openEditModal(client)}
                          >
                            <StitchIcon name="edit" size={18} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </section>

        {/* Right Side Details Panel */}
        <aside className="stitch-side-panel">
          {!selectedClient ? (
            <div className="empty-state" style={{ padding: '28px 12px' }}>
              Select a client row to inspect details.
            </div>
          ) : (
            <>
              <header className="stitch-side-head">
                <div>
                  <span className="stitch-side-kicker">Selected Client</span>
                  <h2 className="stitch-side-title">{selectedClient.clientName}</h2>
                </div>
                <span
                  className={`status-badge ${selectedClient.active ? 'active' : 'inactive'}`}
                >
                  {selectedClient.active ? 'Active' : 'Inactive'}
                </span>
              </header>

              <p className="stitch-side-desc">
                {selectedClient.description || 'No account overview provided.'}
              </p>

              <div className="stitch-info-grid">
                <div className="stitch-info-box">
                  <span>Assigned Manager</span>
                  <strong>{selectedClient.managerName}</strong>
                </div>
                <div className="stitch-info-box">
                  <span>Active Campaigns</span>
                  <strong className="font-mono tabular-nums">
                    {selectedCampaigns.length} Campaigns
                  </strong>
                </div>
                <div className="stitch-info-box">
                  <span>Primary Contact</span>
                  <strong>{selectedClient.contactPerson}</strong>
                </div>
                <div className="stitch-info-box">
                  <span>Deadline</span>
                  <strong className="font-mono tabular-nums">
                    {selectedClient.deadlineDate || '—'}
                  </strong>
                </div>
              </div>

              <div>
                <div className="detail-label" style={{ marginBottom: 8 }}>
                  Associated Campaigns
                </div>
                {selectedCampaigns.length === 0 ? (
                  <div className="emp-secondary">No campaigns linked yet.</div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {selectedCampaigns.slice(0, 4).map((camp) => (
                      <div key={camp.id} className="pinned-row" style={{ padding: '10px 12px' }}>
                        <strong style={{ fontSize: 13 }}>{camp.name}</strong>
                        <span className="font-mono" style={{ fontSize: 11.5 }}>
                          {camp.status}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                <button
                  type="button"
                  className="btn-secondary"
                  style={{ flex: 1 }}
                  disabled={!canModifyClient(selectedClient)}
                  onClick={() => openEditModal(selectedClient)}
                >
                  Edit Client
                </button>
                <button
                  type="button"
                  className="btn-primary"
                  style={{ flex: 1 }}
                  disabled={!canModifyClient(selectedClient)}
                  onClick={() => openReassignModal(selectedClient)}
                >
                  Reassign
                </button>
              </div>

              {isAdmin && (
                <button
                  type="button"
                  className={`btn-sm ${selectedClient.active ? 'btn-warn' : 'btn-ok'}`}
                  disabled={togglingId === selectedClient.id}
                  onClick={() => handleToggleStatus(selectedClient)}
                >
                  {togglingId === selectedClient.id
                    ? 'Updating...'
                    : selectedClient.active
                      ? 'Deactivate Client'
                      : 'Activate Client'}
                </button>
              )}
            </>
          )}
        </aside>
      </div>

      {/* Create / Edit Client Modal */}
      {formModal.open && (
        <div className="modal-backdrop" onClick={closeFormModal}>
          <div className="modal-card modal-wide" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>
                {formModal.mode === 'create'
                  ? 'Create Client'
                  : `Edit Client — ${formModal.client.clientName}`}
              </h3>
              <button type="button" className="modal-close" onClick={closeFormModal}>
                ×
              </button>
            </div>

            {formError && <div className="alert error">{formError}</div>}

            <form onSubmit={handleSaveClient} className="modal-form" noValidate>
              <div className="form-grid-2">
                <div className="form-group">
                  <label htmlFor="clientName">Client Name *</label>
                  <input
                    id="clientName"
                    type="text"
                    maxLength={150}
                    placeholder="e.g. Acme Corp"
                    value={form.clientName}
                    onChange={(e) => setForm({ ...form, clientName: e.target.value })}
                    disabled={saving}
                  />
                  {fieldErrors.clientName && (
                    <span className="field-error">{fieldErrors.clientName}</span>
                  )}
                </div>

                <div className="form-group">
                  <label htmlFor="contactPerson">Contact Person *</label>
                  <input
                    id="contactPerson"
                    type="text"
                    maxLength={150}
                    placeholder="e.g. John Doe"
                    value={form.contactPerson}
                    onChange={(e) => setForm({ ...form, contactPerson: e.target.value })}
                    disabled={saving}
                  />
                  {fieldErrors.contactPerson && (
                    <span className="field-error">{fieldErrors.contactPerson}</span>
                  )}
                </div>

                <div className="form-group">
                  <label htmlFor="clientEmail">Email</label>
                  <input
                    id="clientEmail"
                    type="email"
                    maxLength={150}
                    placeholder="john@acme.com"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    disabled={saving}
                  />
                  {fieldErrors.email && (
                    <span className="field-error">{fieldErrors.email}</span>
                  )}
                </div>

                <div className="form-group">
                  <label htmlFor="clientPhone">Phone</label>
                  <input
                    id="clientPhone"
                    type="text"
                    maxLength={20}
                    placeholder="+1-555-0100"
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    disabled={saving}
                  />
                  {fieldErrors.phone && (
                    <span className="field-error">{fieldErrors.phone}</span>
                  )}
                </div>

                <div className="form-group">
                  <label htmlFor="clientDeadline">Client / Retainer Deadline</label>
                  <input
                    id="clientDeadline"
                    type="date"
                    value={form.deadlineDate}
                    onChange={(e) => setForm({ ...form, deadlineDate: e.target.value })}
                    disabled={saving}
                  />
                </div>

                {formModal.mode === 'create' && (
                  <div className="form-group">
                    <label htmlFor="managerId">Assigned Account Manager *</label>
                    <select
                      id="managerId"
                      value={form.managerId}
                      onChange={(e) => setForm({ ...form, managerId: e.target.value })}
                      disabled={saving}
                    >
                      <option value="">— Select Manager —</option>
                      {managers.map((m) => (
                        <option key={m.employeeId} value={m.employeeId}>
                          {m.fullName} ({m.employeeCode}) — {m.designation}
                        </option>
                      ))}
                    </select>
                    {fieldErrors.managerId && (
                      <span className="field-error">{fieldErrors.managerId}</span>
                    )}
                  </div>
                )}
              </div>

              <div className="form-group">
                <label htmlFor="clientAddress">Address</label>
                <input
                  id="clientAddress"
                  type="text"
                  maxLength={500}
                  placeholder="Street, City, Country"
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  disabled={saving}
                />
                {fieldErrors.address && (
                  <span className="field-error">{fieldErrors.address}</span>
                )}
              </div>

              <div className="form-group">
                <label htmlFor="clientDesc">Description</label>
                <textarea
                  id="clientDesc"
                  rows={3}
                  maxLength={1000}
                  placeholder="Account scope, notes, or retainer overview"
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  disabled={saving}
                />
                {fieldErrors.description && (
                  <span className="field-error">{fieldErrors.description}</span>
                )}
              </div>

              <div className="modal-actions">
                <button type="button" className="btn-secondary" onClick={closeFormModal} disabled={saving}>
                  Cancel
                </button>
                <button type="submit" className="btn-primary" disabled={saving}>
                  {saving ? 'Saving...' : formModal.mode === 'create' ? 'Create Client' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reassign Manager Modal */}
      {reassignModal.open && reassignModal.client && (
        <div className="modal-backdrop" onClick={closeReassignModal}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>Reassign Manager — {reassignModal.client.clientName}</h3>
              <button type="button" className="modal-close" onClick={closeReassignModal}>
                ×
              </button>
            </div>

            {reassignError && <div className="alert error">{reassignError}</div>}

            <form onSubmit={handleReassignManager} className="modal-form">
              <p className="modal-hint">
                Current manager: <strong>{reassignModal.client.managerName}</strong>. Only
                enabled employees with the Manager role can be assigned.
              </p>

              <div className="form-group">
                <label htmlFor="nextManagerId">New Manager *</label>
                <select
                  id="nextManagerId"
                  value={nextManagerId}
                  onChange={(e) => setNextManagerId(e.target.value)}
                  disabled={reassigning}
                >
                  {managers.map((m) => (
                    <option key={m.employeeId} value={m.employeeId}>
                      {m.fullName} ({m.employeeCode})
                      {m.employeeId === reassignModal.client.managerProfileId ? ' (Current)' : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div className="modal-actions">
                <button type="button" className="btn-secondary" onClick={closeReassignModal} disabled={reassigning}>
                  Cancel
                </button>
                <button type="submit" className="btn-primary" disabled={reassigning}>
                  {reassigning ? 'Reassigning...' : 'Reassign Manager'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Client Detail Modal */}
      {detailModal.open && detailModal.client && (
        <div
          className="modal-backdrop"
          onClick={() => setDetailModal({ open: false, client: null, loading: false })}
        >
          <div className="modal-card modal-wide" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>{detailModal.client.clientName}</h3>
              <button
                type="button"
                className="modal-close"
                onClick={() => setDetailModal({ open: false, client: null, loading: false })}
              >
                ×
              </button>
            </div>

            {detailModal.loading ? (
              <div className="empty-state">Refreshing details...</div>
            ) : (
              <div className="detail-grid">
                <div>
                  <span className="detail-label">Contact Person</span>
                  <div>{detailModal.client.contactPerson}</div>
                </div>
                <div>
                  <span className="detail-label">Status</span>
                  <div>{detailModal.client.active ? 'Active' : 'Inactive'}</div>
                </div>
                <div>
                  <span className="detail-label">Email</span>
                  <div>{detailModal.client.email || '—'}</div>
                </div>
                <div>
                  <span className="detail-label">Phone</span>
                  <div>{detailModal.client.phone || '—'}</div>
                </div>
                <div>
                  <span className="detail-label">Assigned Manager</span>
                  <div>{detailModal.client.managerName}</div>
                </div>
                <div>
                  <span className="detail-label">Client Deadline</span>
                  <div>{detailModal.client.deadlineDate || '—'}</div>
                </div>
                <div>
                  <span className="detail-label">Created By</span>
                  <div>@{detailModal.client.createdByUsername}</div>
                </div>
                <div className="detail-full">
                  <span className="detail-label">Address</span>
                  <div>{detailModal.client.address || '—'}</div>
                </div>
                <div className="detail-full">
                  <span className="detail-label">Description</span>
                  <div>{detailModal.client.description || '—'}</div>
                </div>
              </div>
            )}

            <div className="modal-actions" style={{ marginTop: 20 }}>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setDetailModal({ open: false, client: null, loading: false })}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
