/* ==========================================
   CAREASE CUSTOMER PORTAL — WORKFLOW ENGINE
   Connected to MongoDB via Express REST APIs
   ========================================== */

'use strict';

const DRIVER_DAILY_RATE = 1200;

const state = {
  user: null,
  cars: [],
  reservations: [],
  feedback: []
};

const {
  formatINR,
  formatDate,
  formatDateTime,
  getInitials,
  escapeHtml,
  renderStatusBadge,
  renderTimeline
} = window.CarEaseAPI;

function daysBetween(start, end) {
  const s = new Date(start);
  const e = new Date(end);
  if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime()) || e <= s) return 0;
  return Math.max(1, Math.ceil((e - s) / (1000 * 60 * 60 * 24)));
}

function starsHTML(rating, max = 5) {
  let html = '';
  for (let i = 1; i <= max; i++) {
    html += i <= rating
      ? '<i class="fa-solid fa-star star-filled"></i>'
      : '<i class="fa-regular fa-star star-empty"></i>';
  }
  return html;
}

function showToast(message, type = 'success') {
  const container = document.getElementById('toastContainer');
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;

  const icons = { success: 'fa-circle-check', danger: 'fa-circle-exclamation', warning: 'fa-triangle-exclamation' };
  const icon = icons[type] || 'fa-circle-check';

  toast.innerHTML = `
    <i class="fa-solid ${icon}" style="font-size:1.15rem;"></i>
    <div><div style="font-weight:700;font-size:0.9rem;">${escapeHtml(message)}</div></div>
  `;

  container.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateX(40px)';
    setTimeout(() => toast.remove(), 350);
  }, 3500);
}

const PAGE_TITLES = {
  browse: { title: 'Browse Cars', sub: 'Find and reserve your perfect ride across India' },
  'my-reservations': { title: 'My Reservations', sub: 'Track request approvals, driver assignments & status timeline' },
  feedback: { title: 'My Feedback & Ratings', sub: 'Your reviews and trip experience' },
  profile: { title: 'My Profile', sub: 'Your account, membership and details' }
};

