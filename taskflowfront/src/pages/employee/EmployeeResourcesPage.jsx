import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import AdminLayout from '../../components/AdminLayout';
import { projectService } from '../../services/projectService';
import { resourceService } from '../../services/resourceService';
import { submissionService } from '../../services/submissionService';
import { taskService } from '../../services/taskService';
import '../admin/DepartmentsPage.css';

function toSafeHref(url) {
  if (!url) return '#';
  const trimmed = url.trim();
  if (/^(https?:\/\/|\/)/i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

function formatDateTime(iso) {
  if (!iso) return '—';
  return iso.replace('T', ' ').slice(0, 16);
}

export default function EmployeeResourcesPage() {
  const [attached, setAttached] = useState([]);
  const [uploaded, setUploaded] = useState([]);
  const [tab, setTab] = useState('ALL'); // ALL | ATTACHED | UPLOADED
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [openedLink, setOpenedLink] = useState(null);

  const loadResources = useCallback(async () => {
    setError('');
    try {
      const [myTasks, visibleProjects] = await Promise.all([
        taskService.getMyTasks().catch(() => []),
        projectService.getAll().catch(() => []),
      ]);

      const unlockedTasks = myTasks.filter((t) => !t.locked);

      const [taskRes, projRes, subRes] = await Promise.all([
        Promise.all(
          unlockedTasks.map((t) =>
            resourceService
              .getForNode(t.id)
              .then((list) =>
                list.map((r) => ({
                  ...r,
                  sourceType: 'TASK',
                  parentId: t.id,
                  parentTitle: t.title,
                  clientName: t.clientName,
                }))
              )
              .catch(() => [])
          )
        ),
        Promise.all(
          visibleProjects.map((p) =>
            resourceService
              .getForNode(p.id)
              .then((list) =>
                list.map((r) => ({
                  ...r,
                  sourceType: 'PROJECT',
                  parentId: p.id,
                  parentTitle: p.name,
                  clientName: p.clientName,
                }))
              )
              .catch(() => [])
          )
        ),
        Promise.all(
          unlockedTasks.map((t) =>
            submissionService
              .getForTask(t.id)
              .then((subs) =>
                subs.flatMap((sub) =>
                  (sub.resources || []).map((sr) => ({
                    ...sr,
                    taskId: t.id,
                    taskTitle: t.title,
                    clientName: t.clientName,
                    submissionNumber: sub.submissionNumber,
                    reviewStatus: sub.reviewStatus,
                    submittedAt: sub.submittedAt,
                  }))
                )
              )
              .catch(() => [])
          )
        ),
      ]);

      const attachedMap = new Map();
      for (const item of [...taskRes.flat(), ...projRes.flat()]) {
        attachedMap.set(item.id, item);
      }
      setAttached(Array.from(attachedMap.values()));
      setUploaded(subRes.flat());
    } catch (err) {
      setError(err.message || 'Failed to load resources');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadResources();
  }, [loadResources]);

  const handleOpenAttached = async (res) => {
    setError('');
    setOpenedLink(null);
    try {
      const link = await resourceService.getAccessLink(res.id, 'VIEW');
      setOpenedLink(link);
    } catch (err) {
      setError(err.message || 'Resource is currently locked or expired');
    }
  };

  const q = search.trim().toLowerCase();

  const filteredAttached = useMemo(
    () =>
      attached.filter(
        (r) =>
          !q ||
          r.resourceName.toLowerCase().includes(q) ||
          (r.parentTitle || '').toLowerCase().includes(q) ||
          (r.clientName || '').toLowerCase().includes(q)
      ),
    [attached, q]
  );

  const filteredUploaded = useMemo(
    () =>
      uploaded.filter(
        (u) =>
          !q ||
          u.resourceName.toLowerCase().includes(q) ||
          (u.taskTitle || '').toLowerCase().includes(q) ||
          (u.clientName || '').toLowerCase().includes(q)
      ),
    [uploaded, q]
  );

  return (
    <AdminLayout
      portal="employee"
      title="Resources"
      subtitle="Task & Project resources granted to you and deliverables you uploaded"
      actions={
        <button type="button" className="btn-secondary" onClick={loadResources}>
          Refresh
        </button>
      }
    >
      <div className="kpi-grid">
        <div className="kpi-card">
          <span className="kpi-label">Task & Project Resources</span>
          <strong className="kpi-value">{loading ? '—' : attached.length}</strong>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Uploaded Submissions</span>
          <strong className="kpi-value">{loading ? '—' : uploaded.length}</strong>
        </div>
      </div>

      {openedLink && (
        <div className="alert success" role="status">
          <span>
            <strong>{openedLink.resourceName}:</strong>{' '}
            <a
              href={toSafeHref(openedLink.resourceUrl)}
              target="_blank"
              rel="noreferrer"
              style={{ color: '#ffffff' }}
            >
              Open Resource Link →
            </a>
          </span>
          <button type="button" className="alert-close" onClick={() => setOpenedLink(null)}>
            ×
          </button>
        </div>
      )}

      {error && (
        <div className="alert error" role="alert">
          <span>{error}</span>
          <button type="button" className="alert-close" onClick={() => setError('')}>
            ×
          </button>
        </div>
      )}

      <div className="panel-card">
        <div className="toolbar">
          <input
            type="search"
            className="search-input"
            placeholder="Search resource, task, project, or client..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <div className="filter-pills">
            {[
              { id: 'ALL', label: 'All' },
              { id: 'ATTACHED', label: `Attached (${filteredAttached.length})` },
              { id: 'UPLOADED', label: `My Uploads (${filteredUploaded.length})` },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                className={`pill-btn ${tab === item.id ? 'active' : ''}`}
                onClick={() => setTab(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="empty-state">Loading resources...</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            {(tab === 'ALL' || tab === 'ATTACHED') && (
              <div>
                <h3 style={{ margin: '0 0 10px', color: '#ffffff', fontSize: 15 }}>
                  Task & Project Resources
                </h3>
                {filteredAttached.length === 0 ? (
                  <div className="empty-state">No task or project resources found.</div>
                ) : (
                  <div className="table-wrap">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Resource</th>
                          <th>Task / Project</th>
                          <th>Type · Category</th>
                          <th>Access Window</th>
                          <th className="col-actions">Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredAttached.map((r) => (
                          <tr key={r.id}>
                            <td>
                              <strong>{r.resourceName}</strong>
                              <div className="dept-desc">{r.clientName || '—'}</div>
                            </td>
                            <td>
                              {r.parentTitle}{' '}
                              <span className="head-tag">{r.sourceType}</span>
                            </td>
                            <td>
                              {r.resourceType} · {r.resourceCategory}
                            </td>
                            <td>
                              {r.releaseAt ? `From ${formatDateTime(r.releaseAt)}` : 'Immediate'}
                              {r.expiryAt ? ` · Until ${formatDateTime(r.expiryAt)}` : ''}
                            </td>
                            <td className="col-actions">
                              <button
                                type="button"
                                className="btn-sm"
                                onClick={() => handleOpenAttached(r)}
                              >
                                {r.accessibleNow ? 'Get Access Link' : 'Locked / Expired'}
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {(tab === 'ALL' || tab === 'UPLOADED') && (
              <div>
                <h3 style={{ margin: '0 0 10px', color: '#ffffff', fontSize: 15 }}>
                  My Uploaded Submission Resources
                </h3>
                {filteredUploaded.length === 0 ? (
                  <div className="empty-state">You have not uploaded any submissions yet.</div>
                ) : (
                  <div className="table-wrap">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>File / Deliverable</th>
                          <th>Task</th>
                          <th>Review Status</th>
                          <th>Submitted</th>
                          <th className="col-actions">Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredUploaded.map((u) => (
                          <tr key={u.id}>
                            <td>
                              <strong>{u.resourceName}</strong>
                              <div className="dept-desc">{u.resourceType}</div>
                            </td>
                            <td>
                              {u.taskTitle}
                              <div className="dept-desc">{u.clientName}</div>
                            </td>
                            <td>{(u.reviewStatus || '').replace(/_/g, ' ')}</td>
                            <td>{formatDateTime(u.submittedAt)}</td>
                            <td className="col-actions">
                              <div className="action-row">
                                <a
                                  href={toSafeHref(u.resourceUrl)}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="btn-sm"
                                  style={{ textDecoration: 'none' }}
                                >
                                  Open File
                                </a>
                                <Link
                                  to={`/employee/tasks?taskId=${u.taskId}`}
                                  className="btn-sm"
                                  style={{ textDecoration: 'none' }}
                                >
                                  Open Task
                                </Link>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </AdminLayout>
  );
}