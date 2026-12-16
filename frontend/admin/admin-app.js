'use strict';

const state = {
  user: null,
  dashboard: null,
  users: [],
  managers: [],
  drivers: [],
  cars: [],
  reservations: [],
  reports: null
};

const { formatINR, formatDate, isoDate, getInitials, escapeHtml, renderStatusBadge } = window.CarEaseAPI;
let adminReqMgr = null;
let trendChart = null;
let fleetChart = null;
let typeChart = null;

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
    overview: { title: 'Admin Dashboard', sub: 'Full platform governance across all Indian branches, fleets & users' },
    users: { title: 'User Management', sub: 'Activate, deactivate or create ADMIN, MANAGER, CUSTOMER & DRIVER accounts' },
    org: { title: 'Managers & Drivers', sub: 'Branch performance and driver directory across India' },
    fleet: { title: 'Fleet Management', sub: 'Manage all Indian vehicles across all branches' },
    'booking-requests': { title: 'Customer Booking Requests', sub: 'Review requests, check available drivers, set driver fees & confirm bookings' },
    reservations: { title: 'Reservation Monitor', sub: 'Monitor, approve or cancel reservations platform-wide' },
    reports: { title: 'Reports & Analytics', sub: 'Live MongoDB metrics and CSV export' }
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
      if (view === 'overview' || view === 'reports') renderCharts();
    });
  });
}

function switchView(viewName) {
  document.querySelector(`.nav-item[data-view="${viewName}"]`)?.click();
}

function switchOrgTab(tab) {
  document.getElementById('tabOrgManagers').classList.toggle('active', tab === 'managers');
  document.getElementById('tabOrgDrivers').classList.toggle('active', tab === 'drivers');
  document.getElementById('orgManagersSection').style.display = tab === 'managers' ? 'block' : 'none';
  document.getElementById('orgDriversSection').style.display = tab === 'drivers' ? 'block' : 'none';
}

async function refreshAdminData() {
  const [meRes, dashRes, usersRes, mgrsRes, drvRes, carsRes, resRes, repRes] = await Promise.all([
    CarEaseAPI.request('/api/auth/me'),
    CarEaseAPI.request('/api/admin/dashboard'),
    CarEaseAPI.request('/api/admin/users'),
    CarEaseAPI.request('/api/admin/managers'),
    CarEaseAPI.request('/api/admin/drivers'),
    CarEaseAPI.request('/api/cars'),
    CarEaseAPI.request('/api/admin/reservations'),
    CarEaseAPI.request('/api/reports')
  ]);

  state.user = meRes.user;
  state.dashboard = dashRes;
  state.users = usersRes.users || [];
  state.managers = mgrsRes.managers || [];
  state.drivers = drvRes.drivers || [];
  state.cars = carsRes.cars || [];
  state.reservations = resRes.reservations || [];
  state.reports = repRes;

  if (state.user) {
    document.getElementById('adminName').textContent = state.user.name;
    document.getElementById('adminAvatar').textContent = getInitials(state.user.name);
  }

  renderOverview();
  renderUsers();
  renderManagersAndDrivers();
  renderFleet();
  renderReservations();
  renderCharts();
  if (adminReqMgr) await adminReqMgr.loadRequests();
}