function switchView(view) {
  document.querySelectorAll('.view-section').forEach((s) => s.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach((n) => n.classList.remove('active'));

  const section = document.getElementById(view + 'View');
  if (section) section.classList.add('active');

  const navEl = document.getElementById('nav' + view.split('-').map((w) => w[0].toUpperCase() + w.slice(1)).join(''));
  if (navEl) navEl.classList.add('active');

  const info = PAGE_TITLES[view];
  if (info) {
    document.getElementById('pageTitle').textContent = info.title;
    document.getElementById('pageSubtitle').textContent = info.sub;
  }

  if (view === 'my-reservations') renderReservations(currentResTab);
  if (view === 'feedback') renderFeedbackSection();
  if (view === 'profile') renderProfile();
}

function initNavigation() {
  document.querySelectorAll('.nav-item').forEach((item) => {
    item.addEventListener('click', () => {
      const view = item.getAttribute('data-view');
      if (view) switchView(view);
    });
  });
}

async function refreshCustomerData() {
  const [meRes, carsRes, resRes, fbRes] = await Promise.all([
    CarEaseAPI.request('/api/auth/me'),
    CarEaseAPI.request('/api/cars'),
    CarEaseAPI.request('/api/reservations/my'),
    CarEaseAPI.request('/api/feedback')
  ]);

  state.user = meRes.user;
  state.cars = carsRes.cars || [];
  state.reservations = resRes.reservations || [];
  state.feedback = fbRes.feedback || [];

  if (state.user) {
    document.getElementById('sidebarUserName').textContent = state.user.name;
    document.getElementById('sidebarAvatar').textContent = getInitials(state.user.name);
    document.getElementById('sidebarMemberRole').textContent = `${state.user.membership || 'Silver'} Member`;
  }

  renderBrowse();
  updateResBadge();
  renderReservations(currentResTab);
  renderFeedbackSection();
  renderProfile();
}

// Browse View
let currentFilters = { search: '', type: 'all', fuel: 'all', price: 'all' };

function renderBrowse() {
  const grid = document.getElementById('carsGrid');
  const emptyState = document.getElementById('carsEmptyState');
  const countLabel = document.getElementById('carsCountLabel');

  const cars = state.cars.filter((car) => {
    const searchTerm = currentFilters.search.toLowerCase();
    const matchSearch =
      !searchTerm ||
      car.name.toLowerCase().includes(searchTerm) ||
      car.brand.toLowerCase().includes(searchTerm) ||
      car.type.toLowerCase().includes(searchTerm) ||
      (car.city || '').toLowerCase().includes(searchTerm);

    const matchType = currentFilters.type === 'all' || car.type === currentFilters.type;
    const matchFuel = currentFilters.fuel === 'all' || car.fuel === currentFilters.fuel;

    let matchPrice = true;
    if (currentFilters.price !== 'all') {
      const [min, max] = currentFilters.price.split('-').map(Number);
      matchPrice = car.dailyRate >= min && car.dailyRate <= max;
    }

    return matchSearch && matchType && matchFuel && matchPrice;
  });

  const availCount = state.cars.filter((c) => c.status === 'available').length;
  document.getElementById('heroAvailCount').textContent = availCount;
  countLabel.textContent = `${cars.length} car${cars.length !== 1 ? 's' : ''} found`;

  if (cars.length === 0) {
    grid.innerHTML = '';
    emptyState.style.display = 'flex';
  } else {
    emptyState.style.display = 'none';
    grid.innerHTML = cars.map((car) => renderCarCard(car)).join('');
  }
}

function renderCarCard(car) {
  const isAvailable = car.status === 'available';
  const statusLabel = { available: 'Available', rented: 'Rented', maintenance: 'In Service', disabled: 'Disabled' };
  const plate = car.registrationNumber || car.licensePlate;
  const mileageUnit = car.fuel === 'Electric' ? 'km/kWh' : 'km/L';

  return `
    <div class="car-card" id="carcard-${car.carCode}">
      <div class="car-image-container">
        <img src="${escapeHtml(car.image)}" alt="${escapeHtml(car.name)}" class="car-image" loading="lazy" onerror="this.src='https://images.unsplash.com/photo-1494976388531-d1058494cdd8?w=800&q=80'">
        <div class="car-type-badge">${escapeHtml(car.type)}</div>
        <div class="car-status-badge">
          <span class="status-badge ${car.status}">${statusLabel[car.status] || car.status}</span>
        </div>
      </div>
      <div class="car-card-body">
        <div class="car-title">${escapeHtml(car.name)}</div>
        <div class="car-subtitle">${escapeHtml(car.brand)} · ${car.year} · ${escapeHtml(plate)} · ${escapeHtml(car.city || '')}</div>
        <div class="car-specs">
          <div class="car-spec-item"><i class="fa-solid fa-users"></i> ${car.seats} Seats</div>
          <div class="car-spec-item"><i class="fa-solid fa-gas-pump"></i> ${escapeHtml(car.fuel)}</div>
          <div class="car-spec-item"><i class="fa-solid fa-gears"></i> ${escapeHtml(car.transmission || 'Auto')}</div>
          <div class="car-spec-item"><i class="fa-solid fa-gauge-high"></i> ${car.mileage} ${mileageUnit}</div>
        </div>
        <div class="car-features">
          ${(car.features || []).slice(0, 3).map((f) => `<span class="feature-tag">${escapeHtml(f)}</span>`).join('')}
        </div>
        <div class="car-card-footer">
          <div class="car-price">${formatINR(car.dailyRate)}<span>/day</span></div>
          ${isAvailable
            ? `<button class="btn btn-primary btn-sm" id="reserveBtn-${car.carCode}" onclick="openReserveModal('${car._id}')">
                <i class="fa-solid fa-calendar-plus"></i> Reserve
              </button>`
            : `<button class="btn btn-secondary btn-sm" disabled style="opacity:0.5;cursor:not-allowed;">
                <i class="fa-solid fa-lock"></i> Unavailable
              </button>`
          }
        </div>
      </div>
    </div>
  `;
}

function initBrowseFilters() {
  const carSearch = document.getElementById('carSearch');
  const typeFilter = document.getElementById('carTypeFilter');
  const fuelFilter = document.getElementById('fuelFilter');
  const priceFilter = document.getElementById('priceFilter');
  const clearBtn = document.getElementById('clearFiltersBtn');
  const resetBtn = document.getElementById('resetFiltersBtn');
  const globalSearch = document.getElementById('globalSearch');

  const refresh = () => renderBrowse();

  carSearch.addEventListener('input', () => { currentFilters.search = carSearch.value; refresh(); });
  typeFilter.addEventListener('change', () => { currentFilters.type = typeFilter.value; refresh(); });
  fuelFilter.addEventListener('change', () => { currentFilters.fuel = fuelFilter.value; refresh(); });
  priceFilter.addEventListener('change', () => { currentFilters.price = priceFilter.value; refresh(); });

  function clearFilters() {
    currentFilters = { search: '', type: 'all', fuel: 'all', price: 'all' };
    carSearch.value = '';
    typeFilter.value = 'all';
    fuelFilter.value = 'all';
    priceFilter.value = 'all';
    refresh();
  }

  clearBtn.addEventListener('click', clearFilters);
  if (resetBtn) resetBtn.addEventListener('click', clearFilters);

  globalSearch.addEventListener('input', () => {
    currentFilters.search = globalSearch.value;
    carSearch.value = globalSearch.value;
    switchView('browse');
    refresh();
  });
}

// Reserve Modal
let currentReserveCar = null;

function toLocalDatetimeInputValue(date) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function openReserveModal(carId) {
  currentReserveCar = state.cars.find((c) => c._id === carId || c.carCode === carId);
  if (!currentReserveCar) return;

  document.getElementById('reserveCarSummary').innerHTML = `
    <img src="${escapeHtml(currentReserveCar.image)}" class="reserve-car-thumb" alt="${escapeHtml(currentReserveCar.name)}" onerror="this.src='https://images.unsplash.com/photo-1494976388531-d1058494cdd8?w=400'">
    <div>
      <div class="reserve-car-name">${escapeHtml(currentReserveCar.name)}</div>
      <div class="reserve-car-type">${escapeHtml(currentReserveCar.type)} · ${escapeHtml(currentReserveCar.fuel)} · ${currentReserveCar.seats} Seats · ${escapeHtml(currentReserveCar.city || '')}</div>
      <div class="reserve-car-rate">${formatINR(currentReserveCar.dailyRate)}/day</div>
    </div>
  `;

  document.getElementById('reserveForm').reset();
  document.getElementById('resEstKm').value = '300';
  document.getElementById('resCustPhone').value = state.user?.phone || '';
  document.getElementById('resPickupLoc').value = currentReserveCar.city ? `${currentReserveCar.city} City Center` : '';
  document.getElementById('priceCalcBox').style.display = 'none';
  document.getElementById('pcDriverRow').style.display = 'none';

  const now = new Date();
  now.setMinutes(0, 0, 0);
  const minVal = toLocalDatetimeInputValue(now);
  document.getElementById('resStartDate').min = minVal;
  document.getElementById('resEndDate').min = minVal;

  document.getElementById('reserveModal').classList.add('active');
}

function closeReserveModal() {
  document.getElementById('reserveModal').classList.remove('active');
  currentReserveCar = null;
}

function initReserveForm() {
  const startDate = document.getElementById('resStartDate');
  const endDate = document.getElementById('resEndDate');
  const driverSel = document.getElementById('resDriver');
  const form = document.getElementById('reserveForm');

  const recalc = () => {
    const s = startDate.value;
    const e = endDate.value;
    if (!s || !e || !currentReserveCar) return;

    const days = daysBetween(s, e);
    if (days <= 0) {
      document.getElementById('priceCalcBox').style.display = 'none';
      return;
    }

    const baseFee = Math.round(currentReserveCar.dailyRate * days);
    const driverCost = driverSel.value === 'Assigned Driver' ? DRIVER_DAILY_RATE * days : 0;
    const total = baseFee + driverCost;

    document.getElementById('pcDays').textContent = `${days} day${days !== 1 ? 's' : ''}`;
    document.getElementById('pcBaseFee').textContent = `${formatINR(currentReserveCar.dailyRate)} × ${days} = ${formatINR(baseFee)}`;
    document.getElementById('pcOtherCharges').textContent = formatINR(0);

    if (driverCost > 0) {
      document.getElementById('pcDriverRow').style.display = 'flex';
      document.getElementById('pcDriverCharge').textContent = `${formatINR(DRIVER_DAILY_RATE)} × ${days} = ${formatINR(driverCost)}`;
    } else {
      document.getElementById('pcDriverRow').style.display = 'none';
    }

    document.getElementById('pcTotal').textContent = formatINR(total);
    document.getElementById('priceCalcBox').style.display = 'block';
    endDate.min = s;
  };

  startDate.addEventListener('change', recalc);
  endDate.addEventListener('change', recalc);
  driverSel.addEventListener('change', recalc);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!currentReserveCar) return;

    const s = startDate.value;
    const en = endDate.value;
    const days = daysBetween(s, en);
    if (days <= 0) {
      showToast('Drop-off date/time must be after pick-up date/time.', 'danger');
      return;
    }

    const pickupLocation = document.getElementById('resPickupLoc').value.trim();
    const dropoffLocation = document.getElementById('resDropoffLoc').value.trim() || pickupLocation;
    if (!pickupLocation) {
      showToast('Please enter a pick-up location.', 'danger');
      return;
    }

    const driverRequired = driverSel.value === 'Assigned Driver';

    try {
      const res = await CarEaseAPI.request('/api/reservations', {
        method: 'POST',
        body: JSON.stringify({
          carId: currentReserveCar._id,
          pickupDate: new Date(s).toISOString(),
          returnDate: new Date(en).toISOString(),
          pickupLocation,
          dropoffLocation,
          estimatedKm: Number(document.getElementById('resEstKm').value) || days * 100,
          driverOption: driverSel.value,
          driverRequired,
          rentalType: driverRequired ? 'DRIVER_ASSISTED' : 'SELF_DRIVE',
          customerPhone: document.getElementById('resCustPhone').value.trim(),
          notes: document.getElementById('resNotes').value.trim()
        })
      });

      closeReserveModal();
      showToast(`Booking request ${res.reservation.bookingId} submitted!`, 'success');
      await refreshCustomerData();
      switchView('my-reservations');
    } catch (err) {
      showToast(err.message, 'danger');
    }
  });
}

