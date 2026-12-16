'use strict';

const state = {
  user: null,
  driver: null,
  assignments: [],
  trips: [],
  earnings: { summary: {}, fees: [] }
};

let currentTripFilter = 'all';
const {
  formatINR,
  formatDate,
  formatDateTime,
  isoDate,
  getInitials,
  escapeHtml,
  renderStatusBadge
} = window.CarEaseAPI;

const TRIP_STATUS_LABELS = {
  ASSIGNED: 'Assigned',
  ACCEPTED: 'Accepted',
  ON_THE_WAY: 'On The Way',
  TRIP_STARTED: 'Trip Started',
  TRIP_COMPLETED: 'Completed',
  CANCELLED: 'Cancelled'
};

function getBadgeClass(status) {
  if (status === 'TRIP_COMPLETED' || status === 'ACCEPTED') return 'approved';
  if (status === 'ON_THE_WAY' || status === 'TRIP_STARTED' || status === 'ASSIGNED') return 'pending';
  return 'cancelled';
}

function showToast(message, type = 'success') {
  const container = document.getElementById('toastContainer');
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  const icon = type === 'danger' ? 'fa-circle-exclamation' : type === 'warning' ? 'fa-triangle-exclamation' : 'fa-circle-check';
  toast.innerHTML = `<i class="fa-solid ${icon}" style="font-size:1.2rem;"></i><div><div style="font-weight:700;font-size:0.9rem;">${escapeHtml(message)}</div></div>`;
  container.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateX(40px)';
    setTimeout(() => toast.remove(), 300);
  }, 3200);
}

function initNavigation() {
  const titles = {
    'trip-requests': { title: 'New Trip Requests', sub: 'Review incoming assignment requests, inspect proposed fees & accept or decline' },
    trips: { title: 'My Assigned Trips', sub: 'Update trip progress & view customer pickup details' },
    vehicle: { title: 'Assigned Vehicle', sub: 'Inspect your currently assigned CarEase vehicle specifications' },
    earnings: { title: 'Earnings Summary', sub: 'Your agreed and paid commercial driver fees (INR)' },
    profile: { title: 'Driver Profile', sub: 'Licence details, duty status, city and contact information' }
  };

  document.querySelectorAll('.nav-item').forEach((item) => {
    item.addEventListener('click', () => {
      const view = item.getAttribute('data-view');
      if (!view) return;
      document.querySelectorAll('.nav-item').forEach((n) => n.classList.remove('active'));
      item.classList.add('active');
      document.querySelectorAll('.view-section').forEach((s) => s.classList.toggle('active', s.id === view + 'View'));
      if (titles[view]) {
        document.getElementById('pageTitle').textContent = titles[view].title;
        document.getElementById('pageSubtitle').textContent = titles[view].sub;
      }
    });
  });
}

async function refreshDriverData() {
  const [meRes, reqRes, tripsRes, earnRes] = await Promise.all([
    CarEaseAPI.request('/api/auth/me'),
    CarEaseAPI.request('/api/driver/assignment-requests'),
    CarEaseAPI.request('/api/driver/my-trips'),
    CarEaseAPI.request('/api/driver/earnings')
  ]);

  state.user = meRes.user;
  state.driver = tripsRes.driver || reqRes.driver;
  state.assignments = reqRes.assignments || [];
  state.trips = tripsRes.trips || [];
  state.earnings = earnRes || { summary: {}, fees: [] };

  if (state.driver) {
    document.getElementById('driverName').textContent = state.driver.fullName;
    document.getElementById('driverAvatar').textContent = getInitials(state.driver.fullName);
    document.getElementById('driverDutyLabel').textContent = `Status: ${state.driver.availability.toUpperCase()}`;
    document.getElementById('dutyBtnText').textContent =
      state.driver.availability === 'off-duty' ? 'Go Active' : 'Go Off-Duty';
  }

  renderDashboardKPIs();
  renderAssignmentRequests();
  renderTrips();
  renderAssignedVehicle();
  renderEarnings();
  renderProfile();
}

