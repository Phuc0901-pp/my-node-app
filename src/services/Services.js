import { BASE, ADMIN_SECRET } from '../config';

async function request(url, init) {
  const res = await fetch(url, init);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

/* ===== Auth / Profile ===== */
export async function authLogin(account, password) {
  const url = `${BASE}?ACCOUNT=${encodeURIComponent(account)}&PASSWORD=${encodeURIComponent(password)}`;
  const rows = await request(url);
  return Array.isArray(rows) && rows.length > 0 ? rows[0] : null;
}
export async function getStaffRowByAccount(account) {
  const url = `${BASE}?ACCOUNT=${encodeURIComponent(account)}`;
  const rows = await request(url);
  return Array.isArray(rows) && rows.length > 0 ? rows[0] : null;
}

/* ===== Announcements ===== */
export async function fetchAnnouncements(limit = 50, forAccount = '') {
  const url = `${BASE}?action=listAnnouncements&limit=${limit}&forAccount=${encodeURIComponent(forAccount)}`;
  const json = await request(url);
  if (!json.ok) throw new Error(json.error || 'Fetch announcements failed');
  return json.data || [];
}

/* ===== Staff list ===== */
export async function listStaff() {
  const json = await request(`${BASE}?action=listStaff`);
  if (!json.ok) throw new Error(json.error || 'listStaff failed');
  return json.data || [];
}

/* ===== Work meta ===== */
export async function listProjects() {
  const json = await request(`${BASE}?action=listProjects`);
  if (!json.ok) throw new Error(json.error || 'listProjects failed');
  return json.data || [];
}
export async function listProcesses() {
  const json = await request(`${BASE}?action=listProcesses`);
  if (!json.ok) throw new Error(json.error || 'listProcesses failed');
  return json.data || [];
}
export async function listWorkItems() {
  const json = await request(`${BASE}?action=listWorkItems`);
  if (!json.ok) throw new Error(json.error || 'listWorkItems failed');
  return json.data || [];
}
export async function listProjectMembers(projectId) {
  const json = await request(`${BASE}?action=listProjectMembers&projectId=${encodeURIComponent(projectId||'')}`);
  if (!json.ok) throw new Error(json.error || 'listProjectMembers failed');
  return json.data || [];
}

/* ===== Create assignments ===== */
export async function createAssignments(payload) {
  const form = new URLSearchParams();
  form.append('action', 'createAssignments');
  form.append('secret', ADMIN_SECRET);
  form.append('payload', JSON.stringify(payload || {}));
  const json = await request(BASE, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
    body: form.toString(),
  });
  if (!json.ok) throw new Error(json.error || 'createAssignments failed');
  return json.inserted || 0;
}

/* ===== User tasks ===== */
export async function listTasksForAccount(account, bucket = 'pending') {
  const acc = (account || '').trim();
  if (!acc) throw new Error('Account is empty when calling listUserTasks');
  const url = `${BASE}?action=listUserTasks&account=${encodeURIComponent(acc)}&bucket=${encodeURIComponent(bucket)}`;
  const json = await request(url);
  if (!json.ok) throw new Error(json.error || 'listUserTasks failed');
  return json.data || [];
}
export async function acceptTask(id) {
  const form = new URLSearchParams();
  form.append('action', 'acceptTask');
  form.append('id', id);
  const json = await request(BASE, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
    body: form.toString(),
  });
  if (!json.ok) throw new Error(json.error || 'acceptTask failed');
  return json.data;
}
export async function checkinTask(id, payload) {
  const form = new URLSearchParams();
  form.append('action', 'checkinTask');
  form.append('id', id);
  form.append('payload', JSON.stringify(payload || {}));
  const json = await request(BASE, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
    body: form.toString(),
  });
  if (!json.ok) throw new Error(json.error || 'checkinTask failed');
  return json.data;
}

