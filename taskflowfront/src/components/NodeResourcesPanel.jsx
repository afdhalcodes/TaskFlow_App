import { useCallback, useEffect, useState } from 'react';
import { resourceService } from '../services/resourceService';
import {
  formatDateTime,
  RESOURCE_CATEGORIES,
  RESOURCE_TYPES,
  toLocalDateTimePayload,
  toSafeHref,
} from '../utils/hierarchyHelpers';

const INITIAL_RES_FORM = {
  resourceName: '',
  resourceUrl: '',
  resourceType: 'PDF',
  resourceCategory: 'REFERENCE',
  description: '',
  releaseAt: '',
  expiryAt: '',
};

export default function NodeResourcesPanel({ nodeId, canManage = false, onError }) {
  const [resources, setResources] = useState([]);
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);
  const [accessedLink, setAccessedLink] = useState(null);
  const [form, setForm] = useState(INITIAL_RES_FORM);

  const loadResources = useCallback(async () => {
    if (!nodeId) return;
    setLoading(true);
    setAccessedLink(null);
    try {
      const list = await resourceService.getForNode(nodeId);
      setResources(list);
    } catch {
      setResources([]);
    } finally {
      setLoading(false);
    }
  }, [nodeId]);

  useEffect(() => {
    setForm(INITIAL_RES_FORM);
    loadResources();
  }, [loadResources]);

  // Auto-refresh when the next locked resource reaches releaseAt
  useEffect(() => {
    const nowMs = Date.now();
    const upcoming = resources
      .filter((r) => !r.accessibleNow && r.releaseAt)
      .map((r) => new Date(r.releaseAt).getTime())
      .filter((ms) => !Number.isNaN(ms) && ms > nowMs - 2000);

    if (upcoming.length === 0) return undefined;
    const delayMs = Math.max(1000, Math.min(...upcoming) - nowMs + 600);
    if (delayMs > 2147483647) return undefined;

    const timer = setTimeout(() => {
      loadResources();
    }, delayMs);
    return () => clearTimeout(timer);
  }, [resources, loadResources]);

  const handleAccessResource = async (res) => {
    onError?.('');
    setAccessedLink(null);
    try {
      const linkData = await resourceService.getAccessLink(res.id, 'VIEW');
      setAccessedLink(linkData);
      setResources((prev) =>
        prev.map((item) =>
          item.id === res.id
            ? { ...item, accessibleNow: true, resourceUrl: linkData.resourceUrl }
            : item
        )
      );
    } catch (err) {
      onError?.(err.message || 'Resource is currently locked or unavailable');
    }
  };

  const handleAddResource = async (e) => {
    e.preventDefault();
    onError?.('');
    if (!form.resourceName.trim() || !form.resourceUrl.trim()) {
      onError?.('Resource name and URL are required');
      return;
    }
    setAdding(true);
    try {
      await resourceService.addToNode(nodeId, {
        resourceName: form.resourceName.trim(),
        resourceUrl: form.resourceUrl.trim(),
        resourceType: form.resourceType,
        resourceCategory: form.resourceCategory,
        description: form.description.trim() || null,
        releaseAt: toLocalDateTimePayload(form.releaseAt),
        expiryAt: toLocalDateTimePayload(form.expiryAt),
      });
      setForm(INITIAL_RES_FORM);
      await loadResources();
    } catch (err) {
      onError?.(err.message || 'Failed to attach resource');
    } finally {
      setAdding(false);
    }
  };

  return (
    <div className="drawer-section">
      {accessedLink && (
        <div className="alert success" style={{ marginBottom: 4 }}>
          <div>
            <strong>{accessedLink.resourceName}:</strong>{' '}
            <a
              href={toSafeHref(accessedLink.resourceUrl)}
              target="_blank"
              rel="noreferrer"
              style={{ color: '#ffffff' }}
            >
              Open Resource Link
            </a>
          </div>
          <button
            type="button"
            className="alert-close"
            onClick={() => setAccessedLink(null)}
          >
            ×
          </button>
        </div>
      )}

      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        <button
          type="button"
          className="btn-sm"
          disabled={loading}
          onClick={loadResources}
        >
          {loading ? 'Refreshing...' : 'Refresh'}
        </button>
      </div>

      {loading ? (
        <div className="empty-state">Loading resources...</div>
      ) : resources.length === 0 ? (
        <div className="empty-state">No resources attached yet.</div>
      ) : (
        <div className="resource-list">
          {resources.map((r) => (
            <div key={r.id} className="resource-card">
              <div className="resource-card-top">
                <strong>{r.resourceName}</strong>
                <span className="parent-chip">
                  {r.resourceType} · {r.resourceCategory}
                </span>
              </div>
              <div className="emp-secondary">
                {r.releaseAt ? `Unlocks: ${formatDateTime(r.releaseAt)}` : 'Immediate'}
                {r.expiryAt ? ` · Expires: ${formatDateTime(r.expiryAt)}` : ''}
              </div>
              <div style={{ marginTop: 8 }}>
                <button
                  type="button"
                  className="btn-sm"
                  onClick={() => handleAccessResource(r)}
                >
                  {r.accessibleNow ? 'Get Access Link' : 'Locked / Expired'}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {canManage && (
        <form onSubmit={handleAddResource} className="modal-form sub-panel">
          <h4 style={{ margin: 0 }}>Attach Resource</h4>
          <div className="form-grid-2">
            <div className="form-group">
              <label>Name *</label>
              <input
                type="text"
                value={form.resourceName}
                onChange={(e) => setForm({ ...form, resourceName: e.target.value })}
                disabled={adding}
              />
            </div>
            <div className="form-group">
              <label>URL / Path *</label>
              <input
                type="text"
                value={form.resourceUrl}
                onChange={(e) => setForm({ ...form, resourceUrl: e.target.value })}
                disabled={adding}
              />
            </div>
            <div className="form-group">
              <label>Type</label>
              <select
                value={form.resourceType}
                onChange={(e) => setForm({ ...form, resourceType: e.target.value })}
                disabled={adding}
              >
                {RESOURCE_TYPES.map((rt) => (
                  <option key={rt} value={rt}>
                    {rt}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label>Category</label>
              <select
                value={form.resourceCategory}
                onChange={(e) => setForm({ ...form, resourceCategory: e.target.value })}
                disabled={adding}
              >
                {RESOURCE_CATEGORIES.map((rc) => (
                  <option key={rc} value={rc}>
                    {rc}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label>Release At (Optional)</label>
              <input
                type="datetime-local"
                value={form.releaseAt}
                onChange={(e) => setForm({ ...form, releaseAt: e.target.value })}
                disabled={adding}
              />
            </div>
            <div className="form-group">
              <label>Expiry At (Optional)</label>
              <input
                type="datetime-local"
                value={form.expiryAt}
                onChange={(e) => setForm({ ...form, expiryAt: e.target.value })}
                disabled={adding}
              />
            </div>
          </div>
          <button type="submit" className="btn-primary" disabled={adding}>
            {adding ? 'Attaching...' : 'Attach Resource'}
          </button>
        </form>
      )}
    </div>
  );
}