function renderOverview() {
  const s = state.dashboard?.stats || {};
  document.getElementById('kpiTotalUsers').textContent = s.totalUsers || 0;
  document.getElementById('kpiRolesSummary').textContent = `${s.totalManagers || 0}M / ${s.totalCustomers || 0}C / ${s.totalDrivers || 0}D`;
  document.getElementById('kpiTotalCars').textContent = s.totalVehicles || 0;
  document.getElementById('kpiAvailCarsNote').textContent = `${s.availableVehicles || 0} Available`;
  document.getElementById('kpiTotalRes').textContent = s.totalReservations || 0;
  document.getElementById('kpiPendingNote').textContent = `${s.pendingReservations || 0} Pending`;
  document.getElementById('kpiRevenue').textContent = formatINR(s.totalRevenue || 0);

  document.getElementById('kpiManagers').textContent = s.totalManagers || 0;
  document.getElementById('kpiCustomers').textContent = s.totalCustomers || 0;
  document.getElementById('kpiDrivers').textContent = s.totalDrivers || 0;
  document.getElementById('kpiActiveTrips').textContent = s.activeTrips || 0;

  document.getElementById('adminUsersBadge').textContent = s.totalUsers || 0;
  document.getElementById('adminCarsBadge').textContent = s.totalVehicles || 0;
  document.getElementById('adminResBadge').textContent = `${s.pendingReservations || 0} Pending`;

  const tbody = document.getElementById('adminRecentResBody');
  tbody.innerHTML = '';
  (state.dashboard?.recentReservations || []).forEach((r) => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td><strong>${escapeHtml(r.bookingId)}</strong></td>
      <td>${escapeHtml(r.customer?.name || '')}</td>
      <td>${escapeHtml(r.car?.name || '')}</td>
      <td>${isoDate(r.pickupDate)} → ${isoDate(r.returnDate)}</td>
      <td><strong style="color:var(--accent-emerald);">${formatINR(r.totalAmount)}</strong></td>
      <td><span class="status-badge ${r.status}">${r.status}</span></td>
    `;
    tbody.appendChild(tr);
  });

  const rs = state.reports?.summary || {};
  document.getElementById('admUtil').textContent = `${rs.utilizationRate || 0}%`;
  document.getElementById('admAdr').textContent = `${formatINR(rs.avgDailyRate || 0)} / day`;
  document.getElementById('admRetention').textContent = `${rs.retentionRate || 0}%`;
  document.getElementById('admRating').textContent = `${rs.avgRating || 0} / 5 (${rs.totalReviews || 0} reviews)`;
  document.getElementById('admMaint').textContent = `${rs.maintenanceCount || 0} Vehicle(s)`;
}

function renderUsers() {
  const q = document.getElementById('userSearch').value.toLowerCase();
  const roleFilter = document.getElementById('userRoleFilter').value;
  const tbody = document.getElementById('adminUsersTableBody');
  tbody.innerHTML = '';

  const filtered = state.users.filter((u) => {
    const matchRole = roleFilter === 'all' || u.role === roleFilter;
    const matchSearch =
      u.name.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      (u.city || '').toLowerCase().includes(q) ||
      (u.userId || '').toLowerCase().includes(q);
    return matchRole && matchSearch;
  });

  filtered.forEach((u) => {
    const tr = document.createElement('tr');
    const isSelf = state.user && u._id === state.user._id;
    tr.innerHTML = `
      <td><strong>${escapeHtml(u.userId)}</strong></td>
      <td>
        <div style="font-weight:700;">${escapeHtml(u.name)}</div>
        <div style="font-size:0.78rem;color:var(--text-muted);">${escapeHtml(u.email)}</div>
      </td>
      <td><span class="tag">${escapeHtml(u.role)}</span></td>
      <td>${escapeHtml(u.phone)}<div style="font-size:0.75rem;color:var(--text-muted);">${escapeHtml(u.city || '')}</div></td>
      <td><span class="status-badge ${u.isActive ? 'active' : 'disabled'}">${u.isActive ? 'Active' : 'Deactivated'}</span></td>
      <td>
        ${isSelf
          ? '<span style="font-size:0.78rem;color:var(--text-muted);">Current Session</span>'
          : `<button class="btn ${u.isActive ? 'btn-danger' : 'btn-success'} btn-sm" onclick="toggleUserActive('${u._id}', ${!u.isActive})">
              <i class="fa-solid ${u.isActive ? 'fa-user-slash' : 'fa-user-check'}"></i> ${u.isActive ? 'Deactivate' : 'Activate'}
            </button>`
        }
      </td>
    `;
    tbody.appendChild(tr);
  });
}

async function toggleUserActive(userId, nextActive) {
  try {
    const res = await CarEaseAPI.request(`/api/admin/users/${userId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive: nextActive })
    });
    showToast(res.message, nextActive ? 'success' : 'warning');
    await refreshAdminData();
  } catch (err) {
    showToast(err.message, 'danger');
  }
}

