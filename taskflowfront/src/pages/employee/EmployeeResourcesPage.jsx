import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import AdminLayout from '../../components/AdminLayout';
import StitchIcon from '../../components/StitchIcon';
import { projectService } from '../../services/projectService';
import { resourceService } from '../../services/resourceService';
import { submissionService } from '../../services/submissionService';
import { taskService } from '../../services/taskService';
import '../clients/ClientsPage.css';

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
  const [selectedRowKey, setSelectedRowKey] = useState(null);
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
                  kind: 'ATTACHED',
                  rowKey: `att-${r.id}`,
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
                  kind: 'ATTACHED',
                  rowKey: `att-${r.id}`,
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
                    kind: 'UPLOADED',
                    rowKey: `up-${sr.id}`,
                    taskId: t.id,
                    taskTitle: t.title,
                    parentTitle: t.title,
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

  const combinedRows = useMemo(() => {
    if (tab === 'ATTACHED') return filteredAttached;
    if (tab === 'UPLOADED') return filteredUploaded;
    return [...filteredAttached, ...filteredUploaded];
  }, [tab, filteredAttached, filteredUploaded]);

  const selectedItem = useMemo(() => {
    if (combinedRows.length === 0) return null;
    return combinedRows.find((r) => r.rowKey === selectedRowKey) || combinedRows[0];
  }, [combinedRows, selectedRowKey]);

  return (
    <AdminLayout
      portal="employee"
      title="Project & Task Resources"
      breadcrumb="Resources"
      searchValue={search}
      onSearchChange={setSearch}
      searchPlaceholder="Search resources..."
      actions={
        <button type="button" className="btn-secondary" onClick={loadResources}>
          <StitchIcon name="refresh" size={16} />
          <span>Refresh</span>
        </button>
      }
    >
      {openedLink && (
        <div className="alert success" role="status">
          <span>
            <strong>{openedLink.resourceName}:</strong>{' '}
            <a
              href={toSafeHref(openedLink.resourceUrl)}
              target="_blank"
              rel="noreferrer"
              style={{ color: 'inherit', fontWeight: 600 }}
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

      {/* Filter Tabs */}
      <div className="toolbar" style={{ marginBottom: 20 }}>
        <div className="filter-pills">
          {[
            { id: 'ALL', label: `All (${filteredAttached.length + filteredUploaded.length})` },
            { id: 'ATTACHED', label: `Accessible (${filteredAttached.length})` },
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

      {/* 8/4 Split Layout matching Stitch Screen 12 */}
      <div className="stitch-split-8-4">
        <section className="table-wrap">
          {loading ? (
            <div className="empty-state">Loading resources...</div>
          ) : combinedRows.length === 0 ? (
            <div className="empty-state">No task or project resources found.</div>
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Resource</th>
                  <th>Type</th>
                  <th>Linked To</th>
                  <th>Access</th>
                </tr>
              </thead>
              <tbody>
                {combinedRows.map((item) => {
                  const isSelected = selectedItem?.rowKey === item.rowKey;
                  const isAttached = item.kind === 'ATTACHED';
                  return (
                    <tr
                      key={item.rowKey}
                      className={isSelected ? 'is-selected' : ''}
                      style={{ cursor: 'pointer' }}
                      onClick={() => setSelectedRowKey(item.rowKey)}
                    >
                      <td>
                        <div className="dept-name">{item.resourceName}</div>
                        <div className="dept-desc">
                          {isAttached
                            ? `${item.resourceCategory} · ${item.clientName || 'Workspace'}`
                            : `Submission #${item.submissionNumber} · ${item.clientName || 'Task'}`}
                        </div>
                      </td>
                      <td className="font-mono">{item.resourceType}</td>
                      <td>{item.parentTitle}</td>
                      <td>
                        {isAttached ? (
                          <span
                            className={`status-badge ${
                              item.accessibleNow ? 'active' : 'inactive'
                            }`}
                          >
                            {item.accessibleNow ? 'Accessible' : 'Locked'}
                          </span>
                        ) : (
                          <span className="kpi-badge warning">Uploaded</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </section>

        {/* Right Side Resource Details Card (Stitch Screen 12) */}
        <aside className="stitch-side-panel">
          {!selectedItem ? (
            <div className="empty-state">Select a resource to inspect details.</div>
          ) : (
            <>
              <header className="stitch-side-head">
                <div>
                  <span className="stitch-side-kicker">Resource Details</span>
                  <h2 className="stitch-side-title">{selectedItem.resourceName}</h2>
                </div>
                <span className="parent-chip font-mono">{selectedItem.resourceType}</span>
              </header>

              <p className="stitch-side-desc">
                {selectedItem.kind === 'ATTACHED'
                  ? `Category: ${selectedItem.resourceCategory} · Linked to ${selectedItem.parentTitle}`
                  : `Uploaded for ${selectedItem.taskTitle} · ${(selectedItem.reviewStatus || '').replace(/_/g, ' ')}`}
              </p>

              <div className="stitch-info-grid">
                <div className="stitch-info-box">
                  <span>Source</span>
                  <strong>
                    {selectedItem.kind === 'ATTACHED' ? selectedItem.sourceType : 'SUBMISSION'}
                  </strong>
                </div>
                <div className="stitch-info-box">
                  <span>Availability</span>
                  <strong
                    className={
                      selectedItem.kind === 'ATTACHED'
                        ? selectedItem.accessibleNow
                          ? 'text-green'
                          : 'text-danger-accent'
                        : 'text-green'
                    }
                  >
                    {selectedItem.kind === 'ATTACHED'
                      ? selectedItem.expiryAt
                        ? `Until ${formatDateTime(selectedItem.expiryAt)}`
                        : selectedItem.accessibleNow
                          ? 'Available Now'
                          : 'Locked / Expired'
                      : formatDateTime(selectedItem.submittedAt)}
                  </strong>
                </div>
              </div>

              {selectedItem.kind === 'ATTACHED' ? (
                <button
                  type="button"
                  className="btn-primary"
                  style={{ width: '100%' }}
                  onClick={() => handleOpenAttached(selectedItem)}
                >
                  Open Resource
                </button>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <a
                    href={toSafeHref(selectedItem.resourceUrl)}
                    target="_blank"
                    rel="noreferrer"
                    className="btn-primary"
                    style={{ width: '100%', textDecoration: 'none' }}
                  >
                    Open Uploaded File
                  </a>
                  <Link
                    to={`/employee/tasks?taskId=${selectedItem.taskId}`}
                    className="btn-secondary"
                    style={{ width: '100%', textDecoration: 'none' }}
                  >
                    Open Task
                  </Link>
                </div>
              )}
            </>
          )}
        </aside>
      </div>
    </AdminLayout>
  );
}
