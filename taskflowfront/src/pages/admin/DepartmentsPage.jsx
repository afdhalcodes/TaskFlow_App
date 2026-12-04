import { useCallback, useEffect, useMemo, useState } from 'react';
import AdminLayout from '../../components/AdminLayout';
import StitchIcon from '../../components/StitchIcon';
import { departmentService } from '../../services/departmentService';
import { employeeService } from '../../services/employeeService';
import './DepartmentsPage.css';

export default function DepartmentsPage() {
  const [departments, setDepartments] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState('');
  const [banner, setBanner] = useState('');

  // Search & filter
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL'); // ALL | ACTIVE | INACTIVE

  // Create / Edit modal
  const [formModal, setFormModal] = useState({ open: false, mode: 'create', dept: null });
  const [deptName, setDeptName] = useState('');
  const [deptDesc, setDeptDesc] = useState('');
  const [formError, setFormError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [saving, setSaving] = useState(false);

  // Assign Head modal
  const [headModal, setHeadModal] = useState({ open: false, dept: null });
  const [selectedHeadId, setSelectedHeadId] = useState('');
  const [headError, setHeadError] = useState('');
  const [savingHead, setSavingHead] = useState(false);

  // Members modal
  const [membersModal, setMembersModal] = useState({ open: false, dept: null });

  // Status toggling tracker
  const [togglingId, setTogglingId] = useState(null);

  const loadData = useCallback(async () => {
    setPageError('');
    try {
      const [deptList, empList] = await Promise.all([
        departmentService.getAll(),
        employeeService.getAll(),
      ]);
      setDepartments(deptList);
      setEmployees(empList);
    } catch (err) {
      setPageError(err.message || 'Failed to load departments');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const membersByDeptId = useMemo(() => {
    const map = new Map();
    for (const emp of employees) {
      for (const dId of emp.departmentIds || []) {
        if (!map.has(dId)) map.set(dId, []);
        map.get(dId).push(emp);
      }
    }
    return map;
  }, [employees]);

  const filteredDepartments = useMemo(() => {
    const q = search.trim().toLowerCase();
    return departments.filter((dept) => {
      if (statusFilter === 'ACTIVE' && !dept.active) return false;
      if (statusFilter === 'INACTIVE' && dept.active) return false;
      if (!q) return true;
      return (
        dept.departmentName.toLowerCase().includes(q) ||
        (dept.description || '').toLowerCase().includes(q) ||
        (dept.departmentHeadName || '').toLowerCase().includes(q)
      );
    });
  }, [departments, search, statusFilter]);

  const stats = useMemo(() => {
    const total = departments.length;
    const activeCount = departments.filter((d) => d.active).length;
    const withHead = departments.filter((d) => d.departmentHeadId != null).length;
    return {
      total,
      active: activeCount,
      inactive: total - activeCount,
      withHead,
    };
  }, [departments]);

  const openCreateModal = () => {
    setFormModal({ open: true, mode: 'create', dept: null });
    setDeptName('');
    setDeptDesc('');
    setFormError('');
    setFieldErrors({});
  };

  const openEditModal = (dept) => {
    setFormModal({ open: true, mode: 'edit', dept });
    setDeptName(dept.departmentName);
    setDeptDesc(dept.description || '');
    setFormError('');
    setFieldErrors({});
  };

  const closeFormModal = () => {
    if (saving) return;
    setFormModal({ open: false, mode: 'create', dept: null });
  };

  const handleSaveDepartment = async (e) => {
    e.preventDefault();
    setFormError('');
    setFieldErrors({});

    const trimmedName = deptName.trim();
    const nextErrors = {};
    if (!trimmedName) {
      nextErrors.departmentName = 'Department name is required';
    } else if (trimmedName.length > 100) {
      nextErrors.departmentName = 'Department name cannot exceed 100 characters';
    }
    if (deptDesc.length > 500) {
      nextErrors.description = 'Description cannot exceed 500 characters';
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setSaving(true);
    try {
      const descriptionPayload = deptDesc.trim() ? deptDesc.trim() : null;
      if (formModal.mode === 'create') {
        const created = await departmentService.create(trimmedName, descriptionPayload);
        setBanner(`Department "${created.departmentName}" created.`);
      } else {
        const updated = await departmentService.update(
          formModal.dept.id,
          trimmedName,
          descriptionPayload
        );
        setBanner(`Department "${updated.departmentName}" updated.`);
      }
      setFormModal({ open: false, mode: 'create', dept: null });
      await loadData();
    } catch (err) {
      setFormError(err.message || 'Unable to save department');
      if (err.validationErrors) {
        setFieldErrors(err.validationErrors);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (dept) => {
    setPageError('');
    setBanner('');
    setTogglingId(dept.id);
    try {
      const updated = await departmentService.updateStatus(dept.id, !dept.active);
      setBanner(
        `Department "${updated.departmentName}" is now ${updated.active ? 'Active' : 'Inactive'}.`
      );
      await loadData();
    } catch (err) {
      setPageError(err.message || 'Failed to update department status');
    } finally {
      setTogglingId(null);
    }
  };

  const openHeadModal = (dept) => {
    setHeadModal({ open: true, dept });
    setSelectedHeadId(dept.departmentHeadId != null ? String(dept.departmentHeadId) : '');
    setHeadError('');
  };

  const closeHeadModal = () => {
    if (savingHead) return;
    setHeadModal({ open: false, dept: null });
  };

  const handleSaveHead = async (e) => {
    e.preventDefault();
    setHeadError('');
    setSavingHead(true);
    try {
      const employeeId = selectedHeadId === '' ? null : Number(selectedHeadId);
      const updated = await departmentService.updateHead(headModal.dept.id, employeeId);
      setBanner(
        updated.departmentHeadName
          ? `Assigned "${updated.departmentHeadName}" as head of "${updated.departmentName}".`
          : `Removed department head from "${updated.departmentName}".`
      );
      setHeadModal({ open: false, dept: null });
      await loadData();
    } catch (err) {
      setHeadError(err.message || 'Unable to update department head');
    } finally {
      setSavingHead(false);
    }
  };

  const headCandidates = useMemo(() => {
    if (!headModal.dept) return [];
    return membersByDeptId.get(headModal.dept.id) || [];
  }, [headModal.dept, membersByDeptId]);

  const modalMembers = useMemo(() => {
    if (!membersModal.dept) return [];
    return membersByDeptId.get(membersModal.dept.id) || [];
  }, [membersModal.dept, membersByDeptId]);

  return (
    <AdminLayout
      portal="admin"
      title="Departments"
      breadcrumb="Organization Setup"
      searchValue={search}
      onSearchChange={setSearch}
      searchPlaceholder="Search departments or heads..."
      actions={
        <button type="button" className="btn-primary" onClick={openCreateModal}>
          <StitchIcon name="add" size={18} />
          <span>New Department</span>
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

      {/* Filter Row */}
      <div className="toolbar" style={{ marginBottom: 18 }}>
        <div className="filter-pills" role="group" aria-label="Status filter">
          {[
            { key: 'ALL', label: `All (${stats.total})` },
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
        <span className="emp-secondary font-mono">
          {stats.withHead} / {stats.total} with assigned head
        </span>
      </div>

      {/* Stitch Department Cards Grid (Screen 16) */}
      {!loading && filteredDepartments.length > 0 && (
        <div className="dept-cards-grid">
          {filteredDepartments.map((dept) => {
            const members = membersByDeptId.get(dept.id) || [];
            return (
              <article key={dept.id} className="dept-summary-card">
                <div className="dept-summary-head">
                  <div>
                    <div className="dept-summary-title">{dept.departmentName}</div>
                    <div className="dept-summary-meta">
                      Head: {dept.departmentHeadName || 'Unassigned'} · {members.length}{' '}
                      {members.length === 1 ? 'member' : 'members'}
                    </div>
                  </div>
                  <span className={`status-badge ${dept.active ? 'active' : 'inactive'}`}>
                    {dept.active ? 'Active' : 'Inactive'}
                  </span>
                </div>

                <div className="action-row" style={{ flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn-sm"
                    onClick={() => setMembersModal({ open: true, dept })}
                  >
                    Members ({members.length})
                  </button>
                  <button
                    type="button"
                    className="btn-sm"
                    onClick={() => openHeadModal(dept)}
                  >
                    {dept.departmentHeadId ? 'Change Head' : 'Assign Head'}
                  </button>
                  <button
                    type="button"
                    className="btn-sm"
                    onClick={() => openEditModal(dept)}
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    className={`btn-sm ${dept.active ? 'btn-warn' : 'btn-ok'}`}
                    disabled={togglingId === dept.id}
                    onClick={() => handleToggleStatus(dept)}
                  >
                    {togglingId === dept.id
                      ? 'Updating...'
                      : dept.active
                        ? 'Deactivate'
                        : 'Activate'}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Full Table View */}
      <div className="panel-card" style={{ padding: 0, overflow: 'hidden' }}>
        {loading ? (
          <div className="empty-state">Loading departments...</div>
        ) : filteredDepartments.length === 0 ? (
          <div className="empty-state">No departments match your filter.</div>
        ) : (
          <div className="table-wrap" style={{ border: 'none' }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Department</th>
                  <th>Department Head</th>
                  <th>Members</th>
                  <th>Status</th>
                  <th className="col-actions">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredDepartments.map((dept) => {
                  const members = membersByDeptId.get(dept.id) || [];
                  return (
                    <tr key={dept.id}>
                      <td>
                        <div className="dept-name">{dept.departmentName}</div>
                        <div className="dept-desc">
                          {dept.description || <span className="muted-italic">No description</span>}
                        </div>
                      </td>
                      <td>
                        {dept.departmentHeadName ? (
                          <span className="head-name">{dept.departmentHeadName}</span>
                        ) : (
                          <span className="muted-italic">Unassigned</span>
                        )}
                      </td>
                      <td>
                        <button
                          type="button"
                          className="link-btn font-mono"
                          onClick={() => setMembersModal({ open: true, dept })}
                        >
                          {members.length} {members.length === 1 ? 'member' : 'members'}
                        </button>
                      </td>
                      <td>
                        <span className={`status-badge ${dept.active ? 'active' : 'inactive'}`}>
                          {dept.active ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td className="col-actions">
                        <div className="action-row">
                          <button
                            type="button"
                            className="btn-sm"
                            onClick={() => openEditModal(dept)}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            className="btn-sm"
                            onClick={() => openHeadModal(dept)}
                          >
                            {dept.departmentHeadId ? 'Change Head' : 'Assign Head'}
                          </button>
                          <button
                            type="button"
                            className={`btn-sm ${dept.active ? 'btn-warn' : 'btn-ok'}`}
                            disabled={togglingId === dept.id}
                            onClick={() => handleToggleStatus(dept)}
                          >
                            {togglingId === dept.id
                              ? 'Updating...'
                              : dept.active
                                ? 'Deactivate'
                                : 'Activate'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create / Edit Modal */}
      {formModal.open && (
        <div className="modal-backdrop" onClick={closeFormModal}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>{formModal.mode === 'create' ? 'Create Department' : 'Edit Department'}</h3>
              <button type="button" className="modal-close" onClick={closeFormModal}>
                ×
              </button>
            </div>

            {formError && <div className="alert error">{formError}</div>}

            <form onSubmit={handleSaveDepartment} className="modal-form" noValidate>
              <div className="form-group">
                <label htmlFor="deptName">Department Name *</label>
                <input
                  id="deptName"
                  type="text"
                  maxLength={100}
                  placeholder="e.g. Video Editing"
                  value={deptName}
                  onChange={(e) => setDeptName(e.target.value)}
                  disabled={saving}
                />
                {fieldErrors.departmentName && (
                  <span className="field-error">{fieldErrors.departmentName}</span>
                )}
              </div>

              <div className="form-group">
                <label htmlFor="deptDesc">Description</label>
                <textarea
                  id="deptDesc"
                  rows={3}
                  maxLength={500}
                  placeholder="Brief overview of the department's responsibilities"
                  value={deptDesc}
                  onChange={(e) => setDeptDesc(e.target.value)}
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
                  {saving ? 'Saving...' : formModal.mode === 'create' ? 'Create' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Assign / Change Head Modal */}
      {headModal.open && headModal.dept && (
        <div className="modal-backdrop" onClick={closeHeadModal}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>Department Head — {headModal.dept.departmentName}</h3>
              <button type="button" className="modal-close" onClick={closeHeadModal}>
                ×
              </button>
            </div>

            {headError && <div className="alert error">{headError}</div>}

            <form onSubmit={handleSaveHead} className="modal-form">
              <p className="modal-hint">
                Only employees assigned to <strong>{headModal.dept.departmentName}</strong> can be
                selected as its department head.
              </p>

              <div className="form-group">
                <label htmlFor="headSelect">Select Employee</label>
                <select
                  id="headSelect"
                  value={selectedHeadId}
                  onChange={(e) => setSelectedHeadId(e.target.value)}
                  disabled={savingHead}
                >
                  <option value="">— No Department Head (Unassign) —</option>
                  {headCandidates.map((emp) => (
                    <option key={emp.employeeId} value={emp.employeeId}>
                      {emp.fullName} ({emp.employeeCode}) — {emp.designation}
                      {!emp.enabled ? ' [Disabled]' : ''}
                    </option>
                  ))}
                </select>
                {headCandidates.length === 0 && (
                  <span className="field-hint">
                    No employees currently belong to this department.
                  </span>
                )}
              </div>

              <div className="modal-actions">
                <button type="button" className="btn-secondary" onClick={closeHeadModal} disabled={savingHead}>
                  Cancel
                </button>
                <button type="submit" className="btn-primary" disabled={savingHead}>
                  {savingHead ? 'Saving...' : 'Update Head'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Members Modal */}
      {membersModal.open && membersModal.dept && (
        <div className="modal-backdrop" onClick={() => setMembersModal({ open: false, dept: null })}>
          <div className="modal-card modal-wide" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>Members — {membersModal.dept.departmentName}</h3>
              <button
                type="button"
                className="modal-close"
                onClick={() => setMembersModal({ open: false, dept: null })}
              >
                ×
              </button>
            </div>

            {modalMembers.length === 0 ? (
              <div className="empty-state">No employees assigned to this department yet.</div>
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Code</th>
                      <th>Name</th>
                      <th>Designation</th>
                      <th>Roles</th>
                      <th>Account</th>
                    </tr>
                  </thead>
                  <tbody>
                    {modalMembers.map((emp) => (
                      <tr key={emp.employeeId}>
                        <td><code>{emp.employeeCode}</code></td>
                        <td>
                          {emp.fullName}
                          {membersModal.dept.departmentHeadId === emp.employeeId && (
                            <span className="head-tag">Head</span>
                          )}
                        </td>
                        <td>{emp.designation}</td>
                        <td>{(emp.roles || []).map((r) => r.replace('ROLE_', '')).join(', ')}</td>
                        <td>
                          <span className={`status-badge ${emp.enabled ? 'active' : 'inactive'}`}>
                            {emp.enabled ? 'Enabled' : 'Disabled'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="modal-actions" style={{ marginTop: 16 }}>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setMembersModal({ open: false, dept: null })}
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
