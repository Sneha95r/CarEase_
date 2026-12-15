/* ==========================================
   CAREASE MANAGER PORTAL - DATABASE-DRIVEN ENGINE
   Connected to MongoDB via Express REST APIs
   ========================================== */

'use strict';

const state = {
  user: null,
  cars: [],
  reservations: [],
  customers: [],
  drivers: [],
  feedback: [],
  reports: null
};

const { formatINR, formatDate, isoDate, getInitials, escapeHtml, renderStatusBadge } = window.CarEaseAPI;
let mgrReqMgr = null;

// Navigation Controller
function initNavigation() {
  const navItems = document.querySelectorAll('.nav-item');
  const viewSections = document.querySelectorAll('.view-section');
  const pageTitle = document.getElementById('pageTitle');
  const pageSubtitle = document.getElementById('pageSubtitle');

  const titles = {
    dashboard: { title: 'Manager Dashboard', sub: 'Overview of system performance, key metrics & fleet activity (CarEase India)' },
    cars: { title: 'Manage Cars & Fleet', sub: 'Control vehicle availability, rates, fuel mileage (km/L) and inventory' },
    'booking-requests': { title: 'Booking Requests', sub: 'Approve/reject customer requests, pick available drivers & manage driver fees' },
    reservations: { title: 'Manage Reservations', sub: 'Review, approve, assign drivers or cancel customer bookings with itemized pricing' },
    'customers-drivers': { title: 'Customers & Drivers', sub: 'Manage customer accounts, membership tiers and assigned drivers' },
    feedback: { title: 'Feedback & Ratings', sub: 'Customer reviews, ratings breakdown, and response actions' },
    reports: { title: 'Reports & Analytics', sub: 'Detailed live statistics, booking trends, and CSV export' }
  };

  navItems.forEach((item) => {
    item.addEventListener('click', () => {
      const targetView = item.getAttribute('data-view');
      if (!targetView) return;

      navItems.forEach((i) => i.classList.remove('active'));
      item.classList.add('active');

      viewSections.forEach((sec) => {
        sec.classList.toggle('active', sec.id === targetView + 'View');
      });

      if (titles[targetView]) {
        pageTitle.textContent = titles[targetView].title;
        pageSubtitle.textContent = titles[targetView].sub;
      }

      if (targetView === 'reports') {
        renderReportsCharts();
      } else if (targetView === 'dashboard') {
        renderDashboardCharts();
      }
    });
  });
}

// Toast Notifications
function showToast(message, type = 'success') {
  const container = document.getElementById('toastContainer');
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;

  let icon = 'fa-circle-check';
  if (type === 'danger') icon = 'fa-circle-exclamation';
  if (type === 'warning') icon = 'fa-triangle-exclamation';

  toast.innerHTML = `
    <i class="fa-solid ${icon}" style="font-size: 1.2rem;"></i>
    <div>
      <div style="font-weight: 700; font-size: 0.9rem;">${escapeHtml(message)}</div>
    </div>
  `;

  container.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateX(40px)';
    setTimeout(() => toast.remove(), 300);
  }, 3500);
}

// Load all manager-scoped data from MongoDB APIs
async function refreshAllData() {
  const [meRes, carsRes, resRes, custRes, drvRes, fbRes, repRes] = await Promise.all([
    CarEaseAPI.request('/api/auth/me'),
    CarEaseAPI.request('/api/cars'),
    CarEaseAPI.request('/api/reservations'),
    CarEaseAPI.request('/api/customers'),
    CarEaseAPI.request('/api/drivers'),
    CarEaseAPI.request('/api/feedback'),
    CarEaseAPI.request('/api/reports')
  ]);

  state.user = meRes.user;
  state.cars = carsRes.cars || [];
  state.reservations = resRes.reservations || [];
  state.customers = custRes.customers || [];
  state.drivers = drvRes.drivers || [];
  state.feedback = fbRes.feedback || [];
  state.reports = repRes || null;

  if (state.user) {
    document.getElementById('managerName').textContent = state.user.name;
    document.getElementById('managerAvatar').textContent = getInitials(state.user.name);
    document.getElementById('managerRole').textContent = `${state.user.assignedCity || state.user.city || 'Branch'} Manager`;
  }

  renderAllViews();
  if (mgrReqMgr) await mgrReqMgr.loadRequests();
}

function updateSidebarBadges() {
  const pendingCount = state.reservations.filter((r) => r.status === 'pending').length;
  const carBadge = document.getElementById('sidebarCarBadge');
  const resBadge = document.getElementById('sidebarResBadge');
  if (carBadge) carBadge.textContent = String(state.cars.length);
  if (resBadge) resBadge.textContent = `${pendingCount} Pending`;
}