function renderManagersAndDrivers() {
  const mBody = document.getElementById('adminManagersBody');
  mBody.innerHTML = '';
  state.managers.forEach((m) => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td><strong>${escapeHtml(m.userId)}</strong></td>
      <td><div style="font-weight:700;">${escapeHtml(m.name)}</div><div style="font-size:0.78rem;color:var(--text-muted);">${escapeHtml(m.email)}</div></td>
      <td>${escapeHtml(m.assignedCity || m.city)}</td>
      <td>${escapeHtml(m.phone)}</td>
      <td><strong>${m.vehicleCount} Cars</strong></td>
      <td>${m.reservationCount}</td>
      <td><strong style="color:var(--accent-emerald);">${formatINR(m.revenue)}</strong></td>
      <td><span class="status-badge ${m.isActive ? 'active' : 'disabled'}">${m.isActive ? 'Active' : 'Inactive'}</span></td>
    `;
    mBody.appendChild(tr);
  });

  const dBody = document.getElementById('adminDriversBody');
  dBody.innerHTML = '';
  state.drivers.forEach((d) => {
    const tr = document.createElement('tr');
    const badgeClass = d.availability === 'on-trip' ? 'rented' : d.availability === 'active' ? 'available' : 'maintenance';
    tr.innerHTML = `
      <td><strong>${escapeHtml(d.driverCode)}</strong></td>
      <td><div style="font-weight:700;">${escapeHtml(d.fullName)}</div><div style="font-size:0.78rem;color:var(--text-muted);">${escapeHtml(d.email)}</div></td>
      <td>${escapeHtml(d.city)}<div style="font-size:0.75rem;color:var(--text-muted);">${escapeHtml(d.phone)}</div></td>
      <td><code>${escapeHtml(d.licenseNumber)}</code><div style="font-size:0.72rem;color:var(--text-muted);">Exp: ${formatDate(d.licenseExpiry)}</div></td>
      <td>${escapeHtml(d.assignedVehicle?.name || 'Unassigned')}</td>
      <td>${escapeHtml(d.assignedManager?.name || '—')}</td>
      <td>${d.totalTrips} trips • <strong style="color:var(--accent-amber);">★ ${d.rating}</strong></td>
      <td><span class="status-badge ${badgeClass}">${d.availability}</span></td>
    `;
    dBody.appendChild(tr);
  });
}

function renderFleet() {
  const q = document.getElementById('fleetSearch').value.toLowerCase();
  const statusFilter = document.getElementById('fleetStatusFilter').value;
  const grid = document.getElementById('adminCarsGrid');
  grid.innerHTML = '';

  const filtered = state.cars.filter((c) => {
    const matchStatus = statusFilter === 'all' || c.status === statusFilter;
    const plate = (c.registrationNumber || '').toLowerCase();
    const matchQ = c.name.toLowerCase().includes(q) || c.brand.toLowerCase().includes(q) || plate.includes(q) || (c.city || '').toLowerCase().includes(q);
    return matchStatus && matchQ;
  });

  filtered.forEach((c) => {
    const card = document.createElement('div');
    card.className = 'car-card';
    card.innerHTML = `
      <div class="car-image-container">
        <img src="${escapeHtml(c.image)}" alt="${escapeHtml(c.name)}" class="car-image" onerror="this.src='https://images.unsplash.com/photo-1549399542-7e3f8b79c341?auto=format&fit=crop&w=800&q=80'">
        <span class="car-type-badge">${escapeHtml(c.type)}</span>
        <span class="car-status-badge status-badge ${c.status}">${c.status}</span>
      </div>
      <div class="car-card-body">
        <div class="car-title">${escapeHtml(c.name)}</div>
        <div class="car-subtitle">${escapeHtml(c.registrationNumber)} • ${escapeHtml(c.city)} • Mgr: ${escapeHtml(c.assignedManager?.name || '—')}</div>
        <div class="car-specs">
          <div class="car-spec-item"><i class="fa-solid fa-user-group"></i> ${c.seats} Seats</div>
          <div class="car-spec-item"><i class="fa-solid fa-gas-pump"></i> ${escapeHtml(c.fuel)}</div>
          <div class="car-spec-item"><i class="fa-solid fa-gears"></i> ${escapeHtml(c.transmission || 'Auto')}</div>
        </div>
        <div class="car-card-footer">
          <div class="car-price">${formatINR(c.dailyRate)} <span>/ day</span></div>
          <div class="action-buttons">
            <button class="btn btn-secondary btn-sm" onclick="openEditCarModal('${c._id}')"><i class="fa-solid fa-pen"></i></button>
            <button class="btn btn-danger btn-sm" onclick="deleteCar('${c._id}')"><i class="fa-solid fa-trash"></i></button>
          </div>
        </div>
      </div>
    `;
    grid.appendChild(card);
  });
}

function renderReservations() {
  const q = document.getElementById('resSearch').value.toLowerCase();
  const statusFilter = document.getElementById('resStatusFilter').value;
  const tbody = document.getElementById('adminResTableBody');
  tbody.innerHTML = '';

  const filtered = state.reservations.filter((r) => {
    const matchStatus = statusFilter === 'all' || r.status === statusFilter;
    const matchQ =
      r.bookingId.toLowerCase().includes(q) ||
      (r.customer?.name || '').toLowerCase().includes(q) ||
      (r.car?.name || '').toLowerCase().includes(q);
    return matchStatus && matchQ;
  });

  filtered.forEach((r) => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td><strong>${escapeHtml(r.bookingId)}</strong></td>
      <td><div>${escapeHtml(r.customer?.name || '')}</div><div style="font-size:0.75rem;color:var(--text-muted);">${escapeHtml(r.customer?.email || '')}</div></td>
      <td>${escapeHtml(r.car?.name || '')}<div style="font-size:0.75rem;color:var(--text-muted);">${escapeHtml(r.car?.registrationNumber || '')}</div></td>
      <td>${isoDate(r.pickupDate)} → ${isoDate(r.returnDate)}<div style="font-size:0.75rem;color:var(--text-muted);">${escapeHtml(r.pickupLocation)}</div></td>
      <td><strong style="color:var(--accent-emerald);">${formatINR(r.totalAmount)}</strong></td>
      <td>${escapeHtml(r.assignedDriver?.fullName || r.driverOption)}<div style="font-size:0.72rem;color:var(--accent-cyan);">${escapeHtml(r.tripStatus || 'NONE')}</div></td>
      <td><span class="status-badge ${r.status}">${r.status}</span></td>
      <td>
        <div class="action-buttons">
          ${r.status === 'pending' ? `<button class="btn btn-success btn-sm" onclick="updateReservationStatus('${r._id}', 'approved')">Approve</button>` : ''}
          ${r.status !== 'cancelled' && r.status !== 'completed' ? `<button class="btn btn-danger btn-sm" onclick="updateReservationStatus('${r._id}', 'cancelled')">Cancel</button>` : ''}
        </div>
      </td>
    `;
    tbody.appendChild(tr);
  });
}