// Reservations View
let currentResTab = 'all';

function filterMyReservations(tab, btn) {
  currentResTab = tab;
  document.querySelectorAll('#resTabs .tab-btn').forEach((b) => b.classList.remove('active'));
  if (btn) btn.classList.add('active');
  renderReservations(tab);
}

function hasReviewed(reservationMongoId) {
  return state.feedback.some(
    (f) => f.reservation?._id === reservationMongoId || f.reservation === reservationMongoId
  );
}

function renderReservations(tab = 'all') {
  const list = document.getElementById('reservationsList');
  const empty = document.getElementById('resEmptyState');
  let reservations = state.reservations;

  if (tab !== 'all') {
    if (tab === 'CANCELLED') {
      reservations = reservations.filter((r) => ['CANCELLED', 'REJECTED'].includes(r.bookingStatus));
    } else if (tab === 'DRIVER_SEARCHING') {
      reservations = reservations.filter((r) => ['APPROVED', 'DRIVER_SEARCHING'].includes(r.bookingStatus));
    } else {
      reservations = reservations.filter((r) => r.bookingStatus === tab);
    }
  }

  if (reservations.length === 0) {
    list.innerHTML = '';
    empty.style.display = 'flex';
    return;
  }

  empty.style.display = 'none';
  list.innerHTML = reservations.map((res) => renderResCard(res)).join('');
}

