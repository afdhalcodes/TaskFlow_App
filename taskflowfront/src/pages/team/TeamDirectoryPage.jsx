import { useCallback, useEffect, useMemo, useState } from 'react';
import AdminLayout from '../../components/AdminLayout';
import { departmentService } from '../../services/departmentService';
import { employeeService } from '../../services/employeeService';
import { taskService } from '../../services/taskService';
import '../admin/EmployeesPage.css';
import '../clients/ClientsPage.css';

function formatRole(role) {
  return role.replace('ROLE_', '').replace('_', ' ');
}

function getInitials(name = '') {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'TM';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export default function TeamDirectoryPage({ portal = 'manager' }) {
  const isManager = portal === 'manager';

  const [employees, setEmployees] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [tasks, setTasks] = useState([]);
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
    Promise.all([
      departmentService.getAll().catch(() => []),
      taskService.getAll().catch(() => []),
    ]).then(([depts, taskList]) => {
      setDepartments(depts);
      setTasks(taskList);
    });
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

  const activeTaskCountByEmployee = useMemo(() => {
    const map = new Map();
    for (const t of tasks) {
      if (t.status !== 'COMPLETED' && t.status !== 'CANCELLED') {
        map.set(t.assignedToProfileId, (map.get(t.assignedToProfileId) || 0) + 1);
      }
    }
    return map;
  }, [tasks]);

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
      breadcrumb="Team Directory"
      searchValue={search}
      onSearchChange={setSearch}
      searchPlaceholder="Search team members..."
    >
      {error && (
        <div className="alert error" role="alert">
          <span>{error}</span>
          <button type="button" className="alert-close" onClick={() => setError('')}>
            ×
          </button>
        </div>
      )}

      {/* Filter Toolbar */}
      <div className="toolbar" style={{ marginBottom: 20 }}>
        <div className="filter-pills" role="group" aria-label="Status filter">
          {[
            { key: 'ALL', label: `All (${employees.length})` },
            { key: 'true', label: 'Active' },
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
        </div>
      </div>

      {/* Stitch 3-Column Team Member Cards Grid (Screen 15) */}
      {loading ? (
        <div className="panel-card">
          <div className="empty-state">Loading directory...</div>
        </div>
      ) : employees.length === 0 ? (
        <div className="panel-card">
          <div className="empty-state">No team members match your filter.</div>
        </div>
      ) : (
        <div className="stitch-campaigns-grid">
          {employees.map((emp) => {
            const activeCount = activeTaskCountByEmployee.get(emp.employeeId) || 0;
            const capacityPct = Math.min(100, Math.round((activeCount / 10) * 100));
            return (
              <button
                key={emp.employeeId}
                type="button"
                className="stitch-campaign-card"
                onClick={() => setDetailModal({ open: true, employee: emp })}
              >
                <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                      <div
                        className="sidebar-avatar"
                        style={{ width: 40, height: 40, fontSize: 13 }}
                      >
                        {getInitials(emp.fullName)}
                      </div>
                      <div style={{ minWidth: 0 }}>
                        <div className="dept-name">{emp.fullName}</div>
                        <div className="dept-desc font-mono" style={{ fontSize: 12 }}>
                          {emp.designation} · {emp.employeeCode}
                        </div>
                      </div>
                    </div>
                    <span className={`status-badge ${emp.enabled ? 'active' : 'inactive'}`}>
                      {emp.enabled ? 'Active' : 'Disabled'}
                    </span>
                  </div>

                  <div className="chip-row">
                    {(emp.roles || []).map((role) => (
                      <span key={role} className={`role-chip ${role.toLowerCase()}`}>
                        {formatRole(role)}
                      </span>
                    ))}
                    {(emp.departmentIds || []).map((dId) => (
                      <span key={dId} className="dept-chip">
                        {deptNameById.get(dId) || `Dept #${dId}`}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="stitch-campaign-foot">
                  <span>Active Load: {activeCount} tasks</span>
                  <span
                    className={`font-mono tabular-nums ${
                      capacityPct >= 80 ? 'text-primary-accent' : 'text-green'
                    }`}
                  >
                    {capacityPct}% capacity
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}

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
