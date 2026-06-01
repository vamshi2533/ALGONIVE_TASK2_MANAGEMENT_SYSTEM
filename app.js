/* ═══════════════════════════════════════════════
   TEAMTASK — app.js
   Core Application Logic
═══════════════════════════════════════════════ */

'use strict';

/* ── Constants ───────────────────────────────── */
const TASKS_STORE = 'teamtask_tasks';
const NOTIFS_STORE = 'teamtask_notifs';

const STATUS_CONFIG = {
  'pending':     { label: 'Pending',     color: '#9ca3af', colClass: 'col-pending' },
  'in-progress': { label: 'In Progress', color: '#2563eb', colClass: 'col-in-progress' },
  'completed':   { label: 'Completed',   color: '#16a34a', colClass: 'col-completed' },
};

const PRIORITY_ORDER = { high: 0, medium: 1, low: 2 };

/* ── State ───────────────────────────────────── */
let tasks = [];
let notifications = [];
let currentView = 'board';
let myTasksFilter = 'all';
let editingTaskId = null;
let detailTaskId = null;

/* ── Storage ─────────────────────────────────── */
function loadTasks() {
  try { tasks = JSON.parse(localStorage.getItem(TASKS_STORE) || '[]'); }
  catch { tasks = []; }
}

function saveTasks() {
  localStorage.setItem(TASKS_STORE, JSON.stringify(tasks));
}

function loadNotifs() {
  try { notifications = JSON.parse(localStorage.getItem(NOTIFS_STORE) || '[]'); }
  catch { notifications = []; }
}

function saveNotifs() {
  localStorage.setItem(NOTIFS_STORE, JSON.stringify(notifications));
}

/* ── Seed demo tasks ─────────────────────────── */
function seedDemoTasks() {
  if (tasks.length > 0) return;
  const users = Auth.getAllUsers();
  if (users.length < 2) return;

  const today = new Date();
  const fmt = d => d.toISOString().split('T')[0];
  const add = n => { const d = new Date(today); d.setDate(d.getDate() + n); return fmt(d); };

  const demos = [
    { title: 'Set up project repository',    desc: 'Create GitHub repo, add team members, set up branch protection rules.', assigneeId: users[0].id, status: 'completed',   priority: 'high',   due: add(-3) },
    { title: 'Design wireframes for MVP',    desc: 'Sketch out main user flows and key screens in Figma.',                  assigneeId: users[1].id, status: 'completed',   priority: 'high',   due: add(-1) },
    { title: 'Build authentication module',  desc: 'Implement sign-up, login, and session management.',                    assigneeId: users[0].id, status: 'in-progress', priority: 'high',   due: add(1)  },
    { title: 'Write API documentation',      desc: 'Document all REST endpoints with examples using Swagger.',             assigneeId: users[1].id, status: 'in-progress', priority: 'medium', due: add(3)  },
    { title: 'Set up CI/CD pipeline',        desc: 'Configure GitHub Actions for automated testing and deployment.',       assigneeId: users[2 % users.length].id, status: 'pending', priority: 'medium', due: add(4)  },
    { title: 'Onboard first beta users',     desc: 'Invite 5 external users, collect initial feedback.',                  assigneeId: users[0].id, status: 'pending',     priority: 'low',    due: add(7)  },
    { title: 'Performance audit',            desc: 'Run Lighthouse, identify and fix top 3 performance bottlenecks.',     assigneeId: users[1].id, status: 'pending',     priority: 'medium', due: add(5)  },
  ];

  tasks = demos.map((d, i) => ({
    id:         'task_' + i,
    title:      d.title,
    desc:       d.desc,
    assigneeId: d.assigneeId,
    status:     d.status,
    priority:   d.priority,
    due:        d.due,
    createdBy:  users[0].id,
    createdAt:  new Date().toISOString(),
  }));
  saveTasks();
}

/* ── Helpers ─────────────────────────────────── */
function genId() {
  return 'task_' + Date.now().toString(36) + Math.random().toString(36).slice(2);
}

function todayStr() {
  return new Date().toISOString().split('T')[0];
}

function daysUntil(dateStr) {
  if (!dateStr) return null;
  const diff = new Date(dateStr + 'T00:00:00') - new Date(todayStr() + 'T00:00:00');
  return Math.ceil(diff / 86400000);
}