function renderResCard(res) {
  const bs = res.bookingStatus || 'REQUESTED';
  const canCancel = !['ACTIVE', 'COMPLETED', 'CANCELLED', 'REJECTED'].includes(bs);
  const reviewed = res.reviewed || hasReviewed(res._id);
  const canRate = bs === 'COMPLETED' && !reviewed;

  const driverDisplay = res.assignedDriver
    ? `${res.assignedDriver.fullName} (${res.assignedDriver.phone})`
    : res.driverRequired
      ? 'Driver Assisted (Assigning)'
      : 'Self-Drive';

  const latestStep = Array.isArray(res.statusTimeline) && res.statusTimeline.length
    ? res.statusTimeline[res.statusTimeline.length - 1]
    : null;

  return `
    <div class="res-card" id="rescard-${res.bookingId}">
      <img src="${escapeHtml(res.car?.image || '')}" class="res-car-thumb" alt="${escapeHtml(res.car?.name || '')}" onerror="this.src='https://images.unsplash.com/photo-1494976388531-d1058494cdd8?w=400'">
      <div class="res-info">
        <div class="res-id">${escapeHtml(res.bookingId)} ${res.confirmationId ? `• <span style="color:var(--accent-emerald);">${escapeHtml(res.confirmationId)}</span>` : ''}</div>
        <div class="res-car-name">${escapeHtml(res.car?.name || 'Vehicle')}</div>
        <div class="res-meta">
          <div class="res-meta-item"><i class="fa-solid fa-calendar"></i> ${formatDateTime(res.pickupDate)} → ${formatDateTime(res.returnDate)}</div>
          <div class="res-meta-item"><i class="fa-solid fa-location-dot"></i> ${escapeHtml(res.pickupLocation || '—')} → ${escapeHtml(res.dropoffLocation || '—')}</div>
          <div class="res-meta-item"><i class="fa-solid fa-steering-wheel"></i> ${escapeHtml(driverDisplay)}</div>
        </div>
        <div style="margin-top:8px;display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
          ${renderStatusBadge(bs)}
          <span class="feature-tag">Car: ${formatINR(res.rentalAmount || res.baseCarFee)}</span>
          ${res.driverRequired ? `<span class="feature-tag" style="color:var(--accent-sky);">Driver Fee: ${formatINR(res.driverFee ?? res.driverCost)}</span>` : ''}
          ${reviewed ? '<span style="font-size:0.75rem;color:var(--primary);"><i class="fa-solid fa-check"></i> Reviewed</span>' : ''}
        </div>
        ${latestStep ? `<div style="font-size:0.76rem;color:var(--text-muted);margin-top:6px;"><i class="fa-solid fa-clock-rotate-left"></i> ${escapeHtml(latestStep.message)}</div>` : ''}
      </div>
      <div class="res-actions">
        <div class="res-price">${formatINR(res.totalAmount)}</div>
        <button class="btn btn-secondary btn-sm" onclick="openResDetail('${res._id}')">
          <i class="fa-solid fa-eye"></i> Details & Timeline
        </button>
        ${canCancel ? `<button class="btn btn-danger btn-sm" onclick="openCancelModal('${res._id}')">
          <i class="fa-solid fa-ban"></i> Cancel
        </button>` : ''}
        ${canRate ? `<button class="btn btn-warning btn-sm" onclick="openFeedbackModal('${res._id}')">
          <i class="fa-solid fa-star"></i> Rate Trip
        </button>` : ''}
      </div>
    </div>
  `;
}

