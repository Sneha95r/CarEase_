/* Shared CarEase API, Formatting, Status Badges & Notifications Utilities */
(function (global) {
  'use strict';

  async function apiRequest(url, options = {}) {
    const config = {
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {})
      },
      ...options
    };

    const response = await fetch(url, config);
    const data = await response.json().catch(() => ({}));

    if (response.status === 401 && !url.includes('/api/auth/login') && !url.includes('/api/auth/register')) {
      window.location.href = '/login?reason=expired';
      throw new Error(data.message || 'Session expired');
    }

    if (!response.ok || data.success === false) {
      const error = new Error(data.message || `Request failed (${response.status})`);
      error.status = response.status;
      error.data = data;
      throw error;
    }

    return data;
  }

  function formatINR(amount) {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0
    }).format(amount || 0);
  }

  function formatDate(dateVal) {
    if (!dateVal) return '—';
    const d = new Date(dateVal);
    if (Number.isNaN(d.getTime())) return String(dateVal);
    return d.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
  }

  function formatDateTime(dateVal) {
    if (!dateVal) return '—';
    const d = new Date(dateVal);
    if (Number.isNaN(d.getTime())) return String(dateVal);
    return d.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  function isoDate(dateVal) {
    if (!dateVal) return '';
    const d = new Date(dateVal);
    if (Number.isNaN(d.getTime())) return '';
    return d.toISOString().split('T')[0];
  }

  function getInitials(name) {
    if (!name) return 'CE';
    return name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0].toUpperCase())
      .join('');
  }

  async function logoutUser() {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // Ignore network errors during logout redirect
    }
    window.location.href = '/login';
  }

  function escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function statusBadgeColor(status) {
    const s = String(status || '').toUpperCase();
    if (['REQUESTED', 'UNDER_REVIEW', 'PENDING'].includes(s)) return 'amber';
    if (['APPROVED', 'DRIVER_REQUESTED'].includes(s)) return 'blue';
    if (['ACCEPTED', 'DRIVER_ACCEPTED', 'CONFIRMED', 'ACTIVE', 'AGREED', 'PAID', 'ON_THE_WAY', 'TRIP_STARTED'].includes(s)) return 'green';
    if (['DECLINED', 'REJECTED', 'CANCELLED', 'EXPIRED'].includes(s)) return 'red';
    if (['DRIVER_SEARCHING', 'REAPPROVAL_REQUIRED'].includes(s)) return 'purple';
    return 'neutral';
  }

  function renderStatusBadge(status) {
    const label = String(status || 'PENDING').replace(/_/g, ' ');
    return `<span class="wf-badge ${statusBadgeColor(status)}">${escapeHtml(label)}</span>`;
  }

  function renderTimeline(timeline = []) {
    if (!Array.isArray(timeline) || timeline.length === 0) {
      return '<div style="font-size:0.82rem;color:#94a3b8;">No timeline events yet.</div>';
    }
    return `
      <div class="wf-timeline">
        ${timeline
          .map(
            (ev) => `
          <div class="wf-timeline-step">
            <div class="wf-timeline-title">${escapeHtml(ev.label || ev.status)}</div>
            <div class="wf-timeline-msg">${escapeHtml(ev.message || '')}</div>
            <div class="wf-timeline-meta">${escapeHtml(ev.actorRole || 'SYSTEM')} • ${formatDateTime(ev.timestamp)}</div>
          </div>
        `
          )
          .join('')}
      </div>
    `;
  }

  function initNotificationBell({ containerSelector = '.top-navbar-actions', onNewNotification = null } = {}) {
    const actionsEl = document.querySelector(containerSelector);
    if (!actionsEl) return null;

    // Remove legacy static bell button if present
    const legacyBtn = actionsEl.querySelector('button[title="Notifications"]');
    if (legacyBtn) legacyBtn.remove();

    const wrapper = document.createElement('div');
    wrapper.className = 'notif-wrapper';
    wrapper.innerHTML = `
      <button type="button" class="icon-btn" id="wfNotifBtn" title="Notifications">
        <i class="fa-regular fa-bell"></i>
        <span class="notif-count-badge" id="wfNotifCount">0</span>
      </button>
      <div class="notif-dropdown" id="wfNotifDropdown">
        <div class="notif-dropdown-header">
          <span><i class="fa-solid fa-bell" style="color:#6366f1;margin-right:6px;"></i> Notifications</span>
          <button type="button" id="wfMarkAllReadBtn" style="font-size:0.75rem;color:#60a5fa;font-weight:600;">Mark all read</button>
        </div>
        <div class="notif-dropdown-list" id="wfNotifList">
          <div style="padding:20px;text-align:center;color:#94a3b8;font-size:0.82rem;">Loading...</div>
        </div>
      </div>
    `;
    actionsEl.prepend(wrapper);

    const btn = wrapper.querySelector('#wfNotifBtn');
    const dropdown = wrapper.querySelector('#wfNotifDropdown');
    const countEl = wrapper.querySelector('#wfNotifCount');
    const listEl = wrapper.querySelector('#wfNotifList');
    const markAllBtn = wrapper.querySelector('#wfMarkAllReadBtn');
    let lastUnread = null;

    async function fetchNotifications() {
      try {
        const res = await apiRequest('/api/notifications');
        const unread = res.unreadCount || 0;
        countEl.textContent = unread > 99 ? '99+' : String(unread);
        countEl.classList.toggle('visible', unread > 0);

        if (lastUnread !== null && unread > lastUnread && typeof onNewNotification === 'function') {
          onNewNotification(res.notifications[0]);
        }
        lastUnread = unread;

        const items = res.notifications || [];
        if (items.length === 0) {
          listEl.innerHTML = '<div style="padding:22px;text-align:center;color:#94a3b8;font-size:0.82rem;">No notifications yet.</div>';
          return;
        }
        listEl.innerHTML = items
          .map(
            (n) => `
          <div class="notif-item ${n.isRead ? '' : 'unread'}" data-nid="${n._id}">
            <div class="notif-item-title">${escapeHtml(n.title)}</div>
            <div class="notif-item-msg">${escapeHtml(n.message)}</div>
            <div class="notif-item-time">${formatDateTime(n.createdAt)}</div>
          </div>
        `
          )
          .join('');

        listEl.querySelectorAll('.notif-item').forEach((el) => {
          el.addEventListener('click', async () => {
            const nid = el.getAttribute('data-nid');
            if (!nid) return;
            try {
              await apiRequest(`/api/notifications/${nid}/read`, { method: 'PATCH' });
              await fetchNotifications();
            } catch {}
          });
        });
      } catch {
        // Silent background polling
      }
    }

    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      dropdown.classList.toggle('open');
      if (dropdown.classList.contains('open')) fetchNotifications();
    });

    document.addEventListener('click', (e) => {
      if (!wrapper.contains(e.target)) dropdown.classList.remove('open');
    });

    markAllBtn.addEventListener('click', async (e) => {
      e.stopPropagation();
      try {
        await apiRequest('/api/notifications/read-all', { method: 'PATCH' });
        await fetchNotifications();
      } catch {}
    });

    fetchNotifications();
    const timer = setInterval(fetchNotifications, 10000);
    return { refresh: fetchNotifications, stop: () => clearInterval(timer) };
  }

  global.CarEaseAPI = {
    request: apiRequest,
    formatINR,
    formatDate,
    formatDateTime,
    isoDate,
    getInitials,
    logout: logoutUser,
    escapeHtml,
    statusBadgeColor,
    renderStatusBadge,
    renderTimeline,
    initNotificationBell
  };
})(window);