function renderDashboardKPIs() {
  const pendingReqCount = state.assignments.filter((a) => a.assignmentStatus === 'PENDING').length;
  const upcoming = state.trips.filter((t) => ['ASSIGNED', 'ACCEPTED', 'ON_THE_WAY'].includes(t.status)).length;
  const active = state.trips.filter((t) => t.status === 'TRIP_STARTED').length;
  const completed = state.trips.filter((t) => t.status === 'TRIP_COMPLETED').length;
  const es = state.earnings.summary || {};

  document.getElementById('driverRequestsBadge').textContent = pendingReqCount;
  document.getElementById('kpiPendingRequests').textContent = pendingReqCount;
  document.getElementById('kpiUpcomingTripsTop').textContent = upcoming;
  document.getElementById('kpiAgreedUpcoming').textContent = formatINR(es.agreedUpcoming || 0);
  document.getElementById('kpiLifetimeTop').textContent = formatINR(es.lifetimeEarnings || 0);

  document.getElementById('kpiUpcomingTrips').textContent = upcoming;
  document.getElementById('kpiActiveTrips').textContent = active;
  document.getElementById('kpiCompletedTrips').textContent = completed;
  document.getElementById('kpiEarnings').textContent = formatINR(es.lifetimeEarnings || 0);
  document.getElementById('kpiDriverRating').textContent = state.driver?.rating || '4.8';
  document.getElementById('driverActiveBadge').textContent = upcoming + active;
}