function updateResBadge() {
  const count = state.reservations.filter(
    (r) => !['CANCELLED', 'REJECTED', 'COMPLETED'].includes(r.bookingStatus)
  ).length;
  document.getElementById('sidebarResBadge').textContent = count;
}

// Reservation Detail Modal with Itemized Breakdown & Timeline
async function openResDetail(resId) {
  let res = state.reservations.find((r) => r._id === resId || r.bookingId === resId);
  try {
    const fresh = await CarEaseAPI.request(`/api/reservations/${resId}`);
    if (fresh.reservation) res = fresh.reservation;
  } catch {}
  if (!res) return;

  const driverInfo = res.assignedDriver
    ? `${res.assignedDriver.fullName} (${res.assignedDriver.phone}) • ★ ${res.assignedDriver.rating || 4.8}`
    : res.driverRequired
      ? 'Searching / Pending Driver Acceptance'
      : 'Self-Drive';

  const rentalAmt = res.rentalAmount ?? res.baseCarFee ?? 0;
  const drvFee = res.driverFee ?? res.driverCost ?? 0;
  const otherAmt = res.otherCharges ?? 0;

  document.getElementById('resDetailContent').innerHTML = `
    <div style="display:flex;gap:14px;align-items:center;margin-bottom:18px;background:rgba(20,184,166,0.06);border:1px solid rgba(20,184,166,0.18);border-radius:14px;padding:16px;">
      <img src="${escapeHtml(res.car?.image || '')}" style="width:100px;height:70px;object-fit:cover;border-radius:8px;" onerror="this.src='https://images.unsplash.com/photo-1494976388531-d1058494cdd8?w=400'">
      <div>
        <div style="font-size:0.75rem;font-weight:700;color:var(--text-dark);text-transform:uppercase;letter-spacing:0.5px;">${escapeHtml(res.bookingId)} ${res.confirmationId ? `• ${escapeHtml(res.confirmationId)}` : ''}</div>
        <div style="font-size:1.05rem;font-weight:800;margin:4px 0;">${escapeHtml(res.car?.name || 'Vehicle')}</div>
        <div style="font-size:0.82rem;color:var(--text-muted);margin-bottom:6px;">${escapeHtml(res.car?.type || '')} · ${escapeHtml(res.car?.registrationNumber || '')}</div>
        ${renderStatusBadge(res.bookingStatus)}
      </div>
    </div>

    <div class="res-detail-grid">
      <div class="res-detail-item"><div class="res-detail-label">Pick-Up</div><div class="res-detail-val">${formatDateTime(res.pickupDate)}</div></div>
      <div class="res-detail-item"><div class="res-detail-label">Drop-Off</div><div class="res-detail-val">${formatDateTime(res.returnDate)}</div></div>
      <div class="res-detail-item"><div class="res-detail-label">Pick-Up Location</div><div class="res-detail-val">${escapeHtml(res.pickupLocation || '—')}</div></div>
      <div class="res-detail-item"><div class="res-detail-label">Drop-Off Location</div><div class="res-detail-val">${escapeHtml(res.dropoffLocation || '—')}</div></div>
      <div class="res-detail-item"><div class="res-detail-label">Driver Assigned</div><div class="res-detail-val">${escapeHtml(driverInfo)}</div></div>
      <div class="res-detail-item"><div class="res-detail-label">Payment Status</div><div class="res-detail-val">${escapeHtml(res.paymentStatus)}</div></div>
    </div>

    <div class="fee-summary-box" style="margin-top:14px;">
      <div style="font-size:0.78rem;font-weight:700;text-transform:uppercase;color:#34d399;margin-bottom:8px;">Price Breakdown (INR)</div>
      <div style="display:flex;justify-content:space-between;font-size:0.86rem;margin-bottom:4px;">
        <span>Car Rental (${res.days} day${res.days !== 1 ? 's' : ''} × ${formatINR(res.dailyRate)})</span>
        <strong>${formatINR(rentalAmt)}</strong>
      </div>
      <div style="display:flex;justify-content:space-between;font-size:0.86rem;margin-bottom:4px;">
        <span>Driver Service Fee ${res.driverFeeDetails?.paymentStatus ? `(${res.driverFeeDetails.paymentStatus})` : ''}</span>
        <strong>${formatINR(drvFee)}</strong>
      </div>
      <div style="display:flex;justify-content:space-between;font-size:0.86rem;margin-bottom:8px;">
        <span>Other Charges</span>
        <strong>${formatINR(otherAmt)}</strong>
      </div>
      <div style="display:flex;justify-content:space-between;font-size:1.1rem;font-weight:800;border-top:1px solid rgba(255,255,255,0.12);padding-top:8px;">
        <span>Grand Total</span>
        <span style="color:var(--primary);">${formatINR(res.totalAmount)}</span>
      </div>
    </div>

    ${res.rejectionReason ? `<div style="margin-top:12px;padding:12px;background:var(--accent-rose-light);border:1px solid rgba(239,68,68,0.3);border-radius:10px;font-size:0.85rem;color:var(--text-main);">
      <strong>Rejection Reason:</strong> ${escapeHtml(res.rejectionReason)}
    </div>` : ''}
    ${res.cancelReason && !res.rejectionReason ? `<div style="margin-top:12px;padding:12px;background:var(--accent-rose-light);border:1px solid rgba(239,68,68,0.3);border-radius:10px;font-size:0.85rem;color:var(--text-main);">
      <strong>Cancellation Reason:</strong> ${escapeHtml(res.cancelReason)}
    </div>` : ''}

    <div style="margin-top:18px;">
      <div style="font-size:0.8rem;font-weight:700;text-transform:uppercase;color:var(--text-muted);margin-bottom:6px;">Booking Status Timeline</div>
      ${renderTimeline(res.statusTimeline)}
    </div>
  `;

  document.getElementById('resDetailModal').classList.add('active');
}