// Dashboard Overview Renderer
function renderDashboard() {
  const cars = state.cars;
  const reservations = state.reservations;

  const totalCars = cars.length;
  const availableCars = cars.filter((c) => c.status === 'available').length;
  const pendingRes = reservations.filter((r) => r.status === 'pending').length;
  const totalRevenue = reservations.reduce(
    (acc, r) => acc + (r.status !== 'cancelled' ? r.totalAmount || 0 : 0),
    0
  );

  document.getElementById('kpiTotalCars').textContent = totalCars;
  document.getElementById('kpiAvailableCars').textContent = availableCars;
  document.getElementById('kpiPendingRes').textContent = pendingRes;
  document.getElementById('kpiRevenue').textContent = formatINR(totalRevenue);

  const tableBody = document.getElementById('recentBookingsTable');
  tableBody.innerHTML = '';

  const recent = reservations.slice(0, 6);
  if (recent.length === 0) {
    tableBody.innerHTML = '<tr><td colspan="7" style="text-align:center;color:var(--text-muted);padding:24px;">No reservations yet.</td></tr>';
  } else {
    recent.forEach((r) => {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td><strong>${escapeHtml(r.bookingId)}</strong></td>
        <td>${escapeHtml(r.customer?.name || 'Customer')}</td>
        <td>${escapeHtml(r.car?.name || 'Vehicle')}</td>
        <td>${isoDate(r.pickupDate)} to ${isoDate(r.returnDate)}</td>
        <td>
          <strong style="color: var(--accent-emerald);">${formatINR(r.totalAmount)}</strong>
          <div style="font-size: 0.72rem; color: var(--text-muted);">
            Car: ${formatINR(r.baseCarFee)} | Fuel: ${formatINR(r.fuelCost)} | Driver: ${formatINR(r.driverCost)}
          </div>
        </td>
        <td>
          <span class="status-badge ${r.status}">${r.status}</span>
          ${r.tripStatus && r.tripStatus !== 'NONE' ? `<div style="font-size:0.7rem;color:var(--accent-cyan);margin-top:4px;">Trip: ${r.tripStatus}</div>` : ''}
        </td>
        <td>
          <button class="btn btn-secondary btn-sm" onclick="switchView('reservations')">
            Manage <i class="fa-solid fa-arrow-right" style="margin-left: 4px;"></i>
          </button>
        </td>
      `;
      tableBody.appendChild(tr);
    });
  }

  renderDashboardCharts();
}

// Manage Cars Renderer
function renderCars() {
  const grid = document.getElementById('carsGrid');
  const typeFilter = document.getElementById('carTypeFilter').value;
  const statusFilter = document.getElementById('carStatusFilter').value;
  const searchQuery = document.getElementById('carSearch').value.toLowerCase();

  grid.innerHTML = '';

  const filtered = state.cars.filter((c) => {
    const matchesType = typeFilter === 'all' || c.type === typeFilter;
    const matchesStatus = statusFilter === 'all' || c.status === statusFilter;
    const plate = (c.registrationNumber || c.licensePlate || '').toLowerCase();
    const matchesSearch =
      c.name.toLowerCase().includes(searchQuery) ||
      c.brand.toLowerCase().includes(searchQuery) ||
      plate.includes(searchQuery) ||
      (c.city || '').toLowerCase().includes(searchQuery);
    return matchesType && matchesStatus && matchesSearch;
  });

  if (filtered.length === 0) {
    grid.innerHTML = `<div style="grid-column: 1/-1; text-align: center; padding: 40px; color: var(--text-muted);">
      <i class="fa-solid fa-car-side" style="font-size: 3rem; margin-bottom: 12px; opacity: 0.5;"></i>
      <p>No vehicles found matching criteria.</p>
    </div>`;
    return;
  }

  filtered.forEach((c) => {
    const card = document.createElement('div');
    card.className = 'car-card';
    const mileageUnit = c.fuel === 'Electric' ? 'km/kWh' : 'km/L';
    const plate = c.registrationNumber || c.licensePlate;
    card.innerHTML = `
      <div class="car-image-container">
        <img src="${escapeHtml(c.image)}" alt="${escapeHtml(c.name)}" class="car-image" onerror="this.src='https://images.unsplash.com/photo-1549399542-7e3f8b79c341?auto=format&fit=crop&w=800&q=80'">
        <span class="car-type-badge">${escapeHtml(c.type)}</span>
        <span class="car-status-badge status-badge ${c.status}">${c.status}</span>
      </div>
      <div class="car-card-body">
        <div class="car-title">${escapeHtml(c.name)}</div>
        <div class="car-subtitle">${escapeHtml(c.brand)} • ${c.year} • RTO: <strong>${escapeHtml(plate)}</strong> • ${escapeHtml(c.city || '')}</div>
        
        <div class="car-specs">
          <div class="car-spec-item"><i class="fa-solid fa-user-group"></i> ${c.seats} Seats</div>
          <div class="car-spec-item"><i class="fa-solid fa-gas-pump"></i> ${escapeHtml(c.fuel)}</div>
          <div class="car-spec-item" style="color: var(--accent-amber);"><i class="fa-solid fa-gauge-high"></i> ${c.mileage} ${mileageUnit}</div>
        </div>

        <div class="car-card-footer">
          <div class="car-price">${formatINR(c.dailyRate)} <span>/ day</span></div>
          <div class="action-buttons">
            <button class="btn btn-secondary btn-sm" onclick="openEditCarModal('${c._id}')" title="Edit Vehicle">
              <i class="fa-solid fa-pen"></i>
            </button>
            <button class="btn ${c.status === 'disabled' ? 'btn-success' : 'btn-danger'} btn-sm" onclick="toggleCarStatus('${c._id}')" title="${c.status === 'disabled' ? 'Enable Car' : 'Disable Car'}">
              <i class="fa-solid ${c.status === 'disabled' ? 'fa-check' : 'fa-ban'}"></i>
            </button>
            <button class="btn btn-danger btn-sm" onclick="deleteCar('${c._id}')" title="Delete Car">
              <i class="fa-solid fa-trash"></i>
            </button>
          </div>
        </div>
      </div>
    `;
    grid.appendChild(card);
  });
}

// Car Actions
function openAddCarModal() {
  document.getElementById('carModalTitle').textContent = 'Add New Vehicle';
  document.getElementById('carFormId').value = '';
  document.getElementById('carFormName').value = '';
  document.getElementById('carFormBrand').value = '';
  document.getElementById('carFormType').value = 'SUV';
  document.getElementById('carFormYear').value = new Date().getFullYear();
  document.getElementById('carFormPlate').value = '';
  document.getElementById('carFormRate').value = '3500';
  document.getElementById('carFormFuel').value = 'Petrol';
  document.getElementById('carFormTransmission').value = 'Automatic';
  document.getElementById('carFormCity').value = state.user?.city || 'Kolkata';
  document.getElementById('carFormState').value = state.user?.state || 'West Bengal';
  document.getElementById('carFormMileage').value = '14';
  document.getElementById('carFormSeats').value = '5';
  document.getElementById('carFormStatus').value = 'available';
  document.getElementById('carFormImage').value = 'https://images.unsplash.com/photo-1549399542-7e3f8b79c341?auto=format&fit=crop&w=800&q=80';

  document.getElementById('carModal').classList.add('active');
}

function openEditCarModal(carId) {
  const car = state.cars.find((c) => c._id === carId || c.carCode === carId);
  if (!car) return;

  document.getElementById('carModalTitle').textContent = `Edit Vehicle: ${car.name}`;
  document.getElementById('carFormId').value = car._id;
  document.getElementById('carFormName').value = car.name;
  document.getElementById('carFormBrand').value = car.brand;
  document.getElementById('carFormType').value = car.type;
  document.getElementById('carFormYear').value = car.year;
  document.getElementById('carFormPlate').value = car.registrationNumber || car.licensePlate;
  document.getElementById('carFormRate').value = car.dailyRate;
  document.getElementById('carFormFuel').value = car.fuel;
  document.getElementById('carFormTransmission').value = car.transmission || 'Automatic';
  document.getElementById('carFormCity').value = car.city || 'Kolkata';
  document.getElementById('carFormState').value = car.state || 'West Bengal';
  document.getElementById('carFormMileage').value = car.mileage || 12;
  document.getElementById('carFormSeats').value = car.seats;
  document.getElementById('carFormStatus').value = car.status;
  document.getElementById('carFormImage').value = car.image;

  document.getElementById('carModal').classList.add('active');
}

function closeCarModal() {
  document.getElementById('carModal').classList.remove('active');
}

async function handleSaveCar(e) {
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
    transmission: document.getElementById('carFormTransmission').value,
    city: document.getElementById('carFormCity').value.trim(),
    state: document.getElementById('carFormState').value.trim(),
    mileage: parseFloat(document.getElementById('carFormMileage').value),
    seats: parseInt(document.getElementById('carFormSeats').value, 10),
    status: document.getElementById('carFormStatus').value,
    image: document.getElementById('carFormImage').value.trim()
  };

  try {
    if (id) {
      await CarEaseAPI.request(`/api/cars/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
      showToast(`Vehicle ${payload.name} updated in MongoDB!`, 'success');
    } else {
      await CarEaseAPI.request('/api/cars', { method: 'POST', body: JSON.stringify(payload) });
      showToast(`New vehicle ${payload.name} added to inventory!`, 'success');
    }
    closeCarModal();
    await refreshAllData();
  } catch (err) {
    showToast(err.message, 'danger');
  }
}

async function toggleCarStatus(carId) {
  const car = state.cars.find((c) => c._id === carId);
  if (!car) return;
  const newStatus = car.status === 'disabled' ? 'available' : 'disabled';
  try {
    await CarEaseAPI.request(`/api/cars/${carId}`, {
      method: 'PUT',
      body: JSON.stringify({ status: newStatus })
    });
    showToast(`Vehicle ${car.name} is now ${newStatus.toUpperCase()}`, 'warning');
    await refreshAllData();
  } catch (err) {
    showToast(err.message, 'danger');
  }
}

async function deleteCar(carId) {
  if (!confirm('Are you sure you want to remove this vehicle from the fleet?')) return;
  try {
    await CarEaseAPI.request(`/api/cars/${carId}`, { method: 'DELETE' });
    showToast('Vehicle removed from database', 'danger');
    await refreshAllData();
  } catch (err) {
    showToast(err.message, 'danger');
  }
}

// Manage Reservations Renderer
function renderReservations() {
  const tableBody = document.getElementById('reservationsTableBody');
  const statusFilter = document.getElementById('resStatusFilter').value;
  const searchQuery = document.getElementById('resSearch').value.toLowerCase();

  tableBody.innerHTML = '';

  const filtered = state.reservations.filter((r) => {
    const matchesStatus = statusFilter === 'all' || r.status === statusFilter;
    const matchesSearch =
      r.bookingId.toLowerCase().includes(searchQuery) ||
      (r.customer?.name || '').toLowerCase().includes(searchQuery) ||
      (r.car?.name || '').toLowerCase().includes(searchQuery);
    return matchesStatus && matchesSearch;
  });

  if (filtered.length === 0) {
    tableBody.innerHTML = `<tr><td colspan="8" style="text-align: center; color: var(--text-muted); padding: 30px;">No reservations found matching criteria.</td></tr>`;
    return;
  }

  filtered.forEach((r) => {
    const driverLabel = r.assignedDriver
      ? `${r.assignedDriver.fullName} (${r.assignedDriver.driverCode})`
      : r.driverOption || 'Self-Drive';

    const driverSelectOptions = [
      `<option value="">-- Self-Drive / Unassigned --</option>`,
      ...state.drivers.map(
        (d) =>
          `<option value="${d._id}" ${r.assignedDriver?._id === d._id ? 'selected' : ''}>${escapeHtml(d.fullName)} (${d.driverCode})</option>`
      )
    ].join('');

    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td><strong>${escapeHtml(r.bookingId)}</strong></td>
      <td>
        <div style="font-weight: 700;">${escapeHtml(r.customer?.name || 'Customer')}</div>
        <div style="font-size: 0.78rem; color: var(--text-muted);">${escapeHtml(r.customer?.email || '')}</div>
      </td>
      <td>${escapeHtml(r.car?.name || 'Vehicle')}</td>
      <td>${isoDate(r.pickupDate)} to ${isoDate(r.returnDate)} (${r.days}d)</td>
      <td>
        <strong style="color: var(--accent-emerald); font-size: 0.95rem;">${formatINR(r.totalAmount)}</strong>
        <div style="font-size: 0.72rem; color: var(--text-muted); margin-top: 2px;">
          <span>Car: ${formatINR(r.baseCarFee)}</span> • 
          <span style="color: var(--accent-amber);">Fuel: ${formatINR(r.fuelCost)}</span> • 
          <span style="color: var(--accent-cyan);">Driver: ${formatINR(r.driverCost)}</span>
        </div>
      </td>
      <td>
        <span class="tag">${escapeHtml(driverLabel)}</span>
        ${r.tripStatus && r.tripStatus !== 'NONE' ? `<div style="font-size:0.72rem;color:var(--accent-cyan);margin-top:4px;">Trip: ${r.tripStatus}</div>` : ''}
        ${!['completed', 'cancelled'].includes(r.status) ? `
          <select class="form-control" style="margin-top:6px;padding:4px 8px;font-size:0.75rem;min-width:155px;" onchange="assignDriverToReservation('${r._id}', this.value)">
            ${driverSelectOptions}
          </select>
        ` : ''}
      </td>
      <td><span class="status-badge ${r.status}">${r.status}</span></td>
      <td>
        <div class="action-buttons">
          ${r.status === 'pending' ? `
            <button class="btn btn-success btn-sm" onclick="updateReservationStatus('${r._id}', 'approved')" title="Approve Booking">
              <i class="fa-solid fa-check"></i> Approve
            </button>
          ` : ''}
          ${r.status === 'approved' ? `
            <button class="btn btn-primary btn-sm" onclick="updateReservationStatus('${r._id}', 'in-progress')" title="Start Rental">
              <i class="fa-solid fa-play"></i> Start
            </button>
          ` : ''}
          ${r.status === 'in-progress' ? `
            <button class="btn btn-success btn-sm" onclick="updateReservationStatus('${r._id}', 'completed')" title="Complete Rental">
              <i class="fa-solid fa-flag-checkered"></i> Complete
            </button>
          ` : ''}
          ${r.status !== 'cancelled' && r.status !== 'completed' ? `
            <button class="btn btn-danger btn-sm" onclick="updateReservationStatus('${r._id}', 'cancelled')" title="Reject / Cancel Reservation">
              <i class="fa-solid fa-xmark"></i> Cancel
            </button>
          ` : ''}
          <button class="btn btn-secondary btn-sm" onclick="viewReservationDetails('${r._id}')" title="View Itemized Breakdown">
            <i class="fa-solid fa-receipt"></i> Details
          </button>
        </div>
      </td>
    `;
    tableBody.appendChild(tr);
  });
}

async function assignDriverToReservation(resId, driverId) {
  try {
    await CarEaseAPI.request(`/api/reservations/${resId}`, {
      method: 'PUT',
      body: JSON.stringify({ assignedDriverId: driverId || null })
    });
    showToast(driverId ? 'Driver assigned & trip dispatched!' : 'Driver unassigned', 'success');
    await refreshAllData();
  } catch (err) {
    showToast(err.message, 'danger');
  }
}

async function updateReservationStatus(resId, newStatus) {
  try {
    await CarEaseAPI.request(`/api/reservations/${resId}`, {
      method: 'PUT',
      body: JSON.stringify({ status: newStatus })
    });
    showToast(`Reservation updated to ${newStatus.toUpperCase()}`, newStatus === 'cancelled' ? 'danger' : 'success');
    await refreshAllData();
  } catch (err) {
    showToast(err.message, 'danger');
  }
}

function viewReservationDetails(resId) {
  const r = state.reservations.find((item) => item._id === resId || item.bookingId === resId);
  if (!r) return;

  const fuelUnit = r.fuelType === 'Electric' ? 'kWh' : 'Liters';
  const fuelRateLabel = r.fuelType === 'Electric' ? '₹15 / kWh' : `₹${r.fuelUnitPrice} / Liter`;
  const mileageUnit = r.fuelType === 'Electric' ? 'km/kWh' : 'km/L';
  const fuelEstUnits = ((r.estimatedKm || 0) / (r.mileage || 14)).toFixed(1);
  const driverLabel = r.assignedDriver
    ? `${r.assignedDriver.fullName} (${r.assignedDriver.driverCode})`
    : r.driverOption;

  const content = document.getElementById('resDetailsContent');
  content.innerHTML = `
    <div style="display: flex; flex-direction: column; gap: 16px;">
      <div style="display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid var(--border-color); padding-bottom: 12px;">
        <div>
          <h4 style="font-size: 1.25rem; font-weight: 800;">Booking ID: ${escapeHtml(r.bookingId)}</h4>
          <div style="font-size: 0.85rem; color: var(--text-muted);">${escapeHtml(r.customer?.name || '')} (${escapeHtml(r.customer?.email || '')})</div>
        </div>
        <span class="status-badge ${r.status}">${r.status}</span>
      </div>

      <div style="background: rgba(0,0,0,0.25); border: 1px solid var(--border-color); border-radius: var(--radius-md); padding: 16px;">
        <h5 style="font-size: 0.9rem; font-weight: 700; color: var(--accent-cyan); text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 12px;">
          <i class="fa-solid fa-receipt"></i> Itemized Price Calculation Breakdown
        </h5>

        <table style="width: 100%; font-size: 0.88rem; border-collapse: collapse;">
          <tbody>
            <tr style="border-bottom: 1px dashed var(--border-color);">
              <td style="padding: 10px 0; color: var(--text-muted);">
                <strong>1. Base Car Rental Fee</strong><br>
                <span style="font-size: 0.78rem;">${escapeHtml(r.car?.name || '')} @ ${formatINR(r.dailyRate)} × ${r.days} Days</span>
              </td>
              <td style="padding: 10px 0; text-align: right; font-weight: 700;">${formatINR(r.baseCarFee)}</td>
            </tr>

            <tr style="border-bottom: 1px dashed var(--border-color);">
              <td style="padding: 10px 0; color: var(--text-muted);">
                <strong>2. Estimated Fuel / Energy Cost</strong><br>
                <span style="font-size: 0.78rem;">Est. Distance: ${r.estimatedKm} km | Mileage: ${r.mileage} ${mileageUnit} | Rate: ${fuelRateLabel}</span><br>
                <span style="font-size: 0.75rem; color: var(--accent-amber);">(${fuelEstUnits} ${fuelUnit} fuel estimated)</span>
              </td>
              <td style="padding: 10px 0; text-align: right; font-weight: 700; color: var(--accent-amber);">${formatINR(r.fuelCost)}</td>
            </tr>

            <tr style="border-bottom: 1px dashed var(--border-color);">
              <td style="padding: 10px 0; color: var(--text-muted);">
                <strong>3. Commercial Driver Allowance</strong><br>
                <span style="font-size: 0.78rem;">Assigned: ${escapeHtml(driverLabel)} (${r.driverCost > 0 ? `${formatINR(r.driverFeePerDay)} × ${r.days} Days` : 'Self-Drive No Charge'})</span>
              </td>
              <td style="padding: 10px 0; text-align: right; font-weight: 700; color: var(--accent-cyan);">${formatINR(r.driverCost)}</td>
            </tr>

            <tr>
              <td style="padding: 14px 0 4px 0; font-size: 1.05rem; font-weight: 800; color: var(--text-main);">
                Grand Total Amount Payable
              </td>
              <td style="padding: 14px 0 4px 0; text-align: right; font-size: 1.35rem; font-weight: 800; color: var(--accent-emerald);">
                ${formatINR(r.totalAmount)}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="form-grid" style="font-size: 0.85rem; padding: 4px 8px;">
        <div><strong>Pick-Up:</strong> ${isoDate(r.pickupDate)} • ${escapeHtml(r.pickupLocation)}</div>
        <div><strong>Return:</strong> ${isoDate(r.returnDate)} • ${escapeHtml(r.dropoffLocation)}</div>
        <div><strong>Payment Status:</strong> <span class="tag" style="color: var(--accent-emerald); font-weight: 700;">${escapeHtml(r.paymentStatus)}</span></div>
        <div><strong>Trip Status:</strong> ${escapeHtml(r.tripStatus || 'NONE')}</div>
      </div>
    </div>
  `;
  document.getElementById('resDetailsModal').classList.add('active');
}

function closeResDetailsModal() {
  document.getElementById('resDetailsModal').classList.remove('active');
}

// Customers & Drivers Renderer
function renderCustomersAndDrivers() {
  const custBody = document.getElementById('customersTableBody');
  custBody.innerHTML = '';

  if (state.customers.length === 0) {
    custBody.innerHTML = '<tr><td colspan="8" style="text-align:center;color:var(--text-muted);padding:24px;">No customers found.</td></tr>';
  } else {
    state.customers.forEach((c) => {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td><strong>${escapeHtml(c.userId)}</strong></td>
        <td>
          <div style="font-weight: 700;">${escapeHtml(c.name)}</div>
          <div style="font-size: 0.78rem; color: var(--text-muted);">${escapeHtml(c.email)}</div>
        </td>
        <td>${escapeHtml(c.phone)}</td>
        <td><code>${escapeHtml(c.licenseNo || '—')}</code></td>
        <td><span class="tag" style="color: var(--accent-cyan); font-weight: 700;">${escapeHtml(c.membership || 'Silver')}</span></td>
        <td><strong>${c.totalBookings || 0} Trips</strong></td>
        <td><span class="status-badge ${c.isActive ? 'active' : 'disabled'}">${c.isActive ? 'active' : 'inactive'}</span></td>
        <td>
          <button class="btn btn-secondary btn-sm" onclick="openEditCustomerModal('${c._id}')">
            <i class="fa-solid fa-pen"></i> Edit
          </button>
        </td>
      `;
      custBody.appendChild(tr);
    });
  }

  const drvBody = document.getElementById('driversTableBody');
  drvBody.innerHTML = '';
  if (state.drivers.length === 0) {
    drvBody.innerHTML = '<tr><td colspan="9" style="text-align:center;color:var(--text-muted);padding:24px;">No drivers assigned to this branch.</td></tr>';
  } else {
    state.drivers.forEach((d) => {
      const tr = document.createElement('tr');
      const statusBadgeClass = d.availability === 'on-trip' ? 'rented' : d.availability === 'active' ? 'available' : 'maintenance';
      tr.innerHTML = `
        <td><strong>${escapeHtml(d.driverCode)}</strong></td>
        <td><strong>${escapeHtml(d.fullName)}</strong><div style="font-size:0.75rem;color:var(--text-muted);">${escapeHtml(d.city)}</div></td>
        <td>${escapeHtml(d.phone)}</td>
        <td><code>${escapeHtml(d.licenseNumber)}</code></td>
        <td>${escapeHtml(d.experience)}</td>
        <td><strong style="color: var(--accent-amber);"><i class="fa-solid fa-star"></i> ${d.rating}</strong></td>
        <td><span class="status-badge ${statusBadgeClass}">${d.availability}</span></td>
        <td><span class="tag">${escapeHtml(d.assignedVehicle?.name || 'Unassigned')}</span></td>
        <td>
          <button class="btn btn-secondary btn-sm" onclick="toggleDriverDuty('${d._id}')">
            Status Toggle
          </button>
        </td>
      `;
      drvBody.appendChild(tr);
    });
  }
}

