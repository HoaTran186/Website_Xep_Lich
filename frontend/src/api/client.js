const API_BASE = '/api';
const ADMIN_TOKEN_KEY = 'website_xep_lich_admin_token';

export function getAdminToken() {
  try {
    return window.localStorage.getItem(ADMIN_TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export function setAdminToken(token) {
  try {
    if (token) {
      window.localStorage.setItem(ADMIN_TOKEN_KEY, token);
    } else {
      window.localStorage.removeItem(ADMIN_TOKEN_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export function logoutAdmin() {
  setAdminToken('');
}

async function request(url, options = {}) {
  const token = getAdminToken();
  const res = await fetch(`${API_BASE}${url}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {})
    },
    ...options
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message =
      data?.error?.details?.join('; ') ||
      data?.error?.message ||
      `HTTP ${res.status}`;
    const err = new Error(message);
    err.status = res.status;
    err.code = data?.error?.code;
    throw err;
  }
  return data;
}

export async function loginAdmin(password) {
  const data = await request('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ password })
  });
  if (data.token) setAdminToken(data.token);
  return data;
}

export function checkAdminAuth() {
  return request('/auth/me');
}

export function fetchWeeks() {
  return request('/weeks');
}

export function fetchWeekRoster(weekStart) {
  return request(`/weeks/${encodeURIComponent(weekStart)}`);
}

export function updateWeekMeta(weekStart, meta) {
  return request(`/weeks/${encodeURIComponent(weekStart)}/meta`, {
    method: 'PATCH',
    body: JSON.stringify(meta)
  });
}

export function setExamDay(weekStart, payload) {
  return request(`/weeks/${encodeURIComponent(weekStart)}/exam-day`, {
    method: 'POST',
    body: JSON.stringify(payload)
  });
}

export function saveWeekCells(weekStart, updates) {
  return request(`/weeks/${encodeURIComponent(weekStart)}/cells`, {
    method: 'PUT',
    body: JSON.stringify({ updates })
  });
}

export function autoGenerateWeek(weekStart, options) {
  return request(`/weeks/${encodeURIComponent(weekStart)}/auto-generate`, {
    method: 'POST',
    body: JSON.stringify(options)
  });
}

export function copyFromWeek(targetWeekStart, sourceWeekStart) {
  return request(`/weeks/${encodeURIComponent(targetWeekStart)}/copy-from`, {
    method: 'POST',
    body: JSON.stringify({ sourceWeekStart })
  });
}

export function clearWeekShifts(weekStart) {
  return request(`/weeks/${encodeURIComponent(weekStart)}/shifts`, {
    method: 'DELETE'
  });
}

export function undoWeekAction(weekStart) {
  return request(`/weeks/${encodeURIComponent(weekStart)}/undo`, {
    method: 'POST'
  });
}

export function restoreFullBackup(backupData) {
  return request('/backup/restore', {
    method: 'POST',
    body: JSON.stringify(backupData)
  });
}

export function fetchEmployees(includeInactive = false) {
  return request(`/employees?includeInactive=${includeInactive ? 'true' : 'false'}`);
}

export function createEmployee(payload) {
  return request('/employees', {
    method: 'POST',
    body: JSON.stringify(payload)
  });
}

export function updateEmployee(id, payload) {
  return request(`/employees/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload)
  });
}

export function deleteEmployee(id) {
  return request(`/employees/${encodeURIComponent(id)}`, {
    method: 'DELETE'
  });
}

export function fetchConstraints(includeInactive = true) {
  return request(`/constraints?includeInactive=${includeInactive ? 'true' : 'false'}`);
}

export function createConstraint(payload) {
  return request('/constraints', {
    method: 'POST',
    body: JSON.stringify(payload)
  });
}

export function updateConstraint(id, payload) {
  return request(`/constraints/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload)
  });
}

export function deleteConstraint(id) {
  return request(`/constraints/${encodeURIComponent(id)}`, {
    method: 'DELETE'
  });
}

export function fetchGroups() {
  return request('/groups');
}

export function updateGroup(code, payload) {
  return request(`/groups/${encodeURIComponent(code)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload)
  });
}

export function fetchMonthlyEvents(month = null) {
  const qs = month ? `?month=${encodeURIComponent(month)}` : '';
  return request(`/monthly-events${qs}`);
}

export function saveMonthlyEvent(date, payload) {
  return request(`/monthly-events/${encodeURIComponent(date)}`, {
    method: 'PUT',
    body: JSON.stringify(payload)
  });
}

export function deleteMonthlyEvent(date) {
  return request(`/monthly-events/${encodeURIComponent(date)}`, {
    method: 'DELETE'
  });
}

export function fetchEmployeeLeaveSummary(employeeId, year = null) {
  const qs = year ? `?year=${encodeURIComponent(year)}` : '';
  return request(`/employees/${encodeURIComponent(employeeId)}/leave-summary${qs}`);
}

export function checkLeaveRequest(payload) {
  return request('/leave-requests/check', {
    method: 'POST',
    body: JSON.stringify(payload)
  });
}

export function fetchLeaveRequests({ weekStart = null, status = null } = {}) {
  const params = new URLSearchParams();
  if (weekStart) params.set('weekStart', weekStart);
  if (status) params.set('status', status);
  const qs = params.toString() ? `?${params.toString()}` : '';
  return request(`/leave-requests${qs}`);
}

export function fetchLeaveRequestLogs(id) {
  return request(`/leave-requests/${encodeURIComponent(id)}/logs`);
}

export function createLeaveRequest(payload) {
  return request('/leave-requests', {
    method: 'POST',
    body: JSON.stringify(payload)
  });
}

export function reviewLeaveRequest(id, status, adminNote = '') {
  return request(`/leave-requests/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify({ status, adminNote })
  });
}

export function cancelLeaveRequest(id, note = '') {
  return request(`/leave-requests/${encodeURIComponent(id)}/cancel`, {
    method: 'PATCH',
    body: JSON.stringify({ note })
  });
}

export function deleteLeaveRequest(id) {
  return request(`/leave-requests/${encodeURIComponent(id)}`, {
    method: 'DELETE'
  });
}