function formatDate(str) {
  if (!str) return '—';
  return new Date(str + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

function dueDateTag(task) {
  if (!task.due || task.status === 'completed') return '';
  const d = daysUntil(task.due);
  if (d < 0)      return `<span class="tag tag-overdue">Overdue ${Math.abs(d)}d</span>`;
  if (d === 0)    return `<span class="tag tag-soon">Due Today</span>`;
  if (d <= 2)     return `<span class="tag tag-soon">Due in ${d}d</span>`;
  return `<span class="tag tag-ok">${formatDate(task.due)}</span>`;
}

function priorityTag(priority) {
  const labels = { high: 'High', medium: 'Med', low: 'Low' };
  return `<span class="tag tag-${priority}">${labels[priority] || priority}</span>`;
}

function getUserById(id) {
  return Auth.getAllUsers().find(u => u.id === id);
}

function avatarHtml(user, size = '') {
  if (!user) return `<div class="avatar ${size}" style="background:#ccc">?</div>`;
  return `<div class="avatar ${size}" style="background:${user.color}">${getInitials(user.name)}</div>`;
}

function esc(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/* ── Notifications ───────────────────────────── */
function addNotif(message) {
  notifications.unshift({ id: Date.now(), message, time: new Date().toISOString() });
  if (notifications.length > 20) notifications = notifications.slice(0, 20);
  saveNotifs();
  renderNotifBadge();
}

function renderNotifBadge() {
  const badge = document.getElementById('notif-badge');
  const count = notifications.length;
  badge.textContent = count;
  badge.classList.toggle('hidden', count === 0);
}

function renderNotifList() {
  const list = document.getElementById('notif-list');
  if (!notifications.length) {
    list.innerHTML = '<div class="notif-empty">No notifications</div>';
    return;
  }
  list.innerHTML = notifications.map(n => `
    <div class="notif-item">
      ${esc(n.message)}
      <div class="notif-time">${new Date(n.time).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}</div>
    </div>
  `).join('');
}

function checkDueReminders() {
  const me = Auth.currentUser;
  if (!me) return;
  tasks.forEach(task => {
    if (task.assigneeId !== me.id || task.status === 'completed') return;
    const d = daysUntil(task.due);
    if (d === 0) addNotif(`⏰ "${task.title}" is due today!`);
    else if (d === 1) addNotif(`📅 "${task.title}" is due tomorrow.`);
    else if (d < 0) addNotif(`⚠ "${task.title}" is ${Math.abs(d)} day(s) overdue.`);
  });
}

/* ── Sidebar user ────────────────────────────── */
function renderSidebarUser() {
  const user = Auth.currentUser;
  if (!user) return;
  document.getElementById('sidebar-name').textContent = user.name;
  const av = document.getElementById('sidebar-avatar');
  av.textContent = getInitials(user.name);
  av.style.background = user.color;
}

/* ══════════════════════════════════════════════
   VIEWS
══════════════════════════════════════════════ */

/* ── Board View ──────────────────────────────── */
function renderBoard() {
  const container = document.getElementById('board-columns');
  const statuses  = ['pending', 'in-progress', 'completed'];

  container.innerHTML = statuses.map(status => {
    const cfg  = STATUS_CONFIG[status];
    const cols = tasks
      .filter(t => t.status === status)
      .sort((a, b) => PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority]);

    const cards = cols.length
      ? cols.map(task => buildBoardCard(task)).join('')
      : `<div class="col-empty">No tasks here</div>`;

    return `
      <div class="board-col ${cfg.colClass}">
        <div class="col-header">
          <div class="col-title">
            <div class="col-dot"></div>
            ${cfg.label}
          </div>
          <span class="col-count">${cols.length}</span>
        </div>
        <div class="col-tasks">${cards}</div>
      </div>`;
  }).join('');

  // Attach card click listeners
  container.querySelectorAll('.task-card[data-id]').forEach(card => {
    card.addEventListener('click', () => openDetailModal(card.dataset.id));
  });
}

function buildBoardCard(task) {
  const assignee = getUserById(task.assigneeId);
  const av = assignee
    ? `<div class="avatar sm" style="background:${assignee.color}">${getInitials(assignee.name)}</div>`
    : '';
  const name = assignee ? assignee.name.split(' ')[0] : 'Unassigned';

  return `
    <div class="task-card" data-id="${task.id}">
      <div class="task-card-title">${esc(task.title)}</div>
      ${task.desc ? `<div class="task-desc-preview">${esc(task.desc)}</div>` : ''}
      <div class="task-card-meta">
        <div class="task-card-assignee">
          ${av}
          <span>${esc(name)}</span>
        </div>
        <div class="task-card-right">
          ${priorityTag(task.priority)}
          ${dueDateTag(task)}
        </div>
      </div>
    </div>`;
}

/* ── My Tasks View ───────────────────────────── */
function renderMyTasks() {
  const me = Auth.currentUser;
  const list = document.getElementById('my-tasks-list');

  let filtered = tasks.filter(t => t.assigneeId === me.id);

  if (myTasksFilter !== 'all') {
    filtered = filtered.filter(t => t.status === myTasksFilter);
  }

  filtered.sort((a, b) => {
    if (a.status !== b.status) {
      const order = { 'in-progress': 0, pending: 1, completed: 2 };
      return order[a.status] - order[b.status];
    }
    return PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority];
  });

  if (!filtered.length) {
    list.innerHTML = `<div style="text-align:center;padding:48px;color:var(--text-muted);font-size:.9rem;">No tasks found.</div>`;
    return;
  }

  const cfg = STATUS_CONFIG;
  list.innerHTML = filtered.map(task => `
    <div class="flat-task-card status-${task.status}" data-id="${task.id}">
      <div class="status-dot" style="background:${cfg[task.status].color}"></div>
      <div>
        <div class="flat-title">${esc(task.title)}</div>
        <div class="flat-meta">${cfg[task.status].label} · Due ${formatDate(task.due)}</div>
      </div>
      <div class="flat-right">
        ${priorityTag(task.priority)}
        ${dueDateTag(task)}
      </div>
    </div>
  `).join('');

  list.querySelectorAll('.flat-task-card[data-id]').forEach(card => {
    card.addEventListener('click', () => openDetailModal(card.dataset.id));
  });
}

/* ── Team View ───────────────────────────────── */
function renderTeam() {
  const grid  = document.getElementById('team-grid');
  const users = Auth.getAllUsers();

  grid.innerHTML = users.map(user => {
    const userTasks   = tasks.filter(t => t.assigneeId === user.id);
    const done        = userTasks.filter(t => t.status === 'completed').length;
    const inProgress  = userTasks.filter(t => t.status === 'in-progress').length;

    return `
      <div class="member-card">
        <div class="member-avatar-wrap">
          <div class="avatar lg" style="background:${user.color}">${getInitials(user.name)}</div>
        </div>
        <div class="member-name">${esc(user.name)}</div>
        <div class="member-email">${esc(user.email)}</div>
        <div class="member-stats">
          <div class="mstat">
            <div class="mstat-num">${userTasks.length}</div>
            <div class="mstat-label">Total</div>
          </div>
          <div class="mstat-divider"></div>
          <div class="mstat">
            <div class="mstat-num">${inProgress}</div>
            <div class="mstat-label">Active</div>
          </div>
          <div class="mstat-divider"></div>
          <div class="mstat">
            <div class="mstat-num">${done}</div>
            <div class="mstat-label">Done</div>
          </div>
        </div>
      </div>`;
  }).join('');
}

/* ── Switch View ─────────────────────────────── */
function switchView(viewName) {
  currentView = viewName;

  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));

  const viewEl = document.getElementById('view-' + viewName);
  if (viewEl) viewEl.classList.add('active');

  const navEl = document.querySelector(`.nav-item[data-view="${viewName}"]`);
  if (navEl) navEl.classList.add('active');

  const labels = { board: 'Board', 'my-tasks': 'My Tasks', team: 'Team' };
  document.getElementById('page-title').textContent = labels[viewName] || viewName;

  renderCurrentView();

  // Close sidebar on mobile
  document.getElementById('sidebar').classList.remove('open');
}