function openAddCustomerModal() {
  document.getElementById('custModalTitle').textContent = 'Add New Customer';
  document.getElementById('custFormId').value = '';
  document.getElementById('custFormName').value = '';
  document.getElementById('custFormEmail').value = '';
  document.getElementById('custFormPhone').value = '';
  document.getElementById('custFormLicense').value = '';
  document.getElementById('custFormMembership').value = 'Silver';
  document.getElementById('custModal').classList.add('active');
}

function openEditCustomerModal(custId) {
  const c = state.customers.find((item) => item._id === custId);
  if (!c) return;

  document.getElementById('custModalTitle').textContent = `Edit Customer: ${c.name}`;
  document.getElementById('custFormId').value = c._id;
  document.getElementById('custFormName').value = c.name;
  document.getElementById('custFormEmail').value = c.email;
  document.getElementById('custFormPhone').value = c.phone;
  document.getElementById('custFormLicense').value = c.licenseNo || '';
  document.getElementById('custFormMembership').value = c.membership || 'Silver';
  document.getElementById('custModal').classList.add('active');
}

function closeCustomerModal() {
  document.getElementById('custModal').classList.remove('active');
}

async function handleSaveCustomer(e) {
  e.preventDefault();
  const id = document.getElementById('custFormId').value;
  const payload = {
    name: document.getElementById('custFormName').value.trim(),
    email: document.getElementById('custFormEmail').value.trim(),
    phone: document.getElementById('custFormPhone').value.trim(),
    licenseNo: document.getElementById('custFormLicense').value.trim(),
    membership: document.getElementById('custFormMembership').value
  };

  try {
    if (id) {
      await CarEaseAPI.request(`/api/customers/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
      showToast(`Customer ${payload.name} updated!`, 'success');
    } else {
      await CarEaseAPI.request('/api/customers', { method: 'POST', body: JSON.stringify(payload) });
      showToast(`Customer ${payload.name} registered!`, 'success');
    }
    closeCustomerModal();
    await refreshAllData();
  } catch (err) {
    showToast(err.message, 'danger');
  }
}

async function toggleDriverDuty(drvId) {
  try {
    const res = await CarEaseAPI.request(`/api/drivers/${drvId}/availability`, {
      method: 'PATCH',
      body: JSON.stringify({})
    });
    showToast(res.message || 'Driver duty status updated', 'warning');
    await refreshAllData();
  } catch (err) {
    showToast(err.message, 'danger');
  }
}

function switchCustTab(tabName) {
  document.querySelectorAll('#customers-driversView .tab-btn').forEach((btn) => btn.classList.remove('active'));
  if (tabName === 'customers') {
    document.getElementById('tabCustBtn').classList.add('active');
    document.getElementById('customersSection').style.display = 'block';
    document.getElementById('driversSection').style.display = 'none';
  } else {
    document.getElementById('tabDrvBtn').classList.add('active');
    document.getElementById('customersSection').style.display = 'none';
    document.getElementById('driversSection').style.display = 'block';
  }
}

// Feedback & Ratings Renderer
function renderFeedback() {
  const feedbackList = state.feedback;
  const grid = document.getElementById('feedbackGrid');
  grid.innerHTML = '';

  const totalReviews = feedbackList.length;
  const avgRating = (feedbackList.reduce((acc, f) => acc + f.rating, 0) / (totalReviews || 1)).toFixed(1);

  document.getElementById('avgRatingNum').textContent = totalReviews ? avgRating : '—';
  document.getElementById('totalReviewsNum').textContent = `${totalReviews} Customer Review${totalReviews !== 1 ? 's' : ''}`;

  if (totalReviews === 0) {
    grid.innerHTML = '<div style="grid-column:1/-1;text-align:center;color:var(--text-muted);padding:32px;">No customer reviews yet for your branch vehicles.</div>';
    return;
  }

  feedbackList.forEach((f) => {
    let starsHtml = '';
    for (let i = 1; i <= 5; i++) {
      starsHtml += `<i class="fa-${i <= f.rating ? 'solid' : 'regular'} fa-star"></i>`;
    }

    const card = document.createElement('div');
    card.className = 'feedback-card';
    card.innerHTML = `
      <div class="feedback-header">
        <div>
          <div style="font-weight: 700; color: var(--text-main);">${escapeHtml(f.customer?.name || 'Customer')}</div>
          <div style="font-size: 0.78rem; color: var(--text-muted);">${escapeHtml(f.car?.name || 'Vehicle')} • ${formatDate(f.createdAt)}</div>
        </div>
        <div class="rating-stars">${starsHtml}</div>
      </div>
      <div class="feedback-text">"${escapeHtml(f.comment)}"</div>
      ${f.managerResponse ? `
        <div class="manager-response-box">
          <strong><i class="fa-solid fa-reply"></i> Manager Response:</strong><br>
          ${escapeHtml(f.managerResponse)}
        </div>
      ` : `
        <button class="btn btn-secondary btn-sm" onclick="respondToFeedback('${f._id}')" style="align-self: flex-start;">
          <i class="fa-solid fa-comment-dots"></i> Respond
        </button>
      `}
    `;
    grid.appendChild(card);
  });
}

async function respondToFeedback(feedbackId) {
  const responseText = prompt('Enter your manager response to this customer review:');
  if (!responseText || !responseText.trim()) return;
  try {
    await CarEaseAPI.request(`/api/feedback/${feedbackId}/respond`, {
      method: 'PUT',
      body: JSON.stringify({ responseText: responseText.trim() })
    });
    showToast('Response posted successfully!', 'success');
    await refreshAllData();
  } catch (err) {
    showToast(err.message, 'danger');
  }
}

// Chart Instances
let dashboardChartInstance = null;
let reportsBookingChartInstance = null;
let reportsFleetChartInstance = null;

function renderDashboardCharts() {
  const ctx = document.getElementById('dashboardChart');
  if (!ctx || !state.reports) return;

  if (dashboardChartInstance) {
    dashboardChartInstance.destroy();
  }

  const trend = state.reports.monthlyTrend || [];
  dashboardChartInstance = new Chart(ctx, {
    type: 'line',
    data: {
      labels: trend.map((m) => m.label),
      datasets: [
        {
          label: 'Bookings Count',
          data: trend.map((m) => m.bookings),
          borderColor: '#6366f1',
          backgroundColor: 'rgba(99, 102, 241, 0.15)',
          fill: true,
          tension: 0.4
        },
        {
          label: 'Revenue (₹ Thousands)',
          data: trend.map((m) => Math.round((m.revenue || 0) / 1000)),
          borderColor: '#06b6d4',
          backgroundColor: 'transparent',
          tension: 0.4,
          borderDash: [5, 5]
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { labels: { color: '#94a3b8' } } },
      scales: {
        x: { grid: { color: 'rgba(255, 255, 255, 0.05)' }, ticks: { color: '#94a3b8' } },
        y: { grid: { color: 'rgba(255, 255, 255, 0.05)' }, ticks: { color: '#94a3b8' } }
      }
    }
  });
}

function renderReportsCharts() {
  const reports = state.reports;
  if (!reports) return;

  const s = reports.summary || {};
  const setTxt = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  };
  setTxt('metricUtilVal', `${s.utilizationRate || 0}% Active/Available`);
  setTxt('metricAdrVal', `${formatINR(s.avgDailyRate || 0)} / day`);
  setTxt('metricRetentionVal', `${s.retentionRate || 0}% Repeat Customers`);
  setTxt('metricMaintVal', `${s.maintenanceCount || 0} Vehicle(s) in service`);

  const ctx1 = document.getElementById('reportsBookingChart');
  const ctx2 = document.getElementById('reportsFleetChart');

  if (ctx1) {
    if (reportsBookingChartInstance) reportsBookingChartInstance.destroy();
    const byType = reports.bookingsByType || [];
    reportsBookingChartInstance = new Chart(ctx1, {
      type: 'bar',
      data: {
        labels: byType.map((b) => b.type),
        datasets: [
          {
            label: 'Bookings by Vehicle Type',
            data: byType.map((b) => b.count),
            backgroundColor: ['#6366f1', '#06b6d4', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899', '#14b8a6'],
            borderRadius: 8
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          x: { grid: { color: 'rgba(255, 255, 255, 0.05)' }, ticks: { color: '#94a3b8' } },
          y: { grid: { color: 'rgba(255, 255, 255, 0.05)' }, ticks: { color: '#94a3b8' } }
        }
      }
    });
  }

  if (ctx2) {
    const fb = reports.fleetBreakdown || {};
    if (reportsFleetChartInstance) reportsFleetChartInstance.destroy();
    reportsFleetChartInstance = new Chart(ctx2, {
      type: 'doughnut',
      data: {
        labels: ['Available', 'Rented', 'Maintenance', 'Disabled'],
        datasets: [
          {
            data: [fb.available || 0, fb.rented || 0, fb.maintenance || 0, fb.disabled || 0],
            backgroundColor: ['#10b981', '#f59e0b', '#ef4444', '#64748b']
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { position: 'bottom', labels: { color: '#94a3b8' } } }
      }
    });
  }
}

function exportReportCSV() {
  let csvContent =
    'data:text/csv;charset=utf-8,Booking ID,Customer,Car,Start Date,End Date,Days,Base Fee (INR),Fuel Cost (INR),Driver Cost (INR),Total Amount (INR),Status\n';

  state.reservations.forEach((r) => {
    csvContent += `${r.bookingId},"${r.customer?.name || ''}","${r.car?.name || ''}",${isoDate(r.pickupDate)},${isoDate(r.returnDate)},${r.days},${r.baseCarFee},${r.fuelCost},${r.driverCost},${r.totalAmount},${r.status}\n`;
  });

  const encodedUri = encodeURI(csvContent);
  const link = document.createElement('a');
  link.setAttribute('href', encodedUri);
  link.setAttribute('download', `CarEase_Manager_Report_${new Date().toISOString().slice(0, 10)}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  showToast('Itemized Report Exported Successfully!', 'success');
}

function switchView(viewName) {
  const navItem = document.querySelector(`.nav-item[data-view="${viewName}"]`);
  if (navItem) navItem.click();
}

function renderAllViews() {
  updateSidebarBadges();
  renderDashboard();
  renderCars();
  renderReservations();
  renderCustomersAndDrivers();
  renderFeedback();
  renderReportsCharts();
}

document.addEventListener('DOMContentLoaded', async () => {
  initNavigation();

  mgrReqMgr = CarEaseRequestManager.create({
    endpointUrl: '/api/manager/reservation-requests',
    tbodySelector: '#mgrBookingRequestsBody',
    searchSelector: '#mgrReqSearch',
    filterSelector: '#mgrReqStatusFilter',
    badgeSelector: '#mgrReqBadge',
    toastFn: showToast,
    onMutated: () => refreshAllData()
  });

  CarEaseAPI.initNotificationBell({
    onNewNotification: (n) => {
      if (n) showToast(n.title, 'success');
      refreshAllData().catch(() => {});
    }
  });

  document.getElementById('btnLogout').addEventListener('click', () => CarEaseAPI.logout());
  document.getElementById('carForm').addEventListener('submit', handleSaveCar);
  document.getElementById('custForm').addEventListener('submit', handleSaveCustomer);

  document.getElementById('carSearch').addEventListener('input', renderCars);
  document.getElementById('carTypeFilter').addEventListener('change', renderCars);
  document.getElementById('carStatusFilter').addEventListener('change', renderCars);

  document.getElementById('resSearch').addEventListener('input', renderReservations);
  document.getElementById('resStatusFilter').addEventListener('change', renderReservations);

  try {
    await refreshAllData();
    showToast(`Namaste ${state.user?.name || 'Manager'}! Live MongoDB data loaded.`, 'success');
  } catch (err) {
    showToast(err.message || 'Failed to load portal data.', 'danger');
  }
});
