import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import AdminLayout from '../../components/AdminLayout';
import { clientService } from '../../services/clientService';
import { departmentService } from '../../services/departmentService';
import { employeeService } from '../../services/employeeService';
import './DepartmentsPage.css';

export default function AdminDashboardPage() {
  const [stats, setStats] = useState({
    departments: 0,
    activeDepartments: 0,
    employees: 0,
    clients: 0,
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.all([
      departmentService.getAll(),
      employeeService.getAll(),
      clientService.getAll(),
    ])
      .then(([depts, emps, clients]) => {
        if (!active) return;
        setStats({
          departments: depts.length,
          activeDepartments: depts.filter((d) => d.active).length,
          employees: emps.length,
          clients: clients.length,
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
      portal="admin"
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
          <strong className="kpi-value text-green">{loading ? '—' : stats.activeDepartments}</strong>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Total Employees</span>
          <strong className="kpi-value">{loading ? '—' : stats.employees}</strong>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Total Clients</span>
          <strong className="kpi-value">{loading ? '—' : stats.clients}</strong>
        </div>
      </div>

      <div className="panel-card">
        <h2 className="panel-title">Quick Actions</h2>
        <p className="panel-subtitle">
          Create departments, provision employees, and manage client workspaces.
        </p>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <Link to="/admin/departments" className="btn-primary" style={{ display: 'inline-block', textDecoration: 'none' }}>
            Manage Departments
          </Link>
          <Link to="/admin/employees" className="btn-secondary" style={{ display: 'inline-block', textDecoration: 'none' }}>
            Manage Employees
          </Link>
          <Link to="/admin/clients" className="btn-secondary" style={{ display: 'inline-block', textDecoration: 'none' }}>
            Manage Clients
          </Link>
        </div>
      </div>
    </AdminLayout>
  );
}