function renderCurrentView() {
  if (currentView === 'board')    renderBoard();
  if (currentView === 'my-tasks') renderMyTasks();
  if (currentView === 'team')     renderTeam();
}

/* ══════════════════════════════════════════════
   TASK MODAL (Create / Edit)
══════════════════════════════════════════════ */
function populateAssigneeDropdown(selectedId) {
  const sel = document.getElementById('modal-assignee');
  const users = Auth.getAllUsers();
  sel.innerHTML = users.map(u =>
    `<option value="${u.id}" ${u.id === selectedId ? 'selected' : ''}>${esc(u.name)}</option>`
  ).join('');
}

function openCreateModal() {
  editingTaskId = null;
  document.getElementById('modal-mode-label').textContent = 'New Task';
  document.getElementById('modal-title').value    = '';
  document.getElementById('modal-desc').value     = '';
  document.getElementById('modal-status').value   = 'pending';
  document.getElementById('modal-priority').value = 'medium';
  document.getElementById('modal-due').value      = todayStr();
  populateAssigneeDropdown(Auth.currentUser.id);
  document.getElementById('task-modal').classList.remove('hidden');
  document.getElementById('modal-title').focus();
}

function openEditModal(taskId) {
  const task = tasks.find(t => t.id === taskId);
  if (!task) return;
  editingTaskId = taskId;

  document.getElementById('modal-mode-label').textContent = 'Edit Task';
  document.getElementById('modal-title').value    = task.title;
  document.getElementById('modal-desc').value     = task.desc || '';
  document.getElementById('modal-status').value   = task.status;
  document.getElementById('modal-priority').value = task.priority;
  document.getElementById('modal-due').value      = task.due || '';
  populateAssigneeDropdown(task.assigneeId);

  document.getElementById('detail-modal').classList.add('hidden');
  document.getElementById('task-modal').classList.remove('hidden');
  document.getElementById('modal-title').focus();
}

