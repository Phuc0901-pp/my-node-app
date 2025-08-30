// src/services/Services.js
import { BASE, ADMIN_SECRET } from '../config';

/* ========== Helper request ========== */
async function request(url, init) {
  try {
    console.log('Request URL:', url, init?.method || 'GET');
    const res = await fetch(url, init);
    const text = await res.text();

    let json;
    try { 
      json = JSON.parse(text); 
    } catch (e) {
      throw new Error(`Không parse được JSON từ server: ${text.substring(0,200)}`);
    }

    if (!res.ok || json.ok === false) {
      throw new Error(json.error || `HTTP ${res.status}`);
    }
    return json.data ?? json; // 👈 luôn trả về phần data gọn
  } catch (err) {
    console.error('Request error:', err);
    throw err;
  }
}

/* ========== Auth / Profile ========== */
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

/* ========== Announcements ========== */
export async function fetchAnnouncements(limit = 50, forAccount = '') {
  return await request(`${BASE}?action=listAnnouncements&limit=${limit}&forAccount=${encodeURIComponent(forAccount)}`);
}
export async function createAnnouncement(title, body, by='admin', to='users') {
  const form = new URLSearchParams();
  form.append('action','createAnnouncement');
  form.append('title',title);
  form.append('body',body);
  form.append('by',by);
  form.append('to',to);
  form.append('secret',ADMIN_SECRET);
  return await request(BASE,{
    method:'POST',
    headers:{'Content-Type':'application/x-www-form-urlencoded'},
    body:form.toString()
  });
}

/* ========== Work meta ========== */
export async function listProjects() {
  return await request(`${BASE}?action=listProjects`);
}
export async function listProcesses() {
  return await request(`${BASE}?action=listProcesses`);
}
export async function listWorkItems() {
  return await request(`${BASE}?action=listWorkItems`);
}
export async function listProjectMembers(projectId) {
  return await request(`${BASE}?action=listProjectMembers&projectId=${encodeURIComponent(projectId||'')}`);
}

/* ========== Assignments (Admin) ========== */
export async function createAssignments(payload) {
  const form = new URLSearchParams();
  form.append('action', 'createAssignments');
  form.append('secret', ADMIN_SECRET);
  form.append('payload', JSON.stringify(payload || {}));
  return await request(BASE,{
    method:'POST',
    headers:{'Content-Type':'application/x-www-form-urlencoded'},
    body:form.toString()
  });
}

/* ========== User tasks ========== */
export async function listTasksForAccount(account, bucket='pending') {
  return await request(`${BASE}?action=listUserTasks&account=${encodeURIComponent(account)}&bucket=${encodeURIComponent(bucket)}`);
}
export async function acceptTask(idPort) {
  const form = new URLSearchParams({ action:'acceptTask', id:idPort });
  return await request(BASE,{
    method:'POST',
    headers:{'Content-Type':'application/x-www-form-urlencoded'},
    body:form.toString()
  });
}
export async function checkinTask(idPort, payload) {
  const form = new URLSearchParams({ action:'checkinTask', id:idPort, payload:JSON.stringify(payload||{}) });
  return await request(BASE,{
    method:'POST',
    headers:{'Content-Type':'application/x-www-form-urlencoded'},
    body:form.toString()
  });
}
export async function submitReport(idPort, payload) {
  const form = new URLSearchParams({ action:'submitReport', id:idPort, payload:JSON.stringify(payload||{}) });
  return await request(BASE,{
    method:'POST',
    headers:{'Content-Type':'application/x-www-form-urlencoded'},
    body:form.toString()
  });
}
export async function checkoutTask(idPort, payload) {
  const form = new URLSearchParams({ action:'checkoutTask', id:idPort, payload:JSON.stringify(payload||{}) });
  return await request(BASE,{
    method:'POST',
    headers:{'Content-Type':'application/x-www-form-urlencoded'},
    body:form.toString()
  });
}

/* ========== Admin tasks ========== */
export async function listAllTasks(params={}) {
  const qs = new URLSearchParams({ action:'listAllTasks', ...params });
  return await request(`${BASE}?${qs}`);
}
export async function reviewReport(id, decision='APPROVE', note='', by='admin') {
  const form = new URLSearchParams({ action:'reviewReport', id, decision, note, by });
  return await request(BASE,{
    method:'POST',
    headers:{'Content-Type':'application/x-www-form-urlencoded'},
    body:form.toString()
  });
}
export async function reopenTask(id, reason='') {
  const form = new URLSearchParams({ action:'reopenTask', id, reason });
  return await request(BASE,{
    method:'POST',
    headers:{'Content-Type':'application/x-www-form-urlencoded'},
    body:form.toString()
  });
}

/* ========== Task detail ========== */
export async function getTaskById(id) {
  return await request(`${BASE}?action=getTaskById&id=${encodeURIComponent(id)}`);
}

/* ========== Counts ========== */
export async function userCounts(account) {
  return await request(`${BASE}?action=userCounts&account=${encodeURIComponent(account)}`);
}
export async function adminCounts() {
  return await request(`${BASE}?action=adminCounts`);
}

/* ========== Alias giữ compatibility ========== */
export const getUserCounts = userCounts;
export const getAdminCounts = adminCounts;
