/* ═══════════════════════════════════════════════
   TEAMTASK — auth.js
   User Authentication (localStorage-based)
═══════════════════════════════════════════════ */

'use strict';

const AUTH_STORE = 'teamtask_users';
const SESSION_STORE = 'teamtask_session';

/* ── Seed demo users if first run ────────────── */
(function seedDemoUsers() {
  const existing = getUsers();
  if (existing.length > 0) return;

  const demos = [
    { id: 'u1', name: 'Alice Johnson', email: 'alice@team.com', password: 'password123', color: '#0d9488', joined: new Date().toISOString() },
    { id: 'u2', name: 'Bob Martinez',  email: 'bob@team.com',   password: 'password123', color: '#2563eb', joined: new Date().toISOString() },
    { id: 'u3', name: 'Carol Singh',   email: 'carol@team.com', password: 'password123', color: '#d97706', joined: new Date().toISOString() },
  ];
  localStorage.setItem(AUTH_STORE, JSON.stringify(demos));
})();

/* ── Storage helpers ─────────────────────────── */
function getUsers() {
  try { return JSON.parse(localStorage.getItem(AUTH_STORE) || '[]'); }
  catch { return []; }
}

function saveUsers(users) {
  localStorage.setItem(AUTH_STORE, JSON.stringify(users));
}

function getSession() {
  try { return JSON.parse(localStorage.getItem(SESSION_STORE) || 'null'); }
  catch { return null; }
}

function setSession(user) {
  localStorage.setItem(SESSION_STORE, JSON.stringify(user));
}

function clearSession() {
  localStorage.removeItem(SESSION_STORE);
}

/* ── Auth API ────────────────────────────────── */
const Auth = {

  currentUser: null,

  init() {
    const session = getSession();
    if (session) {
      // Re-validate against stored users (password may have changed)
      const user = getUsers().find(u => u.id === session.id);
      if (user) {
        this.currentUser = user;
        return true; // already logged in
      }
    }
    return false;
  },

  login(email, password) {
    const users = getUsers();
    const user = users.find(
      u => u.email.toLowerCase() === email.trim().toLowerCase() && u.password === password
    );
    if (!user) throw new Error('Invalid email or password.');
    this.currentUser = user;
    setSession(user);
    return user;
  },

  signup(name, email, password) {
    if (!name.trim())  throw new Error('Name is required.');
    if (!email.trim()) throw new Error('Email is required.');
    if (password.length < 6) throw new Error('Password must be at least 6 characters.');

    const users = getUsers();
    if (users.find(u => u.email.toLowerCase() === email.trim().toLowerCase())) {
      throw new Error('An account with this email already exists.');
    }

    const newUser = {
      id:       'u' + Date.now(),
      name:     name.trim(),
      email:    email.trim().toLowerCase(),
      password,
      color:    randomColor(),
      joined:   new Date().toISOString(),
    };

    users.push(newUser);
    saveUsers(users);
    this.currentUser = newUser;
    setSession(newUser);
    return newUser;
  },

  logout() {
    this.currentUser = null;
    clearSession();
  },

  getAllUsers() {
    // Return users without passwords
    return getUsers().map(({ password: _, ...u }) => u);
  },
};

/* ── Helpers ─────────────────────────────────── */
function randomColor() {
  const palette = ['#0d9488','#2563eb','#d97706','#dc2626','#7c3aed','#059669','#db2777'];
  return palette[Math.floor(Math.random() * palette.length)];
}

function getInitials(name) {
  return name.split(' ').map(p => p[0]).join('').toUpperCase().slice(0, 2);
}