function closeTaskModal() {
  document.getElementById('task-modal').classList.add('hidden');
  editingTaskId = null;
}

function saveTask() {
  const title = document.getElementById('modal-title').value.trim();
  if (!title) {
    document.getElementById('modal-title').focus();
    document.getElementById('modal-title').style.borderColor = 'var(--red)';
    setTimeout(() => document.getElementById('modal-title').style.borderColor = '', 1200);
    return;
  }

  const assigneeId = document.getElementById('modal-assignee').value;
  const status     = document.getElementById('modal-status').value;
  const priority   = document.getElementById('modal-priority').value;
  const due        = document.getElementById('modal-due').value;
  const desc       = document.getElementById('modal-desc').value.trim();
  const assignee   = getUserById(assigneeId);

  if (editingTaskId) {
    const idx = tasks.findIndex(t => t.id === editingTaskId);
    if (idx !== -1) {
      const old = tasks[idx];
      tasks[idx] = { ...old, title, desc, assigneeId, status, priority, due, updatedAt: new Date().toISOString() };
      addNotif(`✏ Task "${title}" updated.`);
    }
  } else {
    const newTask = {
      id: genId(), title, desc, assigneeId, status, priority, due,
      createdBy: Auth.currentUser.id,
      createdAt: new Date().toISOString(),
    };
    tasks.unshift(newTask);
    if (assignee && assignee.id !== Auth.currentUser.id) {
      addNotif(`📋 "${title}" assigned to ${assignee.name}.`);
    } else {
      addNotif(`✅ Task "${title}" created.`);
    }
  }

  saveTasks();
  closeTaskModal();
  renderCurrentView();
}

