import client from './client';

// Auth
export const authApi = {
  login: (data: { username: string; password: string }) => client.post('/auth/login', data),
  register: (data: { username: string; email: string; password: string }) => client.post('/auth/register', data),
  me: () => client.get('/auth/me'),
};

// Projects
export const projectsApi = {
  list: () => client.get('/projects'),
  create: (data: { name: string; description?: string; modules?: string[]; global_variables?: Record<string, string> }) => client.post('/projects', data),
  update: (id: number, data: { name?: string; description?: string; modules?: string[]; global_variables?: Record<string, string> }) => client.put(`/projects/${id}`, data),
  remove: (id: number) => client.delete(`/projects/${id}`),
};

// API TestCases
export const apiTestCasesApi = {
  list: (projectId: number, name?: string) =>
    client.get(`/projects/${projectId}/api-testcases`, { params: name ? { name } : {} }),
  get: (projectId: number, id: number) => client.get(`/projects/${projectId}/api-testcases/${id}`),
  create: (projectId: number, data: Record<string, unknown>) => client.post(`/projects/${projectId}/api-testcases`, data),
  update: (projectId: number, id: number, data: Record<string, unknown>) => client.put(`/projects/${projectId}/api-testcases/${id}`, data),
  remove: (projectId: number, id: number) => client.delete(`/projects/${projectId}/api-testcases/${id}`),
};

// UI TestCases
export const uiTestCasesApi = {
  list: (projectId: number, name?: string, module?: string) =>
    client.get(`/projects/${projectId}/ui-testcases`, { params: { ...(name ? { name } : {}), ...(module ? { module } : {}) } }),
  get: (projectId: number, id: number) => client.get(`/projects/${projectId}/ui-testcases/${id}`),
  create: (projectId: number, data: Record<string, unknown>) => client.post(`/projects/${projectId}/ui-testcases`, data),
  update: (projectId: number, id: number, data: Record<string, unknown>) => client.put(`/projects/${projectId}/ui-testcases/${id}`, data),
  remove: (projectId: number, id: number) => client.delete(`/projects/${projectId}/ui-testcases/${id}`),
  getModulesTree: (projectId: number = 0) => client.get(`/projects/${projectId}/ui-testcases/modules-tree`),
};

// Test Suites
export const suitesApi = {
  list: (projectId: number, name?: string) =>
    client.get(`/projects/${projectId}/suites`, { params: name ? { name } : {} }),
  create: (projectId: number, data: { name: string; description?: string; case_ids?: { type: string; id: number }[] }) =>
    client.post(`/projects/${projectId}/suites`, data),
  update: (projectId: number, id: number, data: Record<string, unknown>) => client.put(`/projects/${projectId}/suites/${id}`, data),
  remove: (projectId: number, id: number) => client.delete(`/projects/${projectId}/suites/${id}`),
};

// Executions
export const executionsApi = {
  list: (projectId: number, case_type?: string) =>
    client.get('/executions', { params: case_type ? { project_id: projectId, case_type } : { project_id: projectId } }),
  get: (id: number) => client.get(`/executions/${id}`),
  run: (data: { project_id: number; case_type: string; case_id?: number; suite_id?: number; env_id?: number }) =>
    client.post('/executions/run', data),
  cancel: (id: number) => client.post(`/executions/${id}/cancel`),
  runDirect: (id: number, headless: boolean = true) => client.post(`/executions/${id}/run-direct`, null, { params: { headless } }),
  compare: (ids: number[]) => client.post('/executions/compare', { execution_ids: ids }),
  export: (id: number, format: string = 'json') => client.get(`/executions/${id}/export`, { params: { format }, responseType: format === 'json' ? 'json' : 'blob' }),
};

// Dashboard
export const dashboardApi = {
  stats: (projectId: number) => client.get('/dashboard/stats', { params: { project_id: projectId } }),
};

// Environments
export const environmentsApi = {
  list: (projectId: number, name?: string) =>
    client.get('/environments', { params: name ? { project_id: projectId, name } : { project_id: projectId } }),
  create: (projectId: number, data: { name: string; base_url?: string; variables?: Record<string, string>; headers?: Record<string, string> }) =>
    client.post('/environments', { ...data, project_id: projectId }),
  update: (id: number, data: Record<string, unknown>) => client.put(`/environments/${id}`, data),
  remove: (id: number) => client.delete(`/environments/${id}`),
};

