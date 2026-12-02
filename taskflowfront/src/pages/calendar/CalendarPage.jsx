import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import AdminLayout from '../../components/AdminLayout';
import { calendarService } from '../../services/calendarService';
import { subscribeToNotificationStream } from '../../services/notificationService';
import './CalendarPage.css';

const PORTAL_TYPES = {
  admin: ['CLIENT', 'CAMPAIGN', 'PROJECT', 'DELIVERABLE', 'TASK'],
  manager: ['CLIENT', 'CAMPAIGN', 'PROJECT', 'DELIVERABLE', 'TASK'],
  lead: ['PROJECT', 'DELIVERABLE', 'TASK'],
  employee: ['TASK'],
};

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function toIsoDate(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatMonthTitle(dateObj) {
  return dateObj.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

function formatEnum(val) {
  return (val || '').replace(/_/g, ' ');
}

function formatTimeOnly(deadlineAt) {
  if (!deadlineAt) return '';
  return deadlineAt.slice(11, 16);
}

function typeChipClass(item) {
  if (item.overdue) return 'cal-chip overdue';
  switch (item.type) {
    case 'CLIENT':
      return 'cal-chip client';
    case 'CAMPAIGN':
      return 'cal-chip campaign';
    case 'PROJECT':
      return 'cal-chip project';
    case 'DELIVERABLE':
      return 'cal-chip deliverable';
    default:
      return item.priority === 'URGENT' ? 'cal-chip urgent' : 'cal-chip task';
  }
}

function typeBadgeTone(type) {
  switch (type) {
    case 'CLIENT':
      return 'tone-green';
    case 'CAMPAIGN':
      return 'tone-amber';
    case 'PROJECT':
      return 'tone-blue';
    case 'DELIVERABLE':
      return 'tone-purple';
    default:
      return 'tone-neutral';
  }
}

export default function CalendarPage({ portal = 'admin' }) {
  const isAdmin = portal === 'admin';
  const isEmployeePortal = portal === 'employee';
  const allowedTypes = PORTAL_TYPES[portal] || PORTAL_TYPES.employee;

  const todayIso = useMemo(() => toIsoDate(new Date()), []);

  const [currentMonth, setCurrentMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [selectedDate, setSelectedDate] = useState(() => toIsoDate(new Date()));
  const [viewMode, setViewMode] = useState('month'); // month | agenda

  const [allDeadlines, setAllDeadlines] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Filters
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [clientFilter, setClientFilter] = useState('ALL');
  const [ownerFilter, setOwnerFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [search, setSearch] = useState('');

  const loadDeadlines = useCallback(async () => {
    setError('');
    try {
      const list = await calendarService.getDeadlines();
      setAllDeadlines(list);
    } catch (err) {
      setError(err.message || 'Failed to load calendar deadlines');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDeadlines();
  }, [loadDeadlines]);

  // Refresh live on SSE events
  useEffect(() => {
    return subscribeToNotificationStream({
      onNotification: () => {
        loadDeadlines();
      },
    });
  }, [loadDeadlines]);

  const clientOptions = useMemo(() => {
    const map = new Map();
    for (const item of allDeadlines) {
      if (item.clientId && item.clientName) {
        map.set(item.clientId, item.clientName);
      }
    }
    return Array.from(map.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [allDeadlines]);

  const ownerOptions = useMemo(() => {
    const map = new Map();
    for (const item of allDeadlines) {
      if (item.ownerProfileId && item.ownerName) {
        map.set(item.ownerProfileId, item.ownerName);
      }
    }
    return Array.from(map.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [allDeadlines]);

  const statusOptions = useMemo(() => {
    const set = new Set();
    for (const item of allDeadlines) {
      if (item.status) set.add(item.status);
    }
    return Array.from(set).sort();
  }, [allDeadlines]);

  const filteredDeadlines = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allDeadlines.filter((item) => {
      if (typeFilter !== 'ALL' && item.type !== typeFilter) return false;
      if (clientFilter !== 'ALL' && String(item.clientId) !== String(clientFilter)) {
        return false;
      }
      if (ownerFilter !== 'ALL' && String(item.ownerProfileId) !== String(ownerFilter)) {
        return false;
      }
      if (statusFilter !== 'ALL' && item.status !== statusFilter) return false;
      if (overdueOnly && !item.overdue) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        (item.clientName || '').toLowerCase().includes(q) ||
        (item.ownerName || '').toLowerCase().includes(q)
      );
    });
  }, [allDeadlines, typeFilter, clientFilter, ownerFilter, statusFilter, overdueOnly, search]);

  const deadlinesByDate = useMemo(() => {
    const map = new Map();
    for (const item of filteredDeadlines) {
      const key = item.deadlineDate;
      if (!key) continue;
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(item);
    }
    return map;
  }, [filteredDeadlines]);

  const monthPrefix = useMemo(() => {
    const y = currentMonth.getFullYear();
    const m = String(currentMonth.getMonth() + 1).padStart(2, '0');
    return `${y}-${m}`;
  }, [currentMonth]);

  const monthStats = useMemo(() => {
    const inMonth = filteredDeadlines.filter((d) =>
      d.deadlineDate?.startsWith(monthPrefix)
    );
    const overdue = filteredDeadlines.filter((d) => d.overdue).length;
    const dueToday = (deadlinesByDate.get(todayIso) || []).length;
    return {
      totalVisible: filteredDeadlines.length,
      inMonth: inMonth.length,
      overdue,
      dueToday,
    };
  }, [filteredDeadlines, monthPrefix, deadlinesByDate, todayIso]);

  // Build Monday-first 6-week (42 cell) calendar grid
  const calendarDays = useMemo(() => {
    const year = currentMonth.getFullYear();
    const month = currentMonth.getMonth();
    const firstDay = new Date(year, month, 1);
    const startOffset = (firstDay.getDay() + 6) % 7; // Monday = 0
    const gridStart = new Date(year, month, 1 - startOffset);

    const cells = [];
    for (let i = 0; i < 42; i++) {
      const dateObj = new Date(
        gridStart.getFullYear(),
        gridStart.getMonth(),
        gridStart.getDate() + i
      );
      cells.push({
        iso: toIsoDate(dateObj),
        dayNumber: dateObj.getDate(),
        inCurrentMonth: dateObj.getMonth() === month,
      });
    }
    return cells;
  }, [currentMonth]);

  const selectedDayItems = useMemo(() => {
    return deadlinesByDate.get(selectedDate) || [];
  }, [deadlinesByDate, selectedDate]);

  const goPrevMonth = () => {
    setCurrentMonth(
      (prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1)
    );
  };

  const goNextMonth = () => {
    setCurrentMonth(
      (prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1)
    );
  };

  const goToday = () => {
    const now = new Date();
    setCurrentMonth(new Date(now.getFullYear(), now.getMonth(), 1));
    setSelectedDate(toIsoDate(now));
  };

  const resetFilters = () => {
    setTypeFilter('ALL');
    setClientFilter('ALL');
    setOwnerFilter('ALL');
    setStatusFilter('ALL');
    setOverdueOnly(false);
    setSearch('');
  };

  const resolveItemLink = (item) => {
    switch (item.type) {
      case 'CLIENT':
        return isAdmin || portal === 'manager' ? `/${portal}/clients` : null;
      case 'CAMPAIGN':
        return `/${portal}/campaigns`;
      case 'PROJECT':
        return `/${portal}/projects`;
      case 'DELIVERABLE':
        return `/${portal}/deliverables`;
      case 'TASK':
      default:
        return `/${portal}/tasks?taskId=${item.id}`;
    }
  };

  const subtitle = isAdmin
    ? 'Organization-wide deadlines for Clients, Campaigns, Projects, Deliverables, and Tasks'
    : portal === 'manager'
      ? 'Deadlines across Clients, Campaigns, Projects, Deliverables, and Tasks you maintain'
      : portal === 'lead'
        ? 'Deadlines for your Tasks, assigned Projects, and Deliverables'
        : 'Your assigned Task deadlines';

  return (
    <AdminLayout
      portal={portal}
      title="Deadline Calendar"
      subtitle={subtitle}
      actions={
        <div className="filter-pills">
          <button
            type="button"
            className={`pill-btn ${viewMode === 'month' ? 'active' : ''}`}
            onClick={() => setViewMode('month')}
          >
            Month Grid
          </button>
          <button
            type="button"
            className={`pill-btn ${viewMode === 'agenda' ? 'active' : ''}`}
            onClick={() => setViewMode('agenda')}
          >
            Agenda List
          </button>
        </div>
      }
    >
      <div className="kpi-grid">
        <div className="kpi-card">
          <span className="kpi-label">Matching Deadlines</span>
          <strong className="kpi-value">{loading ? '—' : monthStats.totalVisible}</strong>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">This Month</span>
          <strong className="kpi-value">{loading ? '—' : monthStats.inMonth}</strong>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Due Today</span>
          <strong className="kpi-value">{loading ? '—' : monthStats.dueToday}</strong>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Overdue</span>
          <strong
            className="kpi-value"
            style={{ color: monthStats.overdue ? '#fca5a5' : '#ffffff' }}
          >
            {loading ? '—' : monthStats.overdue}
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

      <div className="panel-card" style={{ marginBottom: 18 }}>
        <div className="cal-filters-bar">
          <input
            type="search"
            className="search-input"
            placeholder="Search title, client, or assignee/owner..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />

          <div className="emp-filters">
            {allowedTypes.length > 1 && (
              <select
                aria-label="Filter by item type"
                className="filter-select"
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
              >
                <option value="ALL">All Types</option>
                {allowedTypes.map((t) => (
                  <option key={t} value={t}>
                    {formatEnum(t)}
                  </option>
                ))}
              </select>
            )}

            {!isEmployeePortal && (
              <select
                aria-label="Filter by client"
                className="filter-select"
                value={clientFilter}
                onChange={(e) => setClientFilter(e.target.value)}
              >
                <option value="ALL">All Clients</option>
                {clientOptions.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            )}

            {!isEmployeePortal && (
              <select
                aria-label="Filter by owner or assignee"
                className="filter-select"
                value={ownerFilter}
                onChange={(e) => setOwnerFilter(e.target.value)}
              >
                <option value="ALL">All Owners / Assignees</option>
                {ownerOptions.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
              </select>
            )}

            <select
              aria-label="Filter by status"
              className="filter-select"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="ALL">All Statuses</option>
              {statusOptions.map((s) => (
                <option key={s} value={s}>
                  {formatEnum(s)}
                </option>
              ))}
            </select>

            <label className="task-check-pill">
              <input
                type="checkbox"
                checked={overdueOnly}
                onChange={(e) => setOverdueOnly(e.target.checked)}
              />
              <span>Overdue</span>
            </label>

            <button type="button" className="btn-sm" onClick={resetFilters}>
              Reset
            </button>
          </div>
        </div>

        <div className="cal-legend">
          {allowedTypes.map((t) => (
            <span key={t} className={`ws-status ${typeBadgeTone(t)}`}>
              {formatEnum(t)}
            </span>
          ))}
          <span className="ws-status tone-red">OVERDUE</span>
        </div>
      </div>

      {loading ? (
        <div className="panel-card">
          <div className="empty-state">Loading deadlines...</div>
        </div>
      ) : viewMode === 'month' ? (
        <div className="cal-layout">
          <div className="panel-card cal-grid-panel">
            <div className="cal-month-header">
              <h2>{formatMonthTitle(currentMonth)}</h2>
              <div style={{ display: 'flex', gap: 8 }}>
                <button type="button" className="btn-sm" onClick={goPrevMonth}>
                  ← Prev
                </button>
                <button type="button" className="btn-sm" onClick={goToday}>
                  Today
                </button>
                <button type="button" className="btn-sm" onClick={goNextMonth}>
                  Next →
                </button>
              </div>
            </div>

            <div className="cal-weekdays">
              {WEEKDAYS.map((wd) => (
                <div key={wd} className="cal-weekday">
                  {wd}
                </div>
              ))}
            </div>

            <div className="cal-grid">
              {calendarDays.map((cell) => {
                const dayItems = deadlinesByDate.get(cell.iso) || [];
                const isToday = cell.iso === todayIso;
                const isSelected = cell.iso === selectedDate;

                return (
                  <button
                    key={cell.iso}
                    type="button"
                    className={`cal-cell ${
                      cell.inCurrentMonth ? '' : 'outside'
                    } ${isToday ? 'today' : ''} ${isSelected ? 'selected' : ''}`}
                    onClick={() => setSelectedDate(cell.iso)}
                  >
                    <div className="cal-cell-top">
                      <span className="cal-day-num">{cell.dayNumber}</span>
                      {dayItems.length > 0 && (
                        <span className="cal-day-count">{dayItems.length}</span>
                      )}
                    </div>

                    <div className="cal-cell-items">
                      {dayItems.slice(0, 3).map((item) => (
                        <div key={item.key} className={typeChipClass(item)}>
                          <span className="cal-chip-type">
                            {item.type.slice(0, 1)}
                          </span>
                          <span className="cal-chip-title">{item.title}</span>
                        </div>
                      ))}
                      {dayItems.length > 3 && (
                        <div className="cal-more">+{dayItems.length - 3} more</div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <aside className="panel-card cal-day-panel">
            <div className="cal-day-panel-head">
              <div>
                <h3 style={{ margin: 0 }}>Deadlines on {selectedDate}</h3>
                <span className="emp-secondary">
                  {selectedDayItems.length} item
                  {selectedDayItems.length === 1 ? '' : 's'}
                </span>
              </div>
            </div>

            {selectedDayItems.length === 0 ? (
              <div className="empty-state">No deadlines on this date.</div>
            ) : (
              <div className="cal-agenda-list">
                {selectedDayItems.map((item) => {
                  const link = resolveItemLink(item);
                  const timeStr = formatTimeOnly(item.deadlineAt);
                  return (
                    <div
                      key={item.key}
                      className={`cal-agenda-card ${item.overdue ? 'overdue' : ''}`}
                    >
                      <div className="cal-agenda-top">
                        <span className={`ws-status ${typeBadgeTone(item.type)}`}>
                          {item.type}
                        </span>
                        <span className="emp-secondary">
                          {timeStr ? `Due ${timeStr}` : 'All Day'}
                        </span>
                      </div>
                      <strong className="cal-agenda-title">
                        {item.title}
                        {item.locked ? ' (Locked)' : ''}
                      </strong>
                      <div className="emp-secondary">
                        Client: {item.clientName} · {item.type === 'TASK' ? 'Assignee' : 'Owner'}:{' '}
                        {item.ownerName}
                      </div>
                      <div className="cal-agenda-meta">
                        <span>Status: {formatEnum(item.status)}</span>
                        {item.priority && <span> · Priority: {item.priority}</span>}
                        {item.overdue && (
                          <span className="overdue-pill" style={{ marginLeft: 6 }}>
                            Overdue
                          </span>
                        )}
                      </div>
                      {link && (
                        <div style={{ marginTop: 6 }}>
                          <Link
                            to={link}
                            className="btn-sm"
                            style={{ textDecoration: 'none', display: 'inline-block' }}
                          >
                            Open {formatEnum(item.type)} →
                          </Link>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </aside>
        </div>
      ) : (
        <div className="panel-card">
          <h2 className="panel-title">Chronological Deadline Agenda</h2>
          {filteredDeadlines.length === 0 ? (
            <div className="empty-state">No deadlines match your filters.</div>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Deadline</th>
                    <th>Type</th>
                    <th>Title</th>
                    <th>Client</th>
                    <th>Owner / Assignee</th>
                    <th>Status</th>
                    <th className="col-actions">Open</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredDeadlines.map((item) => {
                    const link = resolveItemLink(item);
                    const timeStr = formatTimeOnly(item.deadlineAt);
                    return (
                      <tr key={item.key}>
                        <td>
                          <strong>{item.deadlineDate}</strong>
                          {timeStr && (
                            <div className="emp-secondary">{timeStr}</div>
                          )}
                        </td>
                        <td>
                          <span className={`ws-status ${typeBadgeTone(item.type)}`}>
                            {item.type}
                          </span>
                        </td>
                        <td>
                          <strong>{item.title}</strong>
                          {item.overdue && (
                            <span className="overdue-pill" style={{ marginLeft: 8 }}>
                              Overdue
                            </span>
                          )}
                        </td>
                        <td>{item.clientName}</td>
                        <td>{item.ownerName}</td>
                        <td>
                          <span>{formatEnum(item.status)}</span>
                          {item.priority && (
                            <div className="emp-secondary">{item.priority}</div>
                          )}
                        </td>
                        <td className="col-actions">
                          {link && (
                            <Link
                              to={link}
                              className="btn-sm"
                              style={{ textDecoration: 'none' }}
                            >
                              Open
                            </Link>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </AdminLayout>
  );
}