function renderAssignmentRequests() {
  const pendingContainer = document.getElementById('pendingRequestsContainer');
  const historyBody = document.getElementById('assignmentHistoryBody');

  const pending = state.assignments.filter((a) => a.assignmentStatus === 'PENDING');
  const past = state.assignments.filter((a) => a.assignmentStatus !== 'PENDING');

  if (pending.length === 0) {
    pendingContainer.innerHTML =
      '<div style="grid-column:1/-1;text-align:center;padding:34px;color:var(--text-muted);"><i class="fa-solid fa-inbox" style="font-size:2.2rem;margin-bottom:8px;opacity:0.5;"></i><div>No pending trip assignment requests right now.</div></div>';
  } else {
    pendingContainer.innerHTML = pending
      .map((a) => {
        const r = a.reservationId || {};
        const car = r.car || {};
        const cust = r.customer || {};
        const feeDoc = a.driverFeeDetails;
        const fd = a.feeDetails || {};
        const isReapproval = feeDoc?.paymentStatus === 'REAPPROVAL_REQUIRED';

        return `
          <div class="request-card">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;">
              <div>
                <div style="font-size:0.75rem;color:var(--accent-cyan);font-weight:700;">${escapeHtml(r.bookingId || '')} • ${escapeHtml(a.assignmentCode)}</div>
                <div style="font-size:1.1rem;font-weight:800;margin-top:2px;">${escapeHtml(car.name || 'Vehicle')}</div>
                <div style="font-size:0.78rem;color:var(--text-muted);">${escapeHtml(car.registrationNumber || '')} • ${escapeHtml(car.city || '')}</div>
              </div>
              ${renderStatusBadge(isReapproval ? 'REAPPROVAL_REQUIRED' : 'PENDING')}
            </div>

            <div style="font-size:0.84rem;display:flex;flex-direction:column;gap:5px;">
              <div><i class="fa-solid fa-user" style="color:var(--primary);width:18px;"></i> <strong>Customer:</strong> ${escapeHtml(cust.name || 'Customer')} (${escapeHtml(cust.phone || '—')})</div>
              <div><i class="fa-solid fa-location-dot" style="color:var(--accent-emerald);width:18px;"></i> <strong>Pickup:</strong> ${escapeHtml(r.pickupLocation || '—')}</div>
              <div><i class="fa-solid fa-flag-checkered" style="color:var(--accent-amber);width:18px;"></i> <strong>Drop-off:</strong> ${escapeHtml(r.dropoffLocation || '—')}</div>
              <div><i class="fa-solid fa-calendar" style="color:var(--accent-cyan);width:18px;"></i> <strong>Window:</strong> ${formatDateTime(r.pickupDate)} → ${formatDateTime(r.returnDate)} (${r.days || 1}d)</div>
              <div><i class="fa-solid fa-road" style="color:var(--text-muted);width:18px;"></i> <strong>Est. Distance:</strong> ${r.estimatedKm || 0} km</div>
              ${r.notes ? `<div style="color:var(--text-muted);font-size:0.78rem;"><i class="fa-solid fa-note-sticky" style="width:18px;"></i> ${escapeHtml(r.notes)}</div>` : ''}
            </div>

            <div class="fee-summary-box">
              <div style="display:flex;justify-content:space-between;align-items:center;">
                <span style="font-size:0.8rem;font-weight:700;color:#34d399;">PROPOSED DRIVER FEE (INR)</span>
                <strong style="font-size:1.25rem;color:#34d399;">${formatINR(a.proposedFee)}</strong>
              </div>
              <div style="font-size:0.75rem;color:var(--text-muted);margin-top:4px;">
                ${fd.feeType === 'FIXED_TRIP' ? 'Fixed Trip Fee' : `${formatINR(fd.dailyRate || 1200)}/day × ${fd.numberOfDays || r.days || 1} day(s)`}
                ${fd.additionalAllowance ? ` + Allowance ${formatINR(fd.additionalAllowance)}` : ''}
                ${fd.overtimeFee ? ` + Overtime ${formatINR(fd.overtimeFee)}` : ''}
                ${fd.managerAdjustment ? ` + Adj ${formatINR(fd.managerAdjustment)}` : ''}
              </div>
              <div style="font-size:0.72rem;color:#fbbf24;margin-top:4px;">
                <i class="fa-regular fa-clock"></i> Expires: ${formatDateTime(a.expiresAt)}
              </div>
            </div>

            <div style="display:flex;gap:10px;margin-top:auto;">
              <button type="button" class="btn btn-success" style="flex:1;" onclick="acceptAssignment('${a._id}')">
                <i class="fa-solid fa-check"></i> ACCEPT REQUEST
              </button>
              <button type="button" class="btn btn-danger" style="flex:1;" onclick="openDeclineModal('${a._id}')">
                <i class="fa-solid fa-xmark"></i> DECLINE REQUEST
              </button>
            </div>
          </div>
        `;
      })
      .join('');
  }

  historyBody.innerHTML = '';
  if (past.length === 0) {
    historyBody.innerHTML = '<tr><td colspan="7" style="text-align:center;color:var(--text-muted);padding:24px;">No past assignment responses yet.</td></tr>';
  } else {
    past.forEach((a) => {
      const r = a.reservationId || {};
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td><strong>${escapeHtml(a.assignmentCode)}</strong></td>
        <td>${escapeHtml(r.bookingId || '—')}</td>
        <td>${escapeHtml(r.car?.name || '—')}</td>
        <td>${isoDate(r.pickupDate)} → ${isoDate(r.returnDate)}</td>
        <td><strong style="color:var(--accent-emerald);">${formatINR(a.acceptedFee ?? a.proposedFee)}</strong></td>
        <td>${renderStatusBadge(a.assignmentStatus)}</td>
        <td style="font-size:0.78rem;color:var(--text-muted);">${escapeHtml(a.declineReason || (a.respondedAt ? formatDateTime(a.respondedAt) : '—'))}</td>
      `;
      historyBody.appendChild(tr);
    });
  }
}

async function acceptAssignment(asgId) {
  try {
    const res = await CarEaseAPI.request(`/api/driver/assignments/${asgId}/accept`, {
      method: 'PATCH'
    });
    showToast(res.message || 'Assignment accepted!', 'success');
    await refreshDriverData();
  } catch (err) {
    showToast(err.message, 'danger');
  }
}

function openDeclineModal(asgId) {
  document.getElementById('declineAsgId').value = asgId;
  document.getElementById('declineReasonInput').value = '';
  document.getElementById('declineModal').classList.add('active');
}

function closeDeclineModal() {
  document.getElementById('declineModal').classList.remove('active');
}

async function confirmDeclineAssignment() {
  const asgId = document.getElementById('declineAsgId').value;
  const declineReason = document.getElementById('declineReasonInput').value.trim();
  if (!asgId) return;
  try {
    const res = await CarEaseAPI.request(`/api/driver/assignments/${asgId}/decline`, {
      method: 'PATCH',
      body: JSON.stringify({ declineReason })
    });
    closeDeclineModal();
    showToast(res.message || 'Assignment declined.', 'warning');
    await refreshDriverData();
  } catch (err) {
    showToast(err.message, 'danger');
  }
}

function filterTrips(filterName, btn) {
  currentTripFilter = filterName;
  document.querySelectorAll('#tripTabs .tab-btn').forEach((b) => b.classList.remove('active'));
  if (btn) btn.classList.add('active');
  renderTrips();
}

function renderTrips() {
  const tbody = document.getElementById('driverTripsBody');
  tbody.innerHTML = '';

  const filtered = state.trips.filter((t) => {
    if (currentTripFilter === 'upcoming') return ['ASSIGNED', 'ACCEPTED', 'ON_THE_WAY'].includes(t.status);
    if (currentTripFilter === 'active') return t.status === 'TRIP_STARTED';
    if (currentTripFilter === 'completed') return t.status === 'TRIP_COMPLETED';
    if (currentTripFilter === 'cancelled') return t.status === 'CANCELLED';
    return true;
  });

  if (filtered.length === 0) {
    tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;color:var(--text-muted);padding:32px;">No trips found in this category.</td></tr>';
    return;
  }

  const allStatuses = ['ASSIGNED', 'ACCEPTED', 'ON_THE_WAY', 'TRIP_STARTED', 'TRIP_COMPLETED', 'CANCELLED'];

  filtered.forEach((t) => {
    const tr = document.createElement('tr');
    const options = allStatuses
      .map((st) => `<option value="${st}" ${t.status === st ? 'selected' : ''}>${st}</option>`)
      .join('');

    tr.innerHTML = `
      <td>
        <strong>${escapeHtml(t.tripCode)}</strong>
        <div style="font-size:0.76rem;color:var(--text-muted);">Booking: ${escapeHtml(t.reservation?.bookingId || '—')}</div>
      </td>
      <td>
        <div style="font-weight:700;">${escapeHtml(t.car?.name || 'Vehicle')}</div>
        <div style="font-size:0.76rem;color:var(--text-muted);">${escapeHtml(t.car?.registrationNumber || '')}</div>
      </td>
      <td>
        <div style="font-weight:700;">${escapeHtml(t.customer?.name || 'Customer')}</div>
        <div style="font-size:0.76rem;color:var(--accent-cyan);">${escapeHtml(t.customer?.phone || '')}</div>
      </td>
      <td>
        <div><i class="fa-solid fa-location-dot" style="color:var(--accent-emerald);"></i> ${escapeHtml(t.pickupLocation)}</div>
        <div style="font-size:0.78rem;color:var(--text-muted);margin-top:3px;"><i class="fa-solid fa-flag-checkered" style="color:var(--accent-amber);"></i> ${escapeHtml(t.dropoffLocation)}</div>
      </td>
      <td>${isoDate(t.pickupDate)} → ${isoDate(t.returnDate)}</td>
      <td>
        <strong style="color:var(--accent-emerald);">${formatINR(t.driverEarnings)}</strong>
        ${t.driverFeeId?.paymentStatus ? `<div style="font-size:0.7rem;color:var(--text-muted);">${escapeHtml(t.driverFeeId.paymentStatus)}</div>` : ''}
      </td>
      <td><span class="status-badge ${getBadgeClass(t.status)}">${escapeHtml(TRIP_STATUS_LABELS[t.status] || t.status)}</span></td>
      <td>
        <select class="form-control" style="padding:6px 10px;font-size:0.8rem;min-width:165px;" onchange="updateTripStatus('${t._id}', this.value)">
          ${options}
        </select>
      </td>
    `;
    tbody.appendChild(tr);
  });
}

async function updateTripStatus(tripId, status) {
  try {
    const res = await CarEaseAPI.request(`/api/drivers/trips/${tripId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status })
    });
    showToast(res.message || `Trip updated to ${status}`, 'success');
    await refreshDriverData();
  } catch (err) {
    showToast(err.message, 'danger');
  }
}

