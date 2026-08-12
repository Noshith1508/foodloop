// app.js — shared helpers used by every page (session, fetch wrapper, toast, topbar)

const FoodLoop = (() => {
  const SESSION_KEY = 'foodloop_session';

  function getSession() {
    const raw = localStorage.getItem(SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  }

  function setSession(user) {
    localStorage.setItem(SESSION_KEY, JSON.stringify(user));
  }

  function clearSession() {
    localStorage.removeItem(SESSION_KEY);
  }

  function requireRole(roles) {
    const user = getSession();
    if (!user || !roles.includes(user.role)) {
      window.location.href = '/index.html';
      return null;
    }
    return user;
  }

  async function api(path, options = {}) {
    const res = await fetch('/api' + path, {
      headers: { 'Content-Type': 'application/json' },
      ...options,
      body: options.body ? JSON.stringify(options.body) : undefined
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || 'Something went wrong.');
    }
    return data;
  }

  function toast(message, type = '') {
    let el = document.getElementById('__toast');
    if (!el) {
      el = document.createElement('div');
      el.id = '__toast';
      el.className = 'toast';
      document.body.appendChild(el);
    }
    el.textContent = message;
    el.className = 'toast show ' + type;
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.remove('show'), 3200);
  }

  function renderTopbar(activeHref) {
    const user = getSession();
    const mount = document.getElementById('topbar');
    if (!mount) return;

    const links = {
      donor: [{ href: '/donor.html', label: 'My Donations' }],
      ngo: [{ href: '/ngo.html', label: 'Available Donations' }],
      volunteer: [{ href: '/volunteer.html', label: 'My Pickups' }],
      admin: []
    };
    const navLinks = user ? (links[user.role] || []) : [];
    navLinks.push({ href: '/admin.html', label: 'Impact' });

    mount.innerHTML = `
      <a class="brand" href="/index.html"><span class="mark"></span>FoodLoop</a>
      <nav>
        ${navLinks.map(l => `<a href="${l.href}" style="${activeHref===l.href ? 'color:white;font-weight:700;' : ''}">${l.label}</a>`).join('')}
        ${user ? `<span class="user-chip">${user.name} · ${user.role}</span><button class="logout-btn" id="__logout">Log out</button>` : `<a href="/index.html">Log in</a>`}
      </nav>
    `;

    const logoutBtn = document.getElementById('__logout');
    if (logoutBtn) {
      logoutBtn.addEventListener('click', () => {
        clearSession();
        window.location.href = '/index.html';
      });
    }
  }

  function fmtMinutes(min) {
    if (min < 0) return 'expired';
    if (min < 60) return `${min} min`;
    const h = Math.floor(min / 60), m = min % 60;
    return `${h}h ${m}m`;
  }

  function urgencyBadge(urgency) {
    if (urgency.minutesRemaining < 0) {
      return `<span class="badge badge-critical">Expired</span>`;
    }
    const cls = { critical: 'badge-critical', high: 'badge-high', normal: 'badge-normal' }[urgency.level];
    const label = { critical: 'Critical', high: 'High', normal: 'Normal' }[urgency.level];
    return `<span class="badge ${cls}">${label} — ${fmtMinutes(urgency.minutesRemaining)} left</span>`;
  }

  function statusBadge(status) {
    const labels = {
      posted: 'Awaiting match', accepted: 'Accepted by NGO', assigned: 'Volunteer assigned',
      completed: 'Completed', expired: 'Expired'
    };
    return `<span class="badge badge-status">${labels[status] || status}</span>`;
  }

  return { getSession, setSession, clearSession, requireRole, api, toast, renderTopbar, fmtMinutes, urgencyBadge, statusBadge };
})();