async function updateReservationStatus(resId, status) {
  try {
    await CarEaseAPI.request(`/api/reservations/${resId}`, {
      method: 'PUT',
      body: JSON.stringify({ status })
    });
    showToast(`Reservation updated to ${status.toUpperCase()}`, 'success');
    await refreshAdminData();
  } catch (err) {
    showToast(err.message, 'danger');
  }
}

function renderCharts() {
  if (!state.reports) return;
  const trend = state.reports.monthlyTrend || [];
  const fb = state.reports.fleetBreakdown || {};
  const byType = state.reports.bookingsByType || [];

  const c1 = document.getElementById('adminTrendChart');
  if (c1) {
    if (trendChart) trendChart.destroy();
    trendChart = new Chart(c1, {
      type: 'line',
      data: {
        labels: trend.map((m) => m.label),
        datasets: [
          { label: 'Bookings', data: trend.map((m) => m.bookings), borderColor: '#6366f1', backgroundColor: 'rgba(99,102,241,0.15)', fill: true, tension: 0.4 },
          { label: 'Revenue (₹K)', data: trend.map((m) => Math.round((m.revenue || 0) / 1000)), borderColor: '#06b6d4', tension: 0.4, borderDash: [5, 5] }
        ]
      },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { labels: { color: '#94a3b8' } } }, scales: { x: { ticks: { color: '#94a3b8' } }, y: { ticks: { color: '#94a3b8' } } } }
    });
  }

  const c2 = document.getElementById('adminFleetChart');
  if (c2) {
    if (fleetChart) fleetChart.destroy();
    fleetChart = new Chart(c2, {
      type: 'doughnut',
      data: {
        labels: ['Available', 'Rented', 'Maintenance', 'Disabled'],
        datasets: [{ data: [fb.available || 0, fb.rented || 0, fb.maintenance || 0, fb.disabled || 0], backgroundColor: ['#10b981', '#f59e0b', '#ef4444', '#64748b'] }]
      },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom', labels: { color: '#94a3b8' } } } }
    });
  }

  const c3 = document.getElementById('adminTypeChart');
  if (c3) {
    if (typeChart) typeChart.destroy();
    typeChart = new Chart(c3, {
      type: 'bar',
      data: {
        labels: byType.map((b) => b.type),
        datasets: [{ label: 'Bookings', data: byType.map((b) => b.count), backgroundColor: ['#6366f1', '#06b6d4', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899', '#14b8a6'], borderRadius: 8 }]
      },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { x: { ticks: { color: '#94a3b8' } }, y: { ticks: { color: '#94a3b8' } } } }
    });
  }
}

function openAddUserModal() {
  document.getElementById('userForm').reset();
  document.getElementById('uFormPassword').value = 'Carease@123';
  document.getElementById('userModal').classList.add('active');
}
function closeUserModal() {
  document.getElementById('userModal').classList.remove('active');
}

function populateManagerSelect(selectedId = '') {
  const sel = document.getElementById('carFormManager');
  sel.innerHTML = state.managers
    .map((m) => `<option value="${m._id}" ${m._id === selectedId ? 'selected' : ''}>${escapeHtml(m.name)} (${escapeHtml(m.city)})</option>`)
    .join('');
}

function openAddCarModal() {
  document.getElementById('carModalTitle').textContent = 'Add Vehicle';
  document.getElementById('carFormId').value = '';
  document.getElementById('carForm').reset();
  document.getElementById('carFormYear').value = '2024';
  document.getElementById('carFormRate').value = '3500';
  document.getElementById('carFormMileage').value = '15';
  document.getElementById('carFormSeats').value = '5';
  document.getElementById('carFormCity').value = 'Kolkata';
  document.getElementById('carFormImage').value = 'https://images.unsplash.com/photo-1549399542-7e3f8b79c341?auto=format&fit=crop&w=800&q=80';
  populateManagerSelect();
  document.getElementById('carModal').classList.add('active');
}

function openEditCarModal(carId) {
  const c = state.cars.find((x) => x._id === carId);
  if (!c) return;
  document.getElementById('carModalTitle').textContent = `Edit ${c.name}`;
  document.getElementById('carFormId').value = c._id;
  document.getElementById('carFormName').value = c.name;
  document.getElementById('carFormBrand').value = c.brand;
  document.getElementById('carFormType').value = c.type;
  document.getElementById('carFormYear').value = c.year;
  document.getElementById('carFormPlate').value = c.registrationNumber;
  document.getElementById('carFormRate').value = c.dailyRate;
  document.getElementById('carFormFuel').value = c.fuel;
  document.getElementById('carFormMileage').value = c.mileage;
  document.getElementById('carFormSeats').value = c.seats;
  document.getElementById('carFormStatus').value = c.status;
  document.getElementById('carFormCity').value = c.city || 'Kolkata';
  document.getElementById('carFormImage').value = c.image;
  populateManagerSelect(c.assignedManager?._id || '');
  document.getElementById('carModal').classList.add('active');
}

function closeCarModal() {
  document.getElementById('carModal').classList.remove('active');
}

async function deleteCar(carId) {
  if (!confirm('Delete this vehicle from the platform?')) return;
  try {
    await CarEaseAPI.request(`/api/cars/${carId}`, { method: 'DELETE' });
    showToast('Vehicle deleted.', 'warning');
    await refreshAdminData();
  } catch (err) {
    showToast(err.message, 'danger');
  }
}

function exportAdminCSV() {
  let csv = 'data:text/csv;charset=utf-8,Booking ID,Customer,Vehicle,Pickup,Return,Total (INR),Status\n';
  state.reservations.forEach((r) => {
    csv += `${r.bookingId},"${r.customer?.name || ''}","${r.car?.name || ''}",${isoDate(r.pickupDate)},${isoDate(r.returnDate)},${r.totalAmount},${r.status}\n`;
  });
  const a = document.createElement('a');
  a.href = encodeURI(csv);
  a.download = `CarEase_Admin_Report_${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  showToast('CSV report exported!', 'success');
}

document.addEventListener('DOMContentLoaded', async () => {
  initNavigation();
  document.getElementById('btnLogout').addEventListener('click', () => CarEaseAPI.logout());

  adminReqMgr = CarEaseRequestManager.create({
    endpointUrl: '/api/admin/reservation-requests',
    tbodySelector: '#adminBookingRequestsBody',
    searchSelector: '#reqSearch',
    filterSelector: '#reqStatusFilter',
    badgeSelector: '#adminReqBadge',
    toastFn: showToast,
    onMutated: () => refreshAdminData()
  });

  CarEaseAPI.initNotificationBell({
    onNewNotification: (n) => {
      if (n) showToast(n.title, 'success');
      refreshAdminData().catch(() => {});
    }
  });
  document.getElementById('userSearch').addEventListener('input', renderUsers);
  document.getElementById('userRoleFilter').addEventListener('change', renderUsers);
  document.getElementById('fleetSearch').addEventListener('input', renderFleet);
  document.getElementById('fleetStatusFilter').addEventListener('change', renderFleet);
  document.getElementById('resSearch').addEventListener('input', renderReservations);
  document.getElementById('resStatusFilter').addEventListener('change', renderReservations);

  document.getElementById('userForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await CarEaseAPI.request('/api/admin/users', {
        method: 'POST',
        body: JSON.stringify({
          name: document.getElementById('uFormName').value.trim(),
          email: document.getElementById('uFormEmail').value.trim(),
          role: document.getElementById('uFormRole').value,
          password: document.getElementById('uFormPassword').value,
          phone: document.getElementById('uFormPhone').value.trim(),
          city: document.getElementById('uFormCity').value.trim(),
          licenseNo: document.getElementById('uFormLicense').value.trim()
        })
      });
      closeUserModal();
      showToast('User created in MongoDB!', 'success');
      await refreshAdminData();
    } catch (err) {
      showToast(err.message, 'danger');
    }
  });

  document.getElementById('carForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('carFormId').value;
    const payload = {
      name: document.getElementById('carFormName').value.trim(),
      brand: document.getElementById('carFormBrand').value.trim(),
      model: document.getElementById('carFormName').value.trim(),
      type: document.getElementById('carFormType').value,
      year: parseInt(document.getElementById('carFormYear').value, 10),
      registrationNumber: document.getElementById('carFormPlate').value.trim().toUpperCase(),
      dailyRate: parseFloat(document.getElementById('carFormRate').value),
      fuel: document.getElementById('carFormFuel').value,
      mileage: parseFloat(document.getElementById('carFormMileage').value),
      seats: parseInt(document.getElementById('carFormSeats').value, 10),
      status: document.getElementById('carFormStatus').value,
      city: document.getElementById('carFormCity').value.trim(),
      state: 'India',
      assignedManager: document.getElementById('carFormManager').value,
      image: document.getElementById('carFormImage').value.trim()
    };
    try {
      if (id) {
        await CarEaseAPI.request(`/api/cars/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
        showToast('Vehicle updated!', 'success');
      } else {
        await CarEaseAPI.request('/api/cars', { method: 'POST', body: JSON.stringify(payload) });
        showToast('Vehicle added!', 'success');
      }
      closeCarModal();
      await refreshAdminData();
    } catch (err) {
      showToast(err.message, 'danger');
    }
  });

  try {
    await refreshAdminData();
    showToast(`Welcome, ${state.user?.name || 'Admin'}!`, 'success');
  } catch (err) {
    showToast(err.message || 'Failed to load Admin Console', 'danger');
  }
});