function closeResDetailModal() {
  document.getElementById('resDetailModal').classList.remove('active');
}

// Cancel Modal
function openCancelModal(resId) {
  const res = state.reservations.find((r) => r._id === resId);
  if (!res) return;
  document.getElementById('cancelResId').value = res._id;
  document.getElementById('cancelWarningText').innerHTML =
    `You are about to cancel your reservation <strong>${escapeHtml(res.bookingId)}</strong> for <strong>${escapeHtml(res.car?.name || '')}</strong> (${formatDate(res.pickupDate)} – ${formatDate(res.returnDate)}). This action cannot be undone.`;
  document.getElementById('cancelModal').classList.add('active');
}

function closeCancelModal() {
  document.getElementById('cancelModal').classList.remove('active');
}

async function confirmCancelReservation() {
  const resId = document.getElementById('cancelResId').value;
  const reason = document.getElementById('cancelReason').value;
  if (!resId) return;

  try {
    await CarEaseAPI.request(`/api/reservations/${resId}/cancel`, {
      method: 'POST',
      body: JSON.stringify({ cancelReason: reason })
    });
    closeCancelModal();
    showToast('Reservation has been cancelled.', 'warning');
    await refreshCustomerData();
  } catch (err) {
    showToast(err.message, 'danger');
  }
}

// Feedback Modal
let selectedRatingValue = 0;