// Users
export const usersApi = {
  list: () => client.get('/users'),
  get: (id: number) => client.get(`/users/${id}`),
  update: (id: number, data: { role?: string; is_active?: boolean }) => client.put(`/users/${id}`, data),
  remove: (id: number) => client.delete(`/users/${id}`),
};

// Schedules
export const schedulesApi = {
  list: (projectId: number, name?: string) =>
    client.get(`/projects/${projectId}/schedules`, { params: name ? { name } : {} }),
  create: (projectId: number, data: Record<string, unknown>) => client.post(`/projects/${projectId}/schedules`, data),
  update: (projectId: number, id: number, data: Record<string, unknown>) => client.put(`/projects/${projectId}/schedules/${id}`, data),
  remove: (projectId: number, id: number) => client.delete(`/projects/${projectId}/schedules/${id}`),
};

// Import/Export
export const testcaseIOApi = {
  exportApi: (projectId: number) => client.get(`/projects/${projectId}/export/api-testcases`, { responseType: 'blob' }),
  exportUi: (projectId: number) => client.get(`/projects/${projectId}/export/ui-testcases`, { responseType: 'blob' }),
  importApi: (projectId: number, file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    return client.post(`/projects/${projectId}/import/api-testcases`, fd);
  },
  importUi: (projectId: number, file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    return client.post(`/projects/${projectId}/import/ui-testcases`, fd);
  },
  templateApi: () => client.get('/projects/template/api-testcases', { responseType: 'blob' }),
  templateUi: () => client.get('/projects/template/ui-testcases', { responseType: 'blob' }),
};

// Versions
export const versionsApi = {
  listApi: (projectId: number, tcId: number) => client.get(`/projects/${projectId}/api-testcases/${tcId}/versions`),
  listUi: (projectId: number, tcId: number) => client.get(`/projects/${projectId}/ui-testcases/${tcId}/versions`),
};

// Notifications
export const notificationsApi = {
  list: () => client.get('/notifications'),
  unreadCount: () => client.get('/notifications/unread-count'),
  markRead: (id: number) => client.post(`/notifications/${id}/read`),
  markAllRead: () => client.post('/notifications/read-all'),
};

// Alert Rules
export const alertRulesApi = {
  list: (projectId: number) => client.get(`/projects/${projectId}/alert-rules`),
  create: (projectId: number, data: { name: string; threshold: number }) =>
    client.post(`/projects/${projectId}/alert-rules`, data),
  update: (projectId: number, id: number, data: Record<string, unknown>) =>
    client.put(`/projects/${projectId}/alert-rules/${id}`, data),
  remove: (projectId: number, id: number) => client.delete(`/projects/${projectId}/alert-rules/${id}`),
};

// System Settings
export const systemSettingsApi = {
  get: () => client.get('/system-settings'),
  update: (settings: Record<string, string>) => client.put('/system-settings', settings),
};

// System Logs
export const systemLogsApi = {
  list: () => client.get('/system-logs'),
};

// Roles
export const rolesApi = {
  list: () => client.get('/roles'),
  create: (data: { name: string; description?: string }) => client.post('/roles', data),
  update: (id: number, data: { name?: string; description?: string }) => client.put('/roles/' + id, data),
  remove: (id: number) => client.delete('/roles/' + id),
  getResources: (id: number) => client.get('/roles/' + id + '/resources'),
  assignResources: (id: number, resource_ids: number[]) => client.put('/roles/' + id + '/resources', { resource_ids }),
  getUsers: (id: number) => client.get('/roles/' + id + '/users'),
};

// Screenshots
export const screenshotsApi = {
  getUrl: (filename: string): string => {
    const token = localStorage.getItem('token') || '';
    return `http://localhost:8000/api/v1/screenshots/${filename}?token=${encodeURIComponent(token)}`;
  },
};

// Resources
export const resourcesApi = {
  list: () => client.get('/resources'),
  listFlat: () => client.get('/resources/flat'),
  create: (data: Record<string, unknown>) => client.post('/resources', data),
  update: (id: number, data: Record<string, unknown>) => client.put('/resources/' + id, data),
  remove: (id: number) => client.delete('/resources/' + id),
  getUserRoles: (userId: number) => client.get('/resources/users/' + userId + '/roles'),
  assignUserRoles: (userId: number, role_ids: number[]) => client.put('/resources/users/' + userId + '/roles', { role_ids }),
  getMenus: () => client.get('/resources/menus'),
};
