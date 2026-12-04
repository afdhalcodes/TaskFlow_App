import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import AdminLayout from '../../components/AdminLayout';
import StitchIcon from '../../components/StitchIcon';
import { useAuth } from '../../context/AuthContext';
import { departmentService } from '../../services/departmentService';
import { employeeService } from '../../services/employeeService';
import { formatOptionWithRole } from '../../utils/hierarchyHelpers';
import './EmployeesPage.css';

const ASSIGNABLE_ROLES = [
  { value: 'ROLE_MANAGER', label: 'Manager' },
  { value: 'ROLE_TEAM_LEAD', label: 'Team Lead' },
  { value: 'ROLE_EMPLOYEE', label: 'Employee' },
];

const ALL_ROLES = [
  { value: 'ROLE_ADMIN', label: 'Admin' },
  ...ASSIGNABLE_ROLES,
];

function formatRole(role) {
  return role.replace('ROLE_', '').replace('_', ' ');
}

function getTodayDate() {
  return new Date().toISOString().slice(0, 10);
}

const INITIAL_FORM = {
  username: '',
  email: '',
  employeeCode: '',
  fullName: '',
  phone: '',
  designation: '',
  joiningDate: getTodayDate(),
  roleName: 'ROLE_EMPLOYEE',
  departmentIds: [],
  reportsToId: '',
};