function openFeedbackModal(resId) {
  const res = state.reservations.find((r) => r._id === resId);
  if (!res) return;

  document.getElementById('feedbackResId').value = res._id;
  document.getElementById('feedbackCarSummary').innerHTML = `
    <img src="${escapeHtml(res.car?.image || '')}" class="feedback-car-thumb" alt="${escapeHtml(res.car?.name || '')}" onerror="this.src='https://images.unsplash.com/photo-1494976388531-d1058494cdd8?w=400'">
    <div>
      <div style="font-size:0.95rem;font-weight:800;">${escapeHtml(res.car?.name || '')}</div>
      <div style="font-size:0.78rem;color:var(--text-muted);">${escapeHtml(res.bookingId)} · ${formatDate(res.pickupDate)} – ${formatDate(res.returnDate)}</div>
    </div>
  `;

  selectedRatingValue = 0;
  document.getElementById('selectedRating').value = '0';
  document.querySelectorAll('.star-btn').forEach((s) => s.classList.remove('selected', 'lit'));
  document.getElementById('ratingLabelText').textContent = 'Click a star to rate';

  document.getElementById('feedbackComment').value = '';
  document.getElementById('feedbackCategory').value = 'Vehicle Condition';

  document.getElementById('feedbackModal').classList.add('active');
}

function closeFeedbackModal() {
  document.getElementById('feedbackModal').classList.remove('active');
}

function initStarRating() {
  const stars = document.querySelectorAll('.star-btn');
  const labels = ['', 'Poor', 'Fair', 'Good', 'Very Good', 'Excellent!'];

  stars.forEach((star) => {
    const val = parseInt(star.getAttribute('data-val'), 10);
    star.addEventListener('mouseenter', () => {
      stars.forEach((s) => s.classList.toggle('lit', parseInt(s.getAttribute('data-val'), 10) <= val));
      document.getElementById('ratingLabelText').textContent = labels[val];
    });
    star.addEventListener('mouseleave', () => {
      stars.forEach((s) => {
        s.classList.remove('lit');
        s.classList.toggle('selected', parseInt(s.getAttribute('data-val'), 10) <= selectedRatingValue);
      });
      document.getElementById('ratingLabelText').textContent =
        selectedRatingValue > 0 ? labels[selectedRatingValue] : 'Click a star to rate';
    });
    star.addEventListener('click', () => {
      selectedRatingValue = val;
      document.getElementById('selectedRating').value = String(val);
      stars.forEach((s) => s.classList.toggle('selected', parseInt(s.getAttribute('data-val'), 10) <= val));
      document.getElementById('ratingLabelText').textContent = labels[val];
    });
  });
}

async function submitFeedback() {
  const rating = parseInt(document.getElementById('selectedRating').value, 10);
  if (rating < 1) {
    showToast('Please select a star rating before submitting.', 'danger');
    return;
  }

  const comment = document.getElementById('feedbackComment').value.trim() || 'Great experience overall!';
  const category = document.getElementById('feedbackCategory').value;
  const reservationId = document.getElementById('feedbackResId').value;

  try {
    await CarEaseAPI.request('/api/feedback', {
      method: 'POST',
      body: JSON.stringify({ reservationId, rating, comment, category })
    });
    closeFeedbackModal();
    showToast('Thank you for your feedback!', 'success');
    await refreshCustomerData();
  } catch (err) {
    showToast(err.message, 'danger');
  }
}

function renderFeedbackSection() {
  const feedbackList = document.getElementById('myFeedbackList');
  const emptyState = document.getElementById('feedbackEmptyState');
  const promptCard = document.getElementById('feedbackPromptCard');
  const openRateBtn = document.getElementById('openRateCompletedBtn');

  const unreviewed = state.reservations.filter(
    (r) => (r.bookingStatus === 'COMPLETED' || r.status === 'completed') && !r.reviewed && !hasReviewed(r._id)
  );

  promptCard.style.display = unreviewed.length > 0 ? 'block' : 'none';
  if (openRateBtn) {
    openRateBtn.onclick = () => {
      if (unreviewed.length > 0) openFeedbackModal(unreviewed[0]._id);
    };
  }

  if (state.feedback.length === 0) {
    feedbackList.innerHTML = '';
    emptyState.style.display = promptCard.style.display === 'none' ? 'flex' : 'none';
    return;
  }

  emptyState.style.display = 'none';
  feedbackList.innerHTML = state.feedback
    .map(
      (fb) => `
    <div class="feedback-card">
      <div class="feedback-header">
        <div class="feedback-car-info">
          <div class="feedback-car-name"><i class="fa-solid fa-car" style="color:var(--primary);margin-right:6px;"></i>${escapeHtml(fb.car?.name || 'Vehicle')}</div>
          <div class="feedback-date">${formatDate(fb.createdAt)}</div>
        </div>
        <div class="rating-stars">${starsHTML(fb.rating)}</div>
      </div>
      <span class="feedback-badge"><i class="fa-solid fa-tag"></i> ${escapeHtml(fb.category)}</span>
      <div class="feedback-comment">"${escapeHtml(fb.comment)}"</div>
      ${fb.managerResponse ? `
        <div class="manager-reply">
          <strong><i class="fa-solid fa-comment-dots"></i> CarEase Response:</strong><br>
          ${escapeHtml(fb.managerResponse)}
        </div>
      ` : ''}
    </div>
  `
    )
    .join('');
}