async function toggleMyDuty() {
  try {
    const next = state.driver?.availability === 'off-duty' ? 'active' : 'off-duty';
    const res = await CarEaseAPI.request('/api/drivers/me/availability', {
      method: 'PATCH',
      body: JSON.stringify({ availability: next })
    });
    showToast(res.message, 'warning');
    await refreshDriverData();
  } catch (err) {
    showToast(err.message, 'danger');
  }
}

function renderAssignedVehicle() {
  const container = document.getElementById('assignedVehicleCard');
  const v = state.driver?.assignedVehicle;
  if (!v) {
    container.innerHTML = '<div style="text-align:center;padding:36px;color:var(--text-muted);">No vehicle currently assigned to your profile.</div>';
    return;
  }

  container.innerHTML = `
    <div style="display:flex;gap:24px;flex-wrap:wrap;align-items:center;">
      <img src="${escapeHtml(v.image || '')}" alt="${escapeHtml(v.name)}" style="width:280px;height:180px;object-fit:cover;border-radius:14px;border:1px solid var(--border-color);" onerror="this.src='https://images.unsplash.com/photo-1549399542-7e3f8b79c341?auto=format&fit=crop&w=800&q=80'">
      <div style="flex:1;min-width:240px;">
        <span class="tag" style="margin-bottom:8px;display:inline-block;">${escapeHtml(v.carCode)} • ${escapeHtml(v.type)}</span>
        <h3 style="font-size:1.5rem;font-weight:800;margin-bottom:6px;">${escapeHtml(v.name)}</h3>
        <p style="color:var(--text-muted);margin-bottom:16px;">${escapeHtml(v.brand)} ${escapeHtml(v.model || '')} • RTO: <strong>${escapeHtml(v.registrationNumber)}</strong></p>
        <div class="car-specs">
          <div class="car-spec-item"><i class="fa-solid fa-user-group"></i> ${v.seats} Seats</div>
          <div class="car-spec-item"><i class="fa-solid fa-gas-pump"></i> ${escapeHtml(v.fuel)}</div>
          <div class="car-spec-item"><i class="fa-solid fa-location-dot"></i> ${escapeHtml(v.city)}</div>
          <div class="car-spec-item"><span class="status-badge ${v.status}">${v.status}</span></div>
        </div>
      </div>
    </div>
  `;
}