export default function EmployeesPage() {
  const { user: currentUser } = useAuth();
  const [employees, setEmployees] = useState([]);
  const [allEnabledEmployees, setAllEnabledEmployees] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState('');
  const [banner, setBanner] = useState(null);

  // Server-backed Filters
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [deptFilter, setDeptFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL'); // ALL | true | false

  // Create / Edit Modal
  const [formModal, setFormModal] = useState({ open: false, mode: 'create', employee: null });
  const [form, setForm] = useState(INITIAL_FORM);
  const [formError, setFormError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [saving, setSaving] = useState(false);

  // Status toggle state
  const [togglingId, setTogglingId] = useState(null);

  // Detail Modal
  const [detailModal, setDetailModal] = useState({ open: false, employee: null, loading: false });

  const loadReferenceData = useCallback(async () => {
    const [deptList, enabledList] = await Promise.all([
      departmentService.getAll(),
      employeeService.getAll({ enabled: true }),
    ]);
    setDepartments(deptList);
    setAllEnabledEmployees(enabledList);
  }, []);

  const loadEmployees = useCallback(async () => {
    setPageError('');
    try {
      const list = await employeeService.getAll({
        search,
        role: roleFilter,
        departmentId: deptFilter,
        enabled: statusFilter,
      });
      setEmployees(list);
    } catch (err) {
      setPageError(err.message || 'Failed to load employees');
    } finally {
      setLoading(false);
    }
  }, [search, roleFilter, deptFilter, statusFilter]);

  useEffect(() => {
    loadReferenceData().catch(() => {});
  }, [loadReferenceData]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadEmployees();
    }, 180);
    return () => clearTimeout(timer);
  }, [loadEmployees]);

  const deptNameById = useMemo(() => {
    const map = new Map();
    for (const d of departments) {
      map.set(d.id, d.departmentName);
    }
    return map;
  }, [departments]);

  const activeDepartments = useMemo(
    () => departments.filter((d) => d.active),
    [departments]
  );

  const selectableDepartments = useMemo(() => {
    if (formModal.mode !== 'edit' || !formModal.employee) {
      return activeDepartments;
    }
    const existingIds = new Set(formModal.employee.departmentIds || []);
    return departments.filter((d) => d.active || existingIds.has(d.id));
  }, [departments, activeDepartments, formModal]);

  const selectableReportsTo = useMemo(() => {
    if (formModal.mode !== 'edit' || !formModal.employee) {
      return allEnabledEmployees;
    }
    return allEnabledEmployees.filter((e) => e.employeeId !== formModal.employee.employeeId);
  }, [allEnabledEmployees, formModal]);

  const openCreateModal = () => {
    setForm({
      ...INITIAL_FORM,
      joiningDate: getTodayDate(),
      departmentIds: activeDepartments.length === 1 ? [activeDepartments[0].id] : [],
    });
    setFormError('');
    setFieldErrors({});
    setFormModal({ open: true, mode: 'create', employee: null });
  };

  const openEditModal = (emp) => {
    const primaryRole = emp.roles?.[0] || 'ROLE_EMPLOYEE';
    setForm({
      username: emp.username,
      email: emp.email,
      employeeCode: emp.employeeCode,
      fullName: emp.fullName,
      phone: emp.phone || '',
      designation: emp.designation,
      joiningDate: emp.joiningDate,
      roleName: primaryRole,
      departmentIds: [...(emp.departmentIds || [])],
      reportsToId: emp.reportsToId != null ? String(emp.reportsToId) : '',
    });
    setFormError('');
    setFieldErrors({});
    setFormModal({ open: true, mode: 'edit', employee: emp });
  };

  const closeFormModal = () => {
    if (saving) return;
    setFormModal({ open: false, mode: 'create', employee: null });
  };

  const toggleDepartment = (deptId) => {
    setForm((prev) => {
      const exists = prev.departmentIds.includes(deptId);
      const next = exists
        ? prev.departmentIds.filter((id) => id !== deptId)
        : [...prev.departmentIds, deptId];
      return { ...prev, departmentIds: next };
    });
  };

  const editingTargetHasAdmin = Boolean(formModal.employee?.roles?.includes('ROLE_ADMIN'));
  const editingSelf = Boolean(formModal.employee && formModal.employee.userId === currentUser?.id);

  const validateForm = () => {
    const errs = {};
    const username = form.username.trim();
    const email = form.email.trim();
    const code = form.employeeCode.trim();
    const fullName = form.fullName.trim();
    const designation = form.designation.trim();

    if (username.length < 3 || username.length > 50) {
      errs.username = 'Username must be between 3 and 50 characters';
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      errs.email = 'Please provide a valid email address';
    }
    if (!code) errs.employeeCode = 'Employee code is required';
    if (!fullName) errs.fullName = 'Full name is required';
    if (form.phone && form.phone.trim().length > 20) {
      errs.phone = 'Phone cannot exceed 20 characters';
    }
    if (!designation) errs.designation = 'Designation is required';
    if (!form.joiningDate) errs.joiningDate = 'Joining date is required';
    if (!form.roleName) errs.roleNames = 'Select a role';
    if (form.roleName !== 'ROLE_ADMIN' && form.departmentIds.length === 0) {
      errs.departmentIds = 'Select at least one department';
    }

    return errs;
  };

  const handleSaveEmployee = async (e) => {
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
      const payload = {
        username: form.username.trim(),
        email: form.email.trim(),
        employeeCode: form.employeeCode.trim(),
        fullName: form.fullName.trim(),
        phone: form.phone.trim() ? form.phone.trim() : null,
        designation: form.designation.trim(),
        joiningDate: form.joiningDate,
        roleNames: [form.roleName],
        departmentIds: form.departmentIds,
        reportsToId: form.reportsToId ? Number(form.reportsToId) : null,
      };

      if (formModal.mode === 'create') {
        const res = await employeeService.create(payload);
        setBanner({
          type: res.credentialsEmailSent ? 'success' : 'warning',
          text: `${res.employee.fullName} (${res.employee.employeeCode}) — ${res.message}`,
        });
      } else {
        const updated = await employeeService.update(formModal.employee.employeeId, payload);
        setBanner({
          type: 'success',
          text: `Updated ${updated.fullName} (${updated.employeeCode}).`,
        });
      }

      setFormModal({ open: false, mode: 'create', employee: null });
      await Promise.all([loadEmployees(), loadReferenceData()]);
    } catch (err) {
      setFormError(err.message || 'Failed to save employee');
      if (err.validationErrors) {
        setFieldErrors(err.validationErrors);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (emp) => {
    setPageError('');
    setBanner(null);
    setTogglingId(emp.employeeId);
    try {
      const updated = await employeeService.updateStatus(emp.employeeId, !emp.enabled);
      setBanner({
        type: 'success',
        text: `${updated.fullName}'s account is now ${updated.enabled ? 'Enabled' : 'Disabled'}.`,
      });
      await Promise.all([loadEmployees(), loadReferenceData()]);
    } catch (err) {
      setPageError(err.message || 'Failed to update account status');
    } finally {
      setTogglingId(null);
    }
  };

  const openDetails = async (emp) => {
    setDetailModal({ open: true, employee: emp, loading: true });
    try {
      const fresh = await employeeService.getById(emp.employeeId);
      setDetailModal({ open: true, employee: fresh, loading: false });
    } catch {
      setDetailModal((prev) => ({ ...prev, loading: false }));
    }
  };

  return (
    <AdminLayout
      portal="admin"
      title="Departments & Employees"
      breadcrumb="Organization Setup"
      searchValue={search}
      onSearchChange={setSearch}
      searchPlaceholder="Filter by name, code, or role..."
      actions={
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <Link to="/admin/departments" className="btn-secondary" style={{ textDecoration: 'none' }}>
            Manage Departments
          </Link>
          <button type="button" className="btn-primary" onClick={openCreateModal}>
            <StitchIcon name="person_add" size={18} />
            <span>Create Employee</span>
          </button>
        </div>
      }
    >
      {banner && (
        <div className={`alert ${banner.type === 'warning' ? 'warning' : 'success'}`} role="status">
          <span>{banner.text}</span>
          <button type="button" className="alert-close" onClick={() => setBanner(null)}>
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

      {/* Top Department Summary Cards Strip (Stitch Screen 16) */}
      {departments.length > 0 && (
        <div style={{ marginBottom: 22 }}>
          <div className="toolbar" style={{ marginBottom: 12 }}>
            <h2 className="panel-title">Departments ({departments.length})</h2>
            <Link to="/admin/departments" className="btn-sm" style={{ textDecoration: 'none' }}>
              + New Department
            </Link>
          </div>
          <div className="dept-cards-grid" style={{ marginBottom: 0 }}>
            {departments.slice(0, 3).map((dept) => {
              const count = allEnabledEmployees.filter((e) =>
                (e.departmentIds || []).includes(dept.id)
              ).length;
              return (
                <button
                  key={dept.id}
                  type="button"
                  className="dept-summary-card"
                  style={{ textAlign: 'left', cursor: 'pointer' }}
                  onClick={() =>
                    setDeptFilter((prev) =>
                      String(prev) === String(dept.id) ? 'ALL' : String(dept.id)
                    )
                  }
                >
                  <div className="dept-summary-head">
                    <div>
                      <div className="dept-summary-title">{dept.departmentName}</div>
                      <div className="dept-summary-meta">
                        Head: {dept.departmentHeadName || 'Unassigned'} · {count} active
                      </div>
                    </div>
                    <span className={`status-badge ${dept.active ? 'active' : 'inactive'}`}>
                      {dept.active ? 'Active' : 'Inactive'}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Employee Directory Card (Stitch Screen 16) */}
      <div className="panel-card" style={{ padding: 0, overflow: 'hidden' }}>
        <div
          className="toolbar emp-toolbar"
          style={{ padding: '16px 20px', marginBottom: 0, borderBottom: '1px solid var(--border-default)' }}
        >
          <h2 className="panel-title" style={{ margin: 0 }}>
            Employee Directory ({employees.length})
          </h2>

          <div className="emp-filters">
            <select
              aria-label="Filter by role"
              className="filter-select"
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
            >
              <option value="ALL">All Roles</option>
              {ALL_ROLES.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by department"
              className="filter-select"
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
            >
              <option value="ALL">All Departments</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.departmentName} {!d.active ? '(Inactive)' : ''}
                </option>
              ))}
            </select>

            <div className="filter-pills" role="group" aria-label="Status filter">
              {[
                { key: 'ALL', label: 'All' },
                { key: 'true', label: 'Enabled' },
                { key: 'false', label: 'Disabled' },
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
          </div>
        </div>

        {loading ? (
          <div className="empty-state">Loading employees...</div>
        ) : employees.length === 0 ? (
          <div className="empty-state">No employees match your filter.</div>
        ) : (
          <div className="table-wrap" style={{ border: 'none' }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Employee</th>
                  <th>Code</th>
                  <th>Department</th>
                  <th>Manager</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th className="col-actions">Actions</th>
                </tr>
              </thead>
              <tbody>
                {employees.map((emp) => {
                  const isSelf = emp.userId === currentUser?.id;
                  return (
                    <tr key={emp.employeeId}>
                      <td>
                        <div className="dept-name">{emp.fullName}</div>
                        <div className="dept-desc">{emp.email}</div>
                      </td>
                      <td>
                        <code className="emp-code">{emp.employeeCode}</code>
                      </td>
                      <td>
                        <div className="chip-row">
                          {(emp.departmentIds || []).map((dId) => (
                            <span key={dId} className="dept-chip">
                              {deptNameById.get(dId) || `Dept #${dId}`}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="text-muted">
                        {emp.reportsToName || '—'}
                      </td>
                      <td>
                        <div className="chip-row">
                          {(emp.roles || []).map((role) => (
                            <span key={role} className={`role-chip ${role.toLowerCase()}`}>
                              {formatRole(role)}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td>
                        <div className="status-stack">
                          <span className={`status-badge ${emp.enabled ? 'active' : 'inactive'}`}>
                            {emp.enabled ? 'Active' : 'Disabled'}
                          </span>
                          {emp.mustChangePassword && (
                            <span className="temp-pwd-badge">Temp Password</span>
                          )}
                        </div>
                      </td>
                      <td className="col-actions">
                        <div className="action-row">
                          <button
                            type="button"
                            className="btn-sm"
                            onClick={() => openDetails(emp)}
                          >
                            View
                          </button>
                          <button
                            type="button"
                            className="btn-sm"
                            onClick={() => openEditModal(emp)}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            className={`btn-sm ${emp.enabled ? 'btn-warn' : 'btn-ok'}`}
                            disabled={togglingId === emp.employeeId || (isSelf && emp.enabled)}
                            title={isSelf && emp.enabled ? 'You cannot disable your own account' : ''}
                            onClick={() => handleToggleStatus(emp)}
                          >
                            {togglingId === emp.employeeId
                              ? 'Updating...'
                              : emp.enabled
                                ? 'Disable'
                                : 'Enable'}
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

      {/* Create / Edit Employee Modal */}
      {formModal.open && (
        <div className="modal-backdrop" onClick={closeFormModal}>
          <div className="modal-card modal-wide" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>
                {formModal.mode === 'create'
                  ? 'Provision New Employee'
                  : `Edit Employee — ${formModal.employee.fullName}`}
              </h3>
              <button type="button" className="modal-close" onClick={closeFormModal}>
                ×
              </button>
            </div>

            {formError && <div className="alert error">{formError}</div>}

            <form onSubmit={handleSaveEmployee} className="modal-form" noValidate>
              <div className="form-grid-2">
                <div className="form-group">
                  <label htmlFor="fullName">Full Name *</label>
                  <input
                    id="fullName"
                    type="text"
                    maxLength={150}
                    placeholder="e.g. Sarah Jenkins"
                    value={form.fullName}
                    onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                    disabled={saving}
                  />
                  {fieldErrors.fullName && (
                    <span className="field-error">{fieldErrors.fullName}</span>
                  )}
                </div>

                <div className="form-group">
                  <label htmlFor="employeeCode">Employee Code *</label>
                  <input
                    id="employeeCode"
                    type="text"
                    maxLength={30}
                    placeholder="e.g. EMP021"
                    value={form.employeeCode}
                    onChange={(e) => setForm({ ...form, employeeCode: e.target.value })}
                    disabled={saving}
                  />
                  {fieldErrors.employeeCode && (
                    <span className="field-error">{fieldErrors.employeeCode}</span>
                  )}
                </div>

                <div className="form-group">
                  <label htmlFor="username">Username *</label>
                  <input
                    id="username"
                    type="text"
                    maxLength={50}
                    placeholder="e.g. emp.sarah"
                    value={form.username}
                    onChange={(e) => setForm({ ...form, username: e.target.value })}
                    disabled={saving}
                  />
                  {fieldErrors.username && (
                    <span className="field-error">{fieldErrors.username}</span>
                  )}
                </div>

                <div className="form-group">
                  <label htmlFor="email">Work Email *</label>
                  <input
                    id="email"
                    type="email"
                    maxLength={150}
                    placeholder="sarah@taskflow.local"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    disabled={saving}
                  />
                  {fieldErrors.email && (
                    <span className="field-error">{fieldErrors.email}</span>
                  )}
                </div>

                <div className="form-group">
                  <label htmlFor="designation">Designation *</label>
                  <input
                    id="designation"
                    type="text"
                    maxLength={100}
                    placeholder="e.g. Video Editor"
                    value={form.designation}
                    onChange={(e) => setForm({ ...form, designation: e.target.value })}
                    disabled={saving}
                  />
                  {fieldErrors.designation && (
                    <span className="field-error">{fieldErrors.designation}</span>
                  )}
                </div>

                <div className="form-group">
                  <label htmlFor="phone">Phone</label>
                  <input
                    id="phone"
                    type="text"
                    maxLength={20}
                    placeholder="+91-9800000021"
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    disabled={saving}
                  />
                  {fieldErrors.phone && (
                    <span className="field-error">{fieldErrors.phone}</span>
                  )}
                </div>

                <div className="form-group">
                  <label htmlFor="joiningDate">Joining Date *</label>
                  <input
                    id="joiningDate"
                    type="date"
                    value={form.joiningDate}
                    onChange={(e) => setForm({ ...form, joiningDate: e.target.value })}
                    disabled={saving}
                  />
                  {fieldErrors.joiningDate && (
                    <span className="field-error">{fieldErrors.joiningDate}</span>
                  )}
                </div>

                <div className="form-group">
                  <label htmlFor="reportsToId">Reports To (Optional)</label>
                  <select
                    id="reportsToId"
                    value={form.reportsToId}
                    onChange={(e) => setForm({ ...form, reportsToId: e.target.value })}
                    disabled={saving}
                  >
                    <option value="">— No Reporting Manager —</option>
                    {selectableReportsTo.map((emp) => (
                      <option key={emp.employeeId} value={emp.employeeId}>
                        {formatOptionWithRole(emp, { includeCode: true })}
                      </option>
                    ))}
                  </select>
                  {fieldErrors.reportsToId && (
                    <span className="field-error">{fieldErrors.reportsToId}</span>
                  )}
                </div>
              </div>

              <div className="form-group">
                <label>
                  Role * (Single role per user
                  {!editingTargetHasAdmin ? ' — Admin cannot be assigned here' : ''})
                </label>
                <div className="checkbox-grid">
                  {editingTargetHasAdmin && (
                    <label className="checkbox-pill">
                      <input
                        type="radio"
                        name="employeeRole"
                        value="ROLE_ADMIN"
                        checked={form.roleName === 'ROLE_ADMIN'}
                        onChange={(e) => setForm({ ...form, roleName: e.target.value })}
                        disabled={saving || editingSelf}
                      />
                      <span>Admin</span>
                    </label>
                  )}
                  {ASSIGNABLE_ROLES.map((role) => (
                    <label key={role.value} className="checkbox-pill">
                      <input
                        type="radio"
                        name="employeeRole"
                        value={role.value}
                        checked={form.roleName === role.value}
                        onChange={(e) => setForm({ ...form, roleName: e.target.value })}
                        disabled={saving || (editingTargetHasAdmin && editingSelf)}
                      />
                      <span>{role.label}</span>
                    </label>
                  ))}
                </div>
                {fieldErrors.roleNames && (
                  <span className="field-error">{fieldErrors.roleNames}</span>
                )}
              </div>

              <div className="form-group">
                <label>Departments {form.roleName === 'ROLE_ADMIN' ? '(Optional)' : '*'}</label>
                {selectableDepartments.length === 0 ? (
                  <span className="field-error">
                    No active departments found.
                    {form.roleName !== 'ROLE_ADMIN' &&
                      ' Activate or create a department first.'}
                  </span>
                ) : (
                  <div className="checkbox-grid">
                    {selectableDepartments.map((dept) => (
                      <label key={dept.id} className="checkbox-pill">
                        <input
                          type="checkbox"
                          checked={form.departmentIds.includes(dept.id)}
                          onChange={() => toggleDepartment(dept.id)}
                          disabled={saving}
                        />
                        <span>
                          {dept.departmentName}
                          {!dept.active ? ' (Inactive)' : ''}
                        </span>
                      </label>
                    ))}
                  </div>
                )}
                {fieldErrors.departmentIds && (
                  <span className="field-error">{fieldErrors.departmentIds}</span>
                )}
              </div>

              {formModal.mode === 'create' && (
                <p className="modal-hint">
                  A temporary password will be generated automatically and emailed to the employee.
                </p>
              )}

              <div className="modal-actions">
                <button type="button" className="btn-secondary" onClick={closeFormModal} disabled={saving}>
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn-primary"
                  disabled={
                    saving ||
                    (form.roleName !== 'ROLE_ADMIN' && selectableDepartments.length === 0)
                  }
                >
                  {saving
                    ? 'Saving...'
                    : formModal.mode === 'create'
                      ? 'Create Employee'
                      : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Employee Detail Modal */}
      {detailModal.open && detailModal.employee && (
        <div
          className="modal-backdrop"
          onClick={() => setDetailModal({ open: false, employee: null, loading: false })}
        >
          <div className="modal-card modal-wide" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>
                {detailModal.employee.fullName} ({detailModal.employee.employeeCode})
              </h3>
              <button
                type="button"
                className="modal-close"
                onClick={() => setDetailModal({ open: false, employee: null, loading: false })}
              >
                ×
              </button>
            </div>

            {detailModal.loading ? (
              <div className="empty-state">Refreshing details...</div>
            ) : (
              <div className="detail-grid">
                <div>
                  <span className="detail-label">Username</span>
                  <div>@{detailModal.employee.username}</div>
                </div>
                <div>
                  <span className="detail-label">Email</span>
                  <div>{detailModal.employee.email}</div>
                </div>
                <div>
                  <span className="detail-label">Phone</span>
                  <div>{detailModal.employee.phone || '—'}</div>
                </div>
                <div>
                  <span className="detail-label">Designation</span>
                  <div>{detailModal.employee.designation}</div>
                </div>
                <div>
                  <span className="detail-label">Joining Date</span>
                  <div>{detailModal.employee.joiningDate}</div>
                </div>
                <div>
                  <span className="detail-label">Reports To</span>
                  <div>{detailModal.employee.reportsToName || '—'}</div>
                </div>
                <div>
                  <span className="detail-label">Role</span>
                  <div className="chip-row">
                    {(detailModal.employee.roles || []).map((role) => (
                      <span key={role} className={`role-chip ${role.toLowerCase()}`}>
                        {formatRole(role)}
                      </span>
                    ))}
                  </div>
                </div>
                <div>
                  <span className="detail-label">Departments</span>
                  <div className="chip-row">
                    {(detailModal.employee.departmentIds || []).map((dId) => (
                      <span key={dId} className="dept-chip">
                        {deptNameById.get(dId) || `Dept #${dId}`}
                      </span>
                    ))}
                  </div>
                </div>
                <div>
                  <span className="detail-label">Account Status</span>
                  <div>{detailModal.employee.enabled ? 'Enabled' : 'Disabled'}</div>
                </div>
                <div>
                  <span className="detail-label">Password Change Required</span>
                  <div>{detailModal.employee.mustChangePassword ? 'Yes (First Login)' : 'No'}</div>
                </div>
              </div>
            )}

            <div className="modal-actions" style={{ marginTop: 20 }}>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setDetailModal({ open: false, employee: null, loading: false })}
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