/* ===== Report + Checkout ===== */
export async function submitReport(id, payload) {
  const form = new URLSearchParams();
  form.append('action', 'submitReport');
  form.append('id', id);
  form.append('payload', JSON.stringify(payload || {}));
  const json = await request(BASE, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
    body: form.toString(),
  });
  if (!json.ok) throw new Error(json.error || 'submitReport failed');
  return json.data;
}
export async function checkoutTask(id, payload) {
  const form = new URLSearchParams();
  form.append('action', 'checkoutTask');
  form.append('id', id);
  form.append('payload', JSON.stringify(payload || {}));
  const json = await request(BASE, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
    body: form.toString(),
  });
  if (!json.ok) {
    if (String(json.error||'').includes('REPORT_NOT_APPROVED')) {
      throw new Error('Report chưa được duyệt. Vui lòng chờ Admin duyệt trước khi checkout.');
    }
    throw new Error(json.error || 'checkoutTask failed');
  }
  return json.data;
}

/* ===== Admin ===== */
export async function listAllTasks(params={}) {
  const qs = new URLSearchParams({ action:'listAllTasks', ...params }).toString();
  const json = await request(`${BASE}?${qs}`);
  if (!json.ok) throw new Error(json.error || 'listAllTasks failed');
  return json.data || [];
}
export async function reviewReport(id, decision='APPROVE', note='', by='admin') {
  const form = new URLSearchParams();
  form.append('action', 'reviewReport');
  form.append('id', id);
  form.append('decision', decision.toUpperCase()); // APPROVE | REJECT
  form.append('by', by);
  form.append('note', note);
  const json = await request(BASE, {
    method:'POST',
    headers:{ 'Content-Type':'application/x-www-form-urlencoded;charset=UTF-8' },
    body: form.toString(),
  });
  if (!json.ok) throw new Error(json.error || 'reviewReport failed');
  return json.data;
}
export async function reopenTask(id, reason='') {
  const form = new URLSearchParams();
  form.append('action', 'reopenTask');
  form.append('id', id);
  form.append('reason', reason);
  const json = await request(BASE, {
    method:'POST',
    headers:{ 'Content-Type':'application/x-www-form-urlencoded;charset=UTF-8' },
    body: form.toString(),
  });
  if (!json.ok) throw new Error(json.error || 'reopenTask failed');
  return json.data;
}

/* ===== NEW: get 1 task (để Admin đọc REPORT_JSON) + counts ===== */
export async function getTaskById(id) {
  const json = await request(`${BASE}?action=getTaskById&id=${encodeURIComponent(id)}`);
  if (!json.ok) throw new Error(json.error || 'getTaskById failed');
  return json.data; // { ... row full ... }
}
export async function userCounts(account){
  const json = await request(`${BASE}?action=userCounts&account=${encodeURIComponent(account||'')}`);
  if (!json.ok) throw new Error(json.error || 'userCounts failed');
  return json.data;
}
export async function adminCounts(){
  const json = await request(`${BASE}?action=adminCounts`);
  if (!json.ok) throw new Error(json.error || 'adminCounts failed');
  return json.data;
}
/** === NEW: đếm badge cho USER (pending/inProgress/done/accepted + report) === */
export async function getUserCounts(account) {
  const url = `${BASE}?action=userCounts&account=${encodeURIComponent(account || '')}`;
  const json = await request(url);
  if (!json.ok) throw new Error(json.error || 'getUserCounts failed');
  // Phòng trường hợp data null
  return json.data || { pending:0, inProgress:0, done:0, accepted:0, report:{ pending:0, approved:0 } };
}

/** === NEW: đếm badge cho ADMIN (report chờ duyệt / đã duyệt) === */
export async function getAdminCounts() {
  const url = `${BASE}?action=adminCounts`;
  const json = await request(url);
  if (!json.ok) throw new Error(json.error || 'getAdminCounts failed');
  return json.data || { pendingApproval:0, approved:0 };
}

/** === NEW: lấy full 1 task (để Admin đọc REPORT_JSON / CHECKIN_JSON) === */
export async function getTaskFull(id) {
  const url = `${BASE}?action=getTask&id=${encodeURIComponent(id || '')}`;
  const json = await request(url);
  if (!json.ok) throw new Error(json.error || 'getTaskFull failed');
  return json.data || null;
}