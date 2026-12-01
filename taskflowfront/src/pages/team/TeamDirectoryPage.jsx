import { useCallback, useEffect, useMemo, useState } from 'react';
import AdminLayout from '../../components/AdminLayout';
import { departmentService } from '../../services/departmentService';
import { employeeService } from '../../services/employeeService';
import '../admin/EmployeesPage.css';

function formatRole(role) {
  return role.replace('ROLE_', '').replace('_', ' ');
}

export default function TeamDirectoryPage({ portal = 'manager' }) {
  const isManager = portal === 'manager';

  const [employees, setEmployees] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Server-backed filters
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [deptFilter, setDeptFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [reportsToFilter, setReportsToFilter] = useState('ALL');

  const [detailModal, setDetailModal] = useState({ open: false, employee: null });

  useEffect(() => {
    departmentService
      .getAll()
      .then(setDepartments)
      .catch(() => {});
  }, []);

  const loadDirectory = useCallback(async () => {
    setError('');
    try {
      const list = await employeeService.getAll({
        search,
        role: isManager ? roleFilter : 'ALL',
        departmentId: deptFilter,
        enabled: statusFilter,
        reportsToId: reportsToFilter,
      });
      setEmployees(list);
    } catch (err) {
      setError(err.message || 'Failed to load team directory');
    } finally {
      setLoading(false);
    }
  }, [search, isManager, roleFilter, deptFilter, statusFilter, reportsToFilter]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadDirectory();
    }, 180);
    return () => clearTimeout(timer);
  }, [loadDirectory]);

  const deptNameById = useMemo(() => {
    const map = new Map();
    for (const d of departments) {
      map.set(d.id, d.departmentName);
    }
    return map;
  }, [departments]);

  const reportingHeads = useMemo(() => {
    const map = new Map();
    for (const emp of employees) {
      if (emp.reportsToId && emp.reportsToName) {
        map.set(emp.reportsToId, emp.reportsToName);
      }
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [employees]);

  return (
    <AdminLayout
      portal={portal}
      title="Team Directory"
      subtitle={
        isManager
          ? 'View and filter Team Leads and Employees across active departments'
          : 'View and filter Employees across active departments'
      }
    >
      <div className="kpi-grid">
        <div className="kpi-card">
          <span className="kpi-label">Visible Members</span>
          <strong className="kpi-value">{employees.length}</strong>
        </div>
        {isManager && (
          <div className="kpi-card">
            <span className="kpi-label">Team Leads</span>
            <strong className="kpi-value">
              {employees.filter((e) => (e.roles || []).includes('ROLE_TEAM_LEAD')).length}
            </strong>
          </div>
        )}
        <div className="kpi-card">
          <span className="kpi-label">Employees</span>
          <strong className="kpi-value">
            {employees.filter((e) => (e.roles || []).includes('ROLE_EMPLOYEE')).length}
          </strong>
        </div>
      </div>

      {error && (
        <div className="alert error" role="alert">
          <span>{error}</span>
          <button type="button" className="alert-close" onClick={() => setError('')}>
            ×
          </button>
        </div>
      )}

      <div className="panel-card">
        <div className="toolbar emp-toolbar">
          <input
            type="search"
            className="search-input"
            placeholder="Search name, code, email, or designation..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />

          <div className="emp-filters">
            {isManager && (
              <select
                aria-label="Filter by role"
                className="filter-select"
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value)}
              >
                <option value="ALL">All Visible Roles</option>
                <option value="ROLE_TEAM_LEAD">Team Lead</option>
                <option value="ROLE_EMPLOYEE">Employee</option>
              </select>
            )}

            <select
              aria-label="Filter by department"
              className="filter-select"
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
            >
              <option value="ALL">All Departments</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.departmentName}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by reporting manager"
              className="filter-select"
              value={reportsToFilter}
              onChange={(e) => setReportsToFilter(e.target.value)}
            >
              <option value="ALL">All Reporting Lines</option>
              {reportingHeads.map((h) => (
                <option key={h.id} value={h.id}>
                  Reports to {h.name}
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
          <div className="empty-state">Loading directory...</div>
        ) : employees.length === 0 ? (
          <div className="empty-state">No team members match your filter.</div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Member</th>
                  <th>Designation</th>
                  <th>Roles</th>
                  <th>Departments</th>
                  <th>Reports To</th>
                  <th>Status</th>
                  <th className="col-actions">Details</th>
                </tr>
              </thead>
              <tbody>
                {employees.map((emp) => (
                  <tr key={emp.employeeId}>
                    <td>
                      <div className="emp-primary">
                        <strong>{emp.fullName}</strong>
                        <code className="emp-code">{emp.employeeCode}</code>
                      </div>
                      <div className="emp-secondary">{emp.email}</div>
                    </td>
                    <td>{emp.designation}</td>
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
                      <div className="chip-row">
                        {(emp.departmentIds || []).map((dId) => (
                          <span key={dId} className="dept-chip">
                            {deptNameById.get(dId) || `Dept #${dId}`}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td>
                      {emp.reportsToName || <span className="muted-italic">—</span>}
                    </td>
                    <td>
                      <span className={`status-badge ${emp.enabled ? 'active' : 'inactive'}`}>
                        {emp.enabled ? 'Enabled' : 'Disabled'}
                      </span>
                    </td>
                    <td className="col-actions">
                      <button
                        type="button"
                        className="btn-sm"
                        onClick={() => setDetailModal({ open: true, employee: emp })}
                      >
                        View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {detailModal.open && detailModal.employee && (
        <div
          className="modal-backdrop"
          onClick={() => setDetailModal({ open: false, employee: null })}
        >
          <div className="modal-card modal-wide" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>
                {detailModal.employee.fullName} ({detailModal.employee.employeeCode})
              </h3>
              <button
                type="button"
                className="modal-close"
                onClick={() => setDetailModal({ open: false, employee: null })}
              >
                ×
              </button>
            </div>
            <div className="detail-grid">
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
                <span className="detail-label">Departments</span>
                <div className="chip-row">
                  {(detailModal.employee.departmentIds || []).map((dId) => (
                    <span key={dId} className="dept-chip">
                      {deptNameById.get(dId) || `Dept #${dId}`}
                    </span>
                  ))}
                </div>
              </div>
            </div>
            <div className="modal-actions" style={{ marginTop: 20 }}>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setDetailModal({ open: false, employee: null })}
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