/* ══════════════════════════════════════════════
   DETAIL MODAL
══════════════════════════════════════════════ */
function openDetailModal(taskId) {
  const task = tasks.find(t => t.id === taskId);
  if (!task) return;
  detailTaskId = taskId;

  const assignee = getUserById(task.assigneeId);
  const createdBy = getUserById(task.createdBy);
  const cfg = STATUS_CONFIG[task.status];

  document.getElementById('detail-title').textContent = task.title;
  document.getElementById('detail-body').innerHTML = `
    <div class="detail-field">
      <div class="detail-label">Title</div>
      <div class="detail-value big">${esc(task.title)}</div>
    </div>

    ${task.desc ? `
    <div class="detail-field">
      <div class="detail-label">Description</div>
      <div class="detail-value">${esc(task.desc)}</div>
    </div>` : ''}

    <div class="detail-row">
      <div class="detail-field">
        <div class="detail-label">Status</div>
        <div class="detail-value">
          <span class="tag tag-ok" style="background:${cfg.color}22;color:${cfg.color}">
            ${cfg.label}
          </span>
        </div>
      </div>
      <div class="detail-field">
        <div class="detail-label">Priority</div>
        <div class="detail-value">${priorityTag(task.priority)}</div>
      </div>
    </div>

    <div class="detail-row">
      <div class="detail-field">
        <div class="detail-label">Assigned To</div>
        <div class="detail-value">
          <div class="detail-assignee">
            ${avatarHtml(assignee, 'sm')}
            <span>${assignee ? esc(assignee.name) : 'Unknown'}</span>
          </div>
        </div>
      </div>
      <div class="detail-field">
        <div class="detail-label">Due Date</div>
        <div class="detail-value">
          ${formatDate(task.due)}
          ${dueDateTag(task)}
        </div>
      </div>
    </div>

    <div class="detail-row">
      <div class="detail-field">
        <div class="detail-label">Created By</div>
        <div class="detail-value">
          <div class="detail-assignee">
            ${avatarHtml(createdBy, 'sm')}
            <span>${createdBy ? esc(createdBy.name) : 'Unknown'}</span>
          </div>
        </div>
      </div>
      <div class="detail-field">
        <div class="detail-label">Created At</div>
        <div class="detail-value">${formatDate(task.createdAt?.split('T')[0])}</div>
      </div>
    </div>

    <div class="detail-field" style="margin-top:8px">
      <div class="detail-label">Quick Status Change</div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:4px">
        ${Object.entries(STATUS_CONFIG).map(([s, c]) => `
          <button class="filter-pill ${task.status === s ? 'active' : ''}"
                  data-quick-status="${s}" style="font-size:.75rem;padding:5px 12px">
            ${c.label}
          </button>`).join('')}
      </div>
    </div>
  `;

  // Quick status change
  document.querySelectorAll('[data-quick-status]').forEach(btn => {
    btn.addEventListener('click', () => {
      const t = tasks.find(t => t.id === detailTaskId);
      if (t) {
        t.status = btn.dataset.quickStatus;
        saveTasks();
        addNotif(`🔄 "${t.title}" moved to ${STATUS_CONFIG[t.status].label}.`);
        openDetailModal(detailTaskId); // re-render
        renderCurrentView();
      }
    });
  });

  document.getElementById('detail-modal').classList.remove('hidden');
}

function closeDetailModal() {
  document.getElementById('detail-modal').classList.add('hidden');
  detailTaskId = null;
}

function deleteTask(taskId) {
  const task = tasks.find(t => t.id === taskId);
  if (!task) return;
  if (!confirm(`Delete "${task.title}"? This cannot be undone.`)) return;
  tasks = tasks.filter(t => t.id !== taskId);
  saveTasks();
  addNotif(`🗑 Task "${task.title}" deleted.`);
  closeDetailModal();
  renderCurrentView();
}

/* ══════════════════════════════════════════════
   APP INIT
══════════════════════════════════════════════ */
function initApp() {
  loadTasks();
  loadNotifs();
  seedDemoTasks();
  checkDueReminders();
  renderSidebarUser();
  renderNotifBadge();
  switchView('board');
}

function showApp() {
  document.getElementById('auth-screen').classList.add('hidden');
  document.getElementById('app-shell').classList.remove('hidden');
  initApp();
}

function showAuth() {
  document.getElementById('auth-screen').classList.remove('hidden');
  document.getElementById('app-shell').classList.add('hidden');
}

/* ══════════════════════════════════════════════
   EVENT LISTENERS — AUTH
══════════════════════════════════════════════ */
document.addEventListener('DOMContentLoaded', () => {

  // Auto-login if session exists
  if (Auth.init()) {
    showApp();
  }

  // Login
  document.getElementById('login-btn').addEventListener('click', () => {
    const email    = document.getElementById('login-email').value;
    const password = document.getElementById('login-password').value;
    const errEl    = document.getElementById('login-error');
    try {
      Auth.login(email, password);
      errEl.classList.add('hidden');
      showApp();
    } catch (e) {
      errEl.textContent = e.message;
      errEl.classList.remove('hidden');
    }
  });

  document.getElementById('login-email').addEventListener('keydown', e => {
    if (e.key === 'Enter') document.getElementById('login-password').focus();
  });
  document.getElementById('login-password').addEventListener('keydown', e => {
    if (e.key === 'Enter') document.getElementById('login-btn').click();
  });

  // Sign up
  document.getElementById('signup-btn').addEventListener('click', () => {
    const name     = document.getElementById('signup-name').value;
    const email    = document.getElementById('signup-email').value;
    const password = document.getElementById('signup-password').value;
    const errEl    = document.getElementById('signup-error');
    try {
      Auth.signup(name, email, password);
      errEl.classList.add('hidden');
      showApp();
    } catch (e) {
      errEl.textContent = e.message;
      errEl.classList.remove('hidden');
    }
  });

  // Toggle auth forms
  document.getElementById('goto-signup').addEventListener('click', e => {
    e.preventDefault();
    document.getElementById('login-form').classList.remove('active');
    document.getElementById('signup-form').classList.add('active');
  });
  document.getElementById('goto-login').addEventListener('click', e => {
    e.preventDefault();
    document.getElementById('signup-form').classList.remove('active');
    document.getElementById('login-form').classList.add('active');
  });

  // Demo accounts
  document.querySelectorAll('.demo-pill').forEach(btn => {
    btn.addEventListener('click', () => {
      document.getElementById('login-email').value    = btn.dataset.email;
      document.getElementById('login-password').value = btn.dataset.pass;
      document.getElementById('login-btn').click();
    });
  });

  // Logout
  document.getElementById('logout-btn').addEventListener('click', () => {
    Auth.logout();
    showAuth();
  });

/* ══════════════════════════════════════════════
   EVENT LISTENERS — APP
══════════════════════════════════════════════ */

  // Nav items
  document.querySelectorAll('.nav-item').forEach(item => {
    item.addEventListener('click', e => {
      e.preventDefault();
      switchView(item.dataset.view);
    });
  });

  // New task button
  document.getElementById('new-task-btn').addEventListener('click', openCreateModal);

  // Task modal
  document.getElementById('modal-close').addEventListener('click',  closeTaskModal);
  document.getElementById('modal-cancel').addEventListener('click', closeTaskModal);
  document.getElementById('modal-save').addEventListener('click',   saveTask);
  document.getElementById('task-modal').addEventListener('click', e => {
    if (e.target === document.getElementById('task-modal')) closeTaskModal();
  });

  // Detail modal
  document.getElementById('detail-close').addEventListener('click',  closeDetailModal);
  document.getElementById('detail-edit').addEventListener('click',   () => openEditModal(detailTaskId));
  document.getElementById('detail-delete').addEventListener('click', () => deleteTask(detailTaskId));
  document.getElementById('detail-modal').addEventListener('click', e => {
    if (e.target === document.getElementById('detail-modal')) closeDetailModal();
  });

  // Escape key closes modals
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      closeTaskModal();
      closeDetailModal();
      document.getElementById('notif-dropdown').classList.add('hidden');
    }
  });

  // Notifications
  document.getElementById('notif-bell').addEventListener('click', e => {
    e.stopPropagation();
    const dd = document.getElementById('notif-dropdown');
    dd.classList.toggle('hidden');
    if (!dd.classList.contains('hidden')) renderNotifList();
  });

  document.getElementById('clear-notifs').addEventListener('click', () => {
    notifications = [];
    saveNotifs();
    renderNotifBadge();
    renderNotifList();
  });

  document.addEventListener('click', e => {
    const dd = document.getElementById('notif-dropdown');
    if (!dd.classList.contains('hidden') &&
        !dd.contains(e.target) &&
        !document.getElementById('notif-bell').contains(e.target)) {
      dd.classList.add('hidden');
    }
  });

  // My Tasks filter pills
  document.querySelectorAll('.filter-pill').forEach(pill => {
    pill.addEventListener('click', () => {
      document.querySelectorAll('.filter-pill').forEach(p => p.classList.remove('active'));
      pill.classList.add('active');
      myTasksFilter = pill.dataset.status;
      renderMyTasks();
    });
  });

  // Mobile sidebar toggle
  document.getElementById('menu-toggle').addEventListener('click', () => {
    document.getElementById('sidebar').classList.toggle('open');
  });

  // Ctrl+Enter in modal
  document.getElementById('task-modal').addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') saveTask();
  });
});
