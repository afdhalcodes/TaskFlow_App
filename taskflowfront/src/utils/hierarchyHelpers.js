export const CAMPAIGN_PROJECT_STATUSES = [
  'PLANNED',
  'ACTIVE',
  'ON_HOLD',
  'COMPLETED',
  'CANCELLED',
];

export const DELIVERABLE_STATUSES = [
  'NOT_STARTED',
  'IN_PROGRESS',
  'IN_REVIEW',
  'COMPLETED',
];

export const RESOURCE_TYPES = ['PDF', 'IMAGE', 'DOCUMENT', 'VIDEO', 'LINK', 'OTHER'];
export const RESOURCE_CATEGORIES = ['INSTRUCTION', 'REFERENCE', 'ATTACHMENT'];

export function formatEnum(val) {
  return (val || '').replace(/_/g, ' ');
}

export function formatDateTime(iso) {
  if (!iso) return '—';
  return iso.replace('T', ' ').slice(0, 16);
}

export function toLocalDateTimePayload(val) {
  if (!val) return null;
  return val.length === 16 ? `${val}:00` : val;
}

export function toSafeHref(url) {
  if (!url) return '#';
  const trimmed = url.trim();
  if (/^(https?:\/\/|\/)/i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export function formatRoleLabel(roles = [], fallbackRole = '') {
  const primary = roles?.[0] || fallbackRole || '';
  if (!primary) return '';
  return primary
    .replace('ROLE_', '')
    .split('_')
    .map((w) => w.charAt(0) + w.slice(1).toLowerCase())
    .join(' ');
}

export function formatOptionWithRole(
  person,
  { includeCode = false, includeDesignation = true, fallbackRole = '' } = {}
) {
  if (!person) return '';
  const roleLabel = formatRoleLabel(person.roles, fallbackRole);
  let label = person.fullName || '';
  if (roleLabel) label += ` [${roleLabel}]`;
  if (includeCode && person.employeeCode) label += ` (${person.employeeCode})`;
  if (includeDesignation && person.designation) label += ` — ${person.designation}`;
  return label;
}

export function statusTone(status) {
  switch (status) {
    case 'ACTIVE':
    case 'IN_PROGRESS':
      return 'tone-blue';
    case 'COMPLETED':
      return 'tone-green';
    case 'IN_REVIEW':
    case 'ON_HOLD':
      return 'tone-amber';
    case 'REVISION_REQUIRED':
    case 'CANCELLED':
      return 'tone-red';
    default:
      return 'tone-neutral';
  }
}

export function isManagerOrLeadRole(emp) {
  const roles = emp?.roles || [];
  return roles.includes('ROLE_MANAGER') || roles.includes('ROLE_TEAM_LEAD');
}

export function buildManagerCandidates(leadsList = [], mgrList = [], myProfile = null) {
  const map = new Map();
  for (const m of mgrList) {
    if (m?.enabled !== false && m?.employeeId) {
      map.set(m.employeeId, {
        ...m,
        roles: m.roles?.length ? m.roles : ['ROLE_MANAGER'],
      });
    }
  }
  for (const e of leadsList) {
    if (e?.enabled !== false && isManagerOrLeadRole(e)) {
      map.set(e.employeeId, e);
    }
  }
  if (myProfile && myProfile.enabled && isManagerOrLeadRole(myProfile)) {
    map.set(myProfile.employeeId, myProfile);
  }
  return Array.from(map.values()).sort((a, b) => a.fullName.localeCompare(b.fullName));
}