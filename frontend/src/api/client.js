const API_BASE = '/api';

async function request(url, options = {}) {
  const res = await fetch(`${API_BASE}${url}`, {
    headers: {
      'Content-Type': 'application/json',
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
