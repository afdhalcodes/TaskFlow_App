import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import AdminLayout from '../../components/AdminLayout';
import { departmentService } from '../../services/departmentService';
import { employeeService } from '../../services/employeeService';

export default function AdminDashboardPage() {
  const [stats, setStats] = useState({
    departments: 0,
    activeDepartments: 0,
    employees: 0,
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.all([departmentService.getAll(), employeeService.getAll()])
      .then(([depts, emps]) => {
        if (!active) return;
        setStats({
          departments: depts.length,
          activeDepartments: depts.filter((d) => d.active).length,
          employees: emps.length,
        });
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <AdminLayout
      title="Admin Overview"
      subtitle="Organization setup and workspace status"
    >
      <div className="kpi-grid">
        <div className="kpi-card">
          <span className="kpi-label">Total Departments</span>
          <strong className="kpi-value">{loading ? '—' : stats.departments}</strong>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Active Departments</span>
          <strong className="kpi-value">{loading ? '—' : stats.activeDepartments}</strong>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Total Employees</span>
          <strong className="kpi-value">{loading ? '—' : stats.employees}</strong>
        </div>
      </div>

      <div className="panel-card" style={{ marginTop: 20 }}>
        <h2 style={{ margin: '0 0 8px', fontSize: 18 }}>Quick Actions</h2>
        <p style={{ margin: '0 0 16px', color: '#64748b', fontSize: 14 }}>
          Create departments, assign department heads, and manage active/inactive teams.
        </p>
        <Link to="/admin/departments" className="btn-primary" style={{ display: 'inline-block', textDecoration: 'none' }}>
          Manage Departments
        </Link>
      </div>
    </AdminLayout>
  );
}