function renderEarnings() {
  const es = state.earnings.summary || {};
  const fees = state.earnings.fees || [];

  document.getElementById('earnTotalLifetime').textContent = formatINR(es.lifetimeEarnings || 0);
  document.getElementById('earnTripsRevenue').textContent = formatINR(es.paidEarnings || 0);
  document.getElementById('earnPendingPayout').textContent = formatINR(es.agreedUpcoming || 0);

  const tbody = document.getElementById('earningsLedgerBody');
  tbody.innerHTML = '';
  if (fees.length === 0) {
    tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;color:var(--text-muted);padding:24px;">No driver fee records yet.</td></tr>';
    return;
  }
  fees.forEach((f) => {
    const r = f.reservationId || {};
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td><strong>${escapeHtml(f.feeCode)}</strong></td>
      <td>${escapeHtml(r.bookingId || '—')}</td>
      <td>${escapeHtml(f.feeType)}</td>
      <td style="font-size:0.78rem;color:var(--text-muted);">
        Base: ${formatINR(f.baseFee)} ${f.additionalAllowance ? `+ Allow: ${formatINR(f.additionalAllowance)}` : ''} ${f.overtimeFee ? `+ OT: ${formatINR(f.overtimeFee)}` : ''}
      </td>
      <td><strong style="color:var(--accent-emerald);">${formatINR(f.finalAmount)}</strong></td>
      <td>${renderStatusBadge(f.paymentStatus)}</td>
    `;
    tbody.appendChild(tr);
  });
}

function renderProfile() {
  const d = state.driver;
  if (!d) return;
  document.getElementById('driverProfileCard').innerHTML = `
    <div class="card-header">
      <div class="card-title"><i class="fa-solid fa-id-card"></i> Commercial Driver Profile (${escapeHtml(d.driverCode)})</div>
      <span class="status-badge ${d.availability === 'active' ? 'available' : d.availability === 'on-trip' ? 'rented' : 'maintenance'}">${d.availability}</span>
    </div>
    <div class="form-grid" style="font-size:0.94rem;">
      <div><strong>Full Name:</strong> ${escapeHtml(d.fullName)}</div>
      <div><strong>Email:</strong> ${escapeHtml(d.email)}</div>
      <div><strong>Mobile Number:</strong> ${escapeHtml(d.phone)}</div>
      <div><strong>City:</strong> ${escapeHtml(d.city)}</div>
      <div><strong>Address:</strong> ${escapeHtml(d.address)}</div>
      <div><strong>Driving Licence:</strong> <code>${escapeHtml(d.licenseNumber)}</code></div>
      <div><strong>Licence Expiry:</strong> ${formatDate(d.licenseExpiry)}</div>
      <div><strong>Experience:</strong> ${escapeHtml(d.experience)}</div>
      <div><strong>Expected Daily Rate:</strong> ${formatINR(d.expectedDailyRate || 1200)} / day</div>
      <div><strong>Driver Rating:</strong> ★ ${d.rating} / 5.0 (${d.totalTrips} trips)</div>
    </div>
  `;
}

document.addEventListener('DOMContentLoaded', async () => {
  initNavigation();
  document.getElementById('btnLogout').addEventListener('click', () => CarEaseAPI.logout());

  CarEaseAPI.initNotificationBell({
    onNewNotification: (n) => {
      if (n) showToast(n.title, 'success');
      refreshDriverData().catch(() => {});
    }
  });

  try {
    await refreshDriverData();
    showToast(`Welcome, ${state.driver?.fullName || 'Driver'}!`, 'success');
  } catch (err) {
    showToast(err.message || 'Failed to load driver portal.', 'danger');
  }
});