// Profile View
function renderProfile() {
  if (!state.user) return;
  const completed = state.reservations.filter((r) => r.bookingStatus === 'COMPLETED' || r.status === 'completed').length;

  document.getElementById('profileAvatarBig').textContent = getInitials(state.user.name);
  document.getElementById('profileName').textContent = state.user.name;
  document.getElementById('profileEmail').textContent = state.user.email;
  document.getElementById('profileMemberBadge').innerHTML = `<i class="fa-solid fa-crown"></i> ${escapeHtml(state.user.membership || 'Silver')} Member`;

  document.getElementById('pStatBookings').textContent = state.reservations.length;
  document.getElementById('pStatCompleted').textContent = completed;
  document.getElementById('pStatFeedback').textContent = state.feedback.length;

  document.getElementById('dName').textContent = state.user.name;
  document.getElementById('dEmail').textContent = state.user.email;
  document.getElementById('dPhone').textContent = state.user.phone || '—';
  document.getElementById('dCity').textContent = state.user.city || '—';
  document.getElementById('dAddress').textContent = state.user.address || '—';
  document.getElementById('dLicense').textContent = state.user.licenseNo || '—';
  document.getElementById('dMembership').textContent = state.user.membership || 'Silver';
  document.getElementById('dSince').textContent = state.user.memberSince || '2024';
}

function openEditProfileModal() {
  if (!state.user) return;
  document.getElementById('editProfName').value = state.user.name || '';
  document.getElementById('editProfPhone').value = state.user.phone || '';
  document.getElementById('editProfCity').value = state.user.city || '';
  document.getElementById('editProfLicense').value = state.user.licenseNo || '';
  document.getElementById('editProfAddress').value = state.user.address || '';
  document.getElementById('editProfileModal').classList.add('active');
}

function closeEditProfileModal() {
  document.getElementById('editProfileModal').classList.remove('active');
}

function initEditProfileForm() {
  const editBtn = document.getElementById('editProfileBtn');
  if (editBtn) editBtn.addEventListener('click', openEditProfileModal);

  const form = document.getElementById('editProfileForm');
  if (form) {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await CarEaseAPI.request('/api/auth/me', {
          method: 'PUT',
          body: JSON.stringify({
            name: document.getElementById('editProfName').value.trim(),
            phone: document.getElementById('editProfPhone').value.trim(),
            city: document.getElementById('editProfCity').value.trim(),
            licenseNo: document.getElementById('editProfLicense').value.trim(),
            address: document.getElementById('editProfAddress').value.trim()
          })
        });
        closeEditProfileModal();
        showToast('Profile updated in MongoDB!', 'success');
        await refreshCustomerData();
      } catch (err) {
        showToast(err.message, 'danger');
      }
    });
  }
}

function initModalBackdrops() {
  ['reserveModal', 'cancelModal', 'feedbackModal', 'resDetailModal', 'editProfileModal'].forEach((id) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('click', (e) => {
      if (e.target === el) el.classList.remove('active');
    });
  });
}

function initKeyboardListeners() {
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      ['reserveModal', 'cancelModal', 'feedbackModal', 'resDetailModal', 'editProfileModal'].forEach((id) => {
        document.getElementById(id)?.classList.remove('active');
      });
    }
  });
}

document.addEventListener('DOMContentLoaded', async () => {
  initNavigation();
  initBrowseFilters();
  initReserveForm();
  initStarRating();
  initEditProfileForm();
  initModalBackdrops();
  initKeyboardListeners();

  document.getElementById('btnLogout').addEventListener('click', () => CarEaseAPI.logout());

  CarEaseAPI.initNotificationBell({
    onNewNotification: (notif) => {
      if (notif) showToast(notif.title, 'success');
      refreshCustomerData().catch(() => {});
    }
  });

  try {
    await refreshCustomerData();
    showToast(`Namaste ${state.user?.name?.split(' ')[0] || 'Customer'}! Welcome to CarEase`, 'success');
  } catch (err) {
    showToast(err.message || 'Failed to load customer portal.', 'danger');
  }
});
