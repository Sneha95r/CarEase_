/* ==========================================
   CAREASE CUSTOMER PORTAL — APP ENGINE
   Features: Login | Browse | Reserve | Cancel | Rate & Feedback
   Demo Customer: SATARUPA SARKAR
   ========================================== */

'use strict';

// ─── Demo Customer Data ───────────────────────────────────────
const DEMO_CUSTOMER = {
  id: 'CUST-701',
  name: 'Satarupa Sarkar',
  email: 'satarupa.sarkar@carease.in',
  password: 'customer123',
  phone: '+91 98300 77888',
  licenseNo: 'WB-0120210077888',
  membership: 'Gold',
  memberSince: 'January 2024',
  initials: 'SS'
};

// ─── Initial Seed Data (Shared fleet with manager portal) ─────
const FLEET_DATA = [
  {
    id: 'CAR-101',
    name: 'Tata Nexon EV Empowered+',
    type: 'Luxury EV',
    brand: 'Tata Motors',
    year: 2024,
    licensePlate: 'KA-01-EV-8899',
    seats: 5,
    fuel: 'Electric',
    dailyRate: 3500,
    status: 'available',
    image: 'https://images.unsplash.com/photo-1563720223185-11003d516935?auto=format&fit=crop&w=800&q=80',
    features: ['465km Range', '360° Camera', 'JBL Sound System', 'Sunroof']
  },
  {
    id: 'CAR-102',
    name: 'BMW M340i xDrive',
    type: 'Sedan',
    brand: 'BMW',
    year: 2024,
    licensePlate: 'HR-26-DQ-3333',
    seats: 5,
    fuel: 'Petrol',
    dailyRate: 11500,
    status: 'rented',
    image: 'https://images.unsplash.com/photo-1555215695-3004980ad54e?auto=format&fit=crop&w=800&q=80',
    features: ['387 HP Inline-6', 'xDrive AWD', 'Laserlights', 'Harman Kardon']
  },
  {
    id: 'CAR-103',
    name: 'Mahindra XUV700 AX7L',
    type: 'SUV',
    brand: 'Mahindra',
    year: 2024,
    licensePlate: 'MH-12-PA-5500',
    seats: 7,
    fuel: 'Diesel',
    dailyRate: 4800,
    status: 'available',
    image: 'https://images.unsplash.com/photo-1533473359331-0135ef1b58bf?auto=format&fit=crop&w=800&q=80',
    features: ['ADAS Level 2', 'Panoramic Skyroof', 'AWD', 'Sony 3D Audio']
  },
  {
    id: 'CAR-104',
    name: 'Toyota Fortuner Legender',
    type: 'SUV',
    brand: 'Toyota',
    year: 2023,
    licensePlate: 'DL-01-CC-9999',
    seats: 7,
    fuel: 'Diesel',
    dailyRate: 6500,
    status: 'available',
    image: 'https://images.unsplash.com/photo-1606664515524-ed2f786a0bd6?auto=format&fit=crop&w=800&q=80',
    features: ['4x4 High/Low', 'Ventilated Seats', 'Wireless Charger', 'Rugged Build']
  },
  {
    id: 'CAR-105',
    name: 'Hyundai Creta SX(O)',
    type: 'SUV',
    brand: 'Hyundai',
    year: 2024,
    licensePlate: 'TN-09-AX-6300',
    seats: 5,
    fuel: 'Petrol',
    dailyRate: 2800,
    status: 'maintenance',
    image: 'https://images.unsplash.com/photo-1549399542-7e3f8b79c341?auto=format&fit=crop&w=800&q=80',
    features: ['Bose Premium Audio', 'Connected Car Tech', 'Panoramic Sunroof']
  },
  {
    id: 'CAR-106',
    name: 'Mercedes-Benz GLA 220d',
    type: 'Luxury SUV',
    brand: 'Mercedes-Benz',
    year: 2024,
    licensePlate: 'MH-02-EE-7777',
    seats: 5,
    fuel: 'Diesel',
    dailyRate: 9500,
    status: 'available',
    image: 'https://images.unsplash.com/photo-1618843479313-40f8afb4b4d8?auto=format&fit=crop&w=800&q=80',
    features: ['MBUX Infotainment', '4MATIC AWD', 'Ambient Lighting', 'Active Brake Assist']
  }
];

// ─── App State Store ──────────────────────────────────────────
const STORE_KEY = 'carease_customer_v1';

class CustomerStore {
  constructor() {
    this._load();
  }

  _load() {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) {
      try { this.state = JSON.parse(raw); }
      catch { this._reset(); }
    } else {
      this._reset();
    }
  }

  _reset() {
    this.state = {
      reservations: [],
      feedback: [],
      nextResId: 9001,
      nextFbId: 5001
    };
    this._save();
  }

  _save() {
    localStorage.setItem(STORE_KEY, JSON.stringify(this.state));
  }

  getReservations()    { return this.state.reservations; }
  getFeedback()        { return this.state.feedback; }

  addReservation(res) {
    const id = 'RES-' + this.state.nextResId++;
    const newRes = { id, ...res };
    this.state.reservations.unshift(newRes);
    this._save();
    return newRes;
  }

  cancelReservation(id, reason) {
    const idx = this.state.reservations.findIndex(r => r.id === id);
    if (idx === -1) return false;
    this.state.reservations[idx].status = 'cancelled';
    this.state.reservations[idx].cancelReason = reason;
    this.state.reservations[idx].cancelledAt = new Date().toISOString();
    this._save();
    return true;
  }

  addFeedback(fb) {
    const id = 'FBK-' + this.state.nextFbId++;
    const newFb = { id, ...fb };
    this.state.feedback.unshift(newFb);
    // Mark reservation as reviewed
    const resIdx = this.state.reservations.findIndex(r => r.id === fb.reservationId);
    if (resIdx !== -1) this.state.reservations[resIdx].reviewed = true;
    this._save();
    return newFb;
  }

  hasReviewed(resId) {
    return this.state.feedback.some(f => f.reservationId === resId);
  }
}

const store = new CustomerStore();

// ─── Utility: Format INR ─────────────────────────────────────
function formatINR(amount) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency', currency: 'INR', maximumFractionDigits: 0
  }).format(amount);
}

// ─── Utility: Format Date ────────────────────────────────────
function formatDate(dateStr) {
  if (!dateStr) return '—';
  return new Date(dateStr).toLocaleDateString('en-IN', {
    day: '2-digit', month: 'short', year: 'numeric'
  });
}

// ─── Utility: Days Between ───────────────────────────────────
function daysBetween(start, end) {
  const s = new Date(start), e = new Date(end);
  const diff = Math.ceil((e - s) / (1000 * 60 * 60 * 24));
  return diff > 0 ? diff : 0;
}

// ─── Utility: Star HTML ──────────────────────────────────────
function starsHTML(rating, max = 5) {
  let html = '';
  for (let i = 1; i <= max; i++) {
    html += i <= rating
      ? '<i class="fa-solid fa-star star-filled"></i>'
      : '<i class="fa-regular fa-star star-empty"></i>';
  }
  return html;
}

// ─── Toast ───────────────────────────────────────────────────
function showToast(message, type = 'success') {
  const container = document.getElementById('toastContainer');
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;

  const icons = { success: 'fa-circle-check', danger: 'fa-circle-exclamation', warning: 'fa-triangle-exclamation' };
  const icon = icons[type] || 'fa-circle-check';

  toast.innerHTML = `
    <i class="fa-solid ${icon}" style="font-size:1.15rem;"></i>
    <div><div style="font-weight:700;font-size:0.9rem;">${message}</div></div>
  `;

  container.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateX(40px)';
    setTimeout(() => toast.remove(), 350);
  }, 3500);
}

// ─── Navigation ──────────────────────────────────────────────
const PAGE_TITLES = {
  'browse':           { title: 'Browse Cars', sub: 'Find and reserve your perfect ride across India' },
  'my-reservations':  { title: 'My Reservations', sub: 'View, manage and track your bookings' },
  'feedback':         { title: 'My Feedback & Ratings', sub: 'Your reviews and trip experience' },
  'profile':          { title: 'My Profile', sub: 'Your account, membership and details' }
};

function switchView(view) {
  document.querySelectorAll('.view-section').forEach(s => s.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));

  const section = document.getElementById(view + 'View');
  if (section) section.classList.add('active');

  const navEl = document.getElementById('nav' + view.split('-').map(w => w[0].toUpperCase() + w.slice(1)).join(''));
  if (navEl) navEl.classList.add('active');

  const info = PAGE_TITLES[view];
  if (info) {
    document.getElementById('pageTitle').textContent = info.title;
    document.getElementById('pageSubtitle').textContent = info.sub;
  }

  // Render views on demand
  if (view === 'my-reservations') renderReservations('all');
  if (view === 'feedback') renderFeedbackSection();
  if (view === 'profile') renderProfile();
}

function initNavigation() {
  document.querySelectorAll('.nav-item').forEach(item => {
    item.addEventListener('click', () => {
      const view = item.getAttribute('data-view');
      if (view) switchView(view);
    });
  });
}

// ─── Authentication removed — portal loads directly ──────────
function initAuth() {
  // No login required. Boot straight into the app.
  onLoginSuccess();
}


function onLoginSuccess() {
  document.getElementById('sidebarUserName').textContent = DEMO_CUSTOMER.name;
  document.getElementById('sidebarAvatar').textContent = DEMO_CUSTOMER.initials;
  renderBrowse();
  updateResBadge();
  showToast(`Namaste ${DEMO_CUSTOMER.name.split(' ')[0]}! Welcome to CarEase 🚗`, 'success');
}

// ─── BROWSE VIEW ─────────────────────────────────────────────
let currentFilters = { search: '', type: 'all', fuel: 'all', price: 'all' };

function renderBrowse() {
  const grid = document.getElementById('carsGrid');
  const emptyState = document.getElementById('carsEmptyState');
  const countLabel = document.getElementById('carsCountLabel');

  let cars = FLEET_DATA.filter(car => {
    // Only show available (for browsing)
    const searchTerm = currentFilters.search.toLowerCase();
    const matchSearch = !searchTerm ||
      car.name.toLowerCase().includes(searchTerm) ||
      car.brand.toLowerCase().includes(searchTerm) ||
      car.type.toLowerCase().includes(searchTerm);

    const matchType  = currentFilters.type === 'all'  || car.type === currentFilters.type;
    const matchFuel  = currentFilters.fuel === 'all'  || car.fuel === currentFilters.fuel;

    let matchPrice = true;
    if (currentFilters.price !== 'all') {
      const [min, max] = currentFilters.price.split('-').map(Number);
      matchPrice = car.dailyRate >= min && car.dailyRate <= max;
    }

    return matchSearch && matchType && matchFuel && matchPrice;
  });

  // Hero available count
  const availCount = FLEET_DATA.filter(c => c.status === 'available').length;
  document.getElementById('heroAvailCount').textContent = availCount;

  countLabel.textContent = `${cars.length} car${cars.length !== 1 ? 's' : ''} found`;

  if (cars.length === 0) {
    grid.innerHTML = '';
    emptyState.style.display = 'flex';
  } else {
    emptyState.style.display = 'none';
    grid.innerHTML = cars.map(car => renderCarCard(car)).join('');
  }
}

function renderCarCard(car) {
  const isAvailable = car.status === 'available';
  const statusLabel = { available: 'Available', rented: 'Rented', maintenance: 'In Service' };

  return `
    <div class="car-card" id="carcard-${car.id}">
      <div class="car-image-container">
        <img src="${car.image}" alt="${car.name}" class="car-image" loading="lazy" onerror="this.src='https://images.unsplash.com/photo-1494976388531-d1058494cdd8?w=800&q=80'">
        <div class="car-type-badge">${car.type}</div>
        <div class="car-status-badge">
          <span class="status-badge ${car.status}">${statusLabel[car.status] || car.status}</span>
        </div>
      </div>
      <div class="car-card-body">
        <div class="car-title">${car.name}</div>
        <div class="car-subtitle">${car.brand} · ${car.year} · ${car.licensePlate}</div>
        <div class="car-specs">
          <div class="car-spec-item"><i class="fa-solid fa-users"></i> ${car.seats} Seats</div>
          <div class="car-spec-item"><i class="fa-solid fa-gas-pump"></i> ${car.fuel}</div>
        </div>
        <div class="car-features">
          ${car.features.slice(0, 3).map(f => `<span class="feature-tag">${f}</span>`).join('')}
        </div>
        <div class="car-card-footer">
          <div class="car-price">${formatINR(car.dailyRate)}<span>/day</span></div>
          ${isAvailable
            ? `<button class="btn btn-primary btn-sm" id="reserveBtn-${car.id}" onclick="openReserveModal('${car.id}')">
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
    carSearch.value = ''; typeFilter.value = 'all';
    fuelFilter.value = 'all'; priceFilter.value = 'all';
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

// ─── RESERVE MODAL ────────────────────────────────────────────
let currentReserveCar = null;

function openReserveModal(carId) {
  currentReserveCar = FLEET_DATA.find(c => c.id === carId);
  if (!currentReserveCar) return;

  // Car summary
  document.getElementById('reserveCarSummary').innerHTML = `
    <img src="${currentReserveCar.image}" class="reserve-car-thumb" alt="${currentReserveCar.name}" onerror="this.src='https://images.unsplash.com/photo-1494976388531-d1058494cdd8?w=400'">
    <div>
      <div class="reserve-car-name">${currentReserveCar.name}</div>
      <div class="reserve-car-type">${currentReserveCar.type} · ${currentReserveCar.fuel} · ${currentReserveCar.seats} Seats</div>
      <div class="reserve-car-rate">${formatINR(currentReserveCar.dailyRate)}/day</div>
    </div>
  `;

  // Reset form
  document.getElementById('reserveForm').reset();
  document.getElementById('priceCalcBox').style.display = 'none';
  document.getElementById('pcDriverRow').style.display = 'none';

  // Set min date to today
  const today = new Date().toISOString().split('T')[0];
  document.getElementById('resStartDate').min = today;
  document.getElementById('resEndDate').min = today;

  document.getElementById('reserveModal').classList.add('active');
}

function closeReserveModal() {
  document.getElementById('reserveModal').classList.remove('active');
  currentReserveCar = null;
}

function initReserveForm() {
  const startDate = document.getElementById('resStartDate');
  const endDate   = document.getElementById('resEndDate');
  const driverSel = document.getElementById('resDriver');
  const form      = document.getElementById('reserveForm');

  const recalc = () => {
    const s = startDate.value, e = endDate.value;
    if (!s || !e || !currentReserveCar) return;

    const days = daysBetween(s, e);
    if (days <= 0) {
      document.getElementById('priceCalcBox').style.display = 'none';
      return;
    }

    const driverCharge = driverSel.value === 'Assigned Driver' ? 500 : 0;
    const total = (currentReserveCar.dailyRate + driverCharge) * days;

    document.getElementById('pcDailyRate').textContent = formatINR(currentReserveCar.dailyRate);
    document.getElementById('pcDays').textContent = `${days} day${days !== 1 ? 's' : ''}`;

    if (driverCharge > 0) {
      document.getElementById('pcDriverRow').style.display = 'flex';
      document.getElementById('pcDriverCharge').textContent = `${formatINR(driverCharge)} × ${days} days`;
    } else {
      document.getElementById('pcDriverRow').style.display = 'none';
    }

    document.getElementById('pcTotal').textContent = formatINR(total);
    document.getElementById('priceCalcBox').style.display = 'block';

    // Ensure end is after start
    endDate.min = s;
  };

  startDate.addEventListener('change', recalc);
  endDate.addEventListener('change', recalc);
  driverSel.addEventListener('change', recalc);

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const s = startDate.value, en = endDate.value;
    const days = daysBetween(s, en);
    if (days <= 0) { showToast('Drop-off date must be after pick-up date.', 'danger'); return; }
    if (!document.getElementById('resPickupLoc').value.trim()) {
      showToast('Please enter a pick-up location.', 'danger');
      return;
    }

    const driverOpt  = driverSel.value;
    const driverCharge = driverOpt === 'Assigned Driver' ? 500 : 0;
    const totalPrice = (currentReserveCar.dailyRate + driverCharge) * days;

    const newRes = store.addReservation({
      customerName:  DEMO_CUSTOMER.name,
      customerEmail: DEMO_CUSTOMER.email,
      carId:         currentReserveCar.id,
      carName:       currentReserveCar.name,
      carImage:      currentReserveCar.image,
      carType:       currentReserveCar.type,
      startDate:     s,
      endDate:       en,
      days,
      totalPrice,
      dailyRate:     currentReserveCar.dailyRate,
      driverOption:  driverOpt,
      pickupLoc:     document.getElementById('resPickupLoc').value.trim(),
      notes:         document.getElementById('resNotes').value.trim(),
      status:        'pending',
      paymentStatus: 'Advance Pending',
      bookedAt:      new Date().toISOString()
    });

    closeReserveModal();
    updateResBadge();
    showToast(`✓ Reservation ${newRes.id} placed! Awaiting confirmation.`, 'success');
    switchView('my-reservations');
  });
}

// ─── RESERVATIONS VIEW ────────────────────────────────────────
let currentResTab = 'all';

function filterMyReservations(tab, btn) {
  currentResTab = tab;
  document.querySelectorAll('#resTabs .tab-btn').forEach(b => b.classList.remove('active'));
  if (btn) btn.classList.add('active');
  renderReservations(tab);
}

function renderReservations(tab = 'all') {
  const list = document.getElementById('reservationsList');
  const empty = document.getElementById('resEmptyState');
  let reservations = store.getReservations();

  if (tab !== 'all') {
    reservations = reservations.filter(r => r.status === tab);
  }

  if (reservations.length === 0) {
    list.innerHTML = '';
    empty.style.display = 'flex';
    return;
  }

  empty.style.display = 'none';
  list.innerHTML = reservations.map(res => renderResCard(res)).join('');
}

function renderResCard(res) {
  const canCancel = ['pending', 'approved'].includes(res.status);
  const canRate   = res.status === 'completed' && !store.hasReviewed(res.id);
  const hasRated  = res.status === 'completed' && store.hasReviewed(res.id);

  const statusLabels = {
    pending: 'Pending Approval', approved: 'Confirmed',
    'in-progress': 'Active', completed: 'Completed', cancelled: 'Cancelled'
  };

  return `
    <div class="res-card" id="rescard-${res.id}">
      <img src="${res.carImage}" class="res-car-thumb" alt="${res.carName}" onerror="this.src='https://images.unsplash.com/photo-1494976388531-d1058494cdd8?w=400'">
      <div class="res-info">
        <div class="res-id">${res.id}</div>
        <div class="res-car-name">${res.carName}</div>
        <div class="res-meta">
          <div class="res-meta-item"><i class="fa-solid fa-calendar"></i> ${formatDate(res.startDate)} → ${formatDate(res.endDate)}</div>
          <div class="res-meta-item"><i class="fa-solid fa-moon"></i> ${res.days} night${res.days !== 1 ? 's' : ''}</div>
          <div class="res-meta-item"><i class="fa-solid fa-location-dot"></i> ${res.pickupLoc || '—'}</div>
          <div class="res-meta-item"><i class="fa-solid fa-steering-wheel"></i> ${res.driverOption}</div>
        </div>
        <div style="margin-top:6px;">
          <span class="status-badge ${res.status}">${statusLabels[res.status] || res.status}</span>
          ${res.status === 'pending' ? '<span style="font-size:0.75rem;color:var(--text-dark);margin-left:8px;">Under review by manager</span>' : ''}
          ${hasRated ? '<span style="font-size:0.75rem;color:var(--primary);margin-left:8px;"><i class="fa-solid fa-check"></i> Reviewed</span>' : ''}
        </div>
      </div>
      <div class="res-actions">
        <div class="res-price">${formatINR(res.totalPrice)}</div>
        <button class="btn btn-secondary btn-sm" onclick="openResDetail('${res.id}')">
          <i class="fa-solid fa-eye"></i> Details
        </button>
        ${canCancel ? `<button class="btn btn-danger btn-sm" onclick="openCancelModal('${res.id}')">
          <i class="fa-solid fa-ban"></i> Cancel
        </button>` : ''}
        ${canRate ? `<button class="btn btn-warning btn-sm" onclick="openFeedbackModal('${res.id}')">
          <i class="fa-solid fa-star"></i> Rate Trip
        </button>` : ''}
      </div>
    </div>
  `;
}

function updateResBadge() {
  const count = store.getReservations().filter(r => !['cancelled', 'completed'].includes(r.status)).length;
  document.getElementById('sidebarResBadge').textContent = count;
}

// ─── RESERVATION DETAIL MODAL ─────────────────────────────────
function openResDetail(resId) {
  const res = store.getReservations().find(r => r.id === resId);
  if (!res) return;

  const statusLabels = {
    pending: 'Pending Approval', approved: 'Confirmed',
    'in-progress': 'Active', completed: 'Completed', cancelled: 'Cancelled'
  };

  const car = FLEET_DATA.find(c => c.id === res.carId);

  document.getElementById('resDetailContent').innerHTML = `
    <div style="display:flex;gap:14px;align-items:center;margin-bottom:22px;background:rgba(20,184,166,0.06);border:1px solid rgba(20,184,166,0.18);border-radius:14px;padding:16px;">
      <img src="${res.carImage}" style="width:100px;height:70px;object-fit:cover;border-radius:8px;" onerror="this.src='https://images.unsplash.com/photo-1494976388531-d1058494cdd8?w=400'">
      <div>
        <div style="font-size:0.75rem;font-weight:700;color:var(--text-dark);text-transform:uppercase;letter-spacing:0.5px;">${res.id}</div>
        <div style="font-size:1.05rem;font-weight:800;margin:4px 0;">${res.carName}</div>
        <div style="font-size:0.82rem;color:var(--text-muted);">${res.carType}</div>
        <span class="status-badge ${res.status}" style="margin-top:6px;">${statusLabels[res.status] || res.status}</span>
      </div>
    </div>
    <div class="res-detail-grid">
      <div class="res-detail-item"><div class="res-detail-label">Pick-Up Date</div><div class="res-detail-val">${formatDate(res.startDate)}</div></div>
      <div class="res-detail-item"><div class="res-detail-label">Drop-Off Date</div><div class="res-detail-val">${formatDate(res.endDate)}</div></div>
      <div class="res-detail-item"><div class="res-detail-label">Duration</div><div class="res-detail-val">${res.days} day${res.days !== 1 ? 's' : ''}</div></div>
      <div class="res-detail-item"><div class="res-detail-label">Daily Rate</div><div class="res-detail-val">${formatINR(res.dailyRate)}</div></div>
      <div class="res-detail-item"><div class="res-detail-label">Driver</div><div class="res-detail-val">${res.driverOption}</div></div>
      <div class="res-detail-item"><div class="res-detail-label">Payment</div><div class="res-detail-val">${res.paymentStatus}</div></div>
      <div class="res-detail-item"><div class="res-detail-label">Pick-Up Location</div><div class="res-detail-val">${res.pickupLoc || '—'}</div></div>
      <div class="res-detail-item"><div class="res-detail-label">Booked On</div><div class="res-detail-val">${formatDate(res.bookedAt?.split('T')[0])}</div></div>
    </div>
    ${res.notes ? `<div style="background:rgba(255,255,255,0.03);border:1px solid var(--border-color);border-radius:10px;padding:14px;margin-top:4px;">
      <div style="font-size:0.73rem;font-weight:700;color:var(--text-dark);text-transform:uppercase;margin-bottom:6px;">Special Requests</div>
      <div style="font-size:0.88rem;color:var(--text-muted);">${res.notes}</div>
    </div>` : ''}
    <div style="display:flex;justify-content:space-between;align-items:center;margin-top:18px;padding-top:16px;border-top:1px solid var(--border-color);">
      <span style="font-size:0.88rem;color:var(--text-muted);">Estimated Total</span>
      <span style="font-size:1.4rem;font-weight:800;color:var(--primary);">${formatINR(res.totalPrice)}</span>
    </div>
    ${res.cancelReason ? `<div style="margin-top:12px;padding:12px;background:var(--accent-rose-light);border:1px solid rgba(239,68,68,0.3);border-radius:10px;font-size:0.85rem;color:var(--text-main);">
      <strong>Cancellation Reason:</strong> ${res.cancelReason}
    </div>` : ''}
  `;

  document.getElementById('resDetailModal').classList.add('active');
}

function closeResDetailModal() {
  document.getElementById('resDetailModal').classList.remove('active');
}

// ─── CANCEL MODAL ─────────────────────────────────────────────
function openCancelModal(resId) {
  const res = store.getReservations().find(r => r.id === resId);
  if (!res) return;
  document.getElementById('cancelResId').value = resId;
  document.getElementById('cancelWarningText').innerHTML =
    `You are about to cancel your reservation <strong>${resId}</strong> for <strong>${res.carName}</strong> (${formatDate(res.startDate)} – ${formatDate(res.endDate)}). This action cannot be undone.`;
  document.getElementById('cancelModal').classList.add('active');
}

function closeCancelModal() {
  document.getElementById('cancelModal').classList.remove('active');
}

function confirmCancelReservation() {
  const resId = document.getElementById('cancelResId').value;
  const reason = document.getElementById('cancelReason').value;
  if (!resId) return;

  const ok = store.cancelReservation(resId, reason);
  closeCancelModal();

  if (ok) {
    showToast(`Reservation ${resId} has been cancelled.`, 'warning');
    updateResBadge();
    renderReservations(currentResTab);
  } else {
    showToast('Could not cancel reservation. Please try again.', 'danger');
  }
}

// ─── FEEDBACK MODAL ───────────────────────────────────────────
let selectedRatingValue = 0;

function openFeedbackModal(resId) {
  const res = store.getReservations().find(r => r.id === resId);
  if (!res) return;

  document.getElementById('feedbackResId').value = resId;
  document.getElementById('feedbackCarSummary').innerHTML = `
    <img src="${res.carImage}" class="feedback-car-thumb" alt="${res.carName}" onerror="this.src='https://images.unsplash.com/photo-1494976388531-d1058494cdd8?w=400'">
    <div>
      <div style="font-size:0.95rem;font-weight:800;">${res.carName}</div>
      <div style="font-size:0.78rem;color:var(--text-muted);">${res.id} · ${formatDate(res.startDate)} – ${formatDate(res.endDate)}</div>
    </div>
  `;

  // Reset stars
  selectedRatingValue = 0;
  document.getElementById('selectedRating').value = '0';
  document.querySelectorAll('.star-btn').forEach(s => s.classList.remove('selected', 'lit'));
  document.getElementById('ratingLabelText').textContent = 'Click a star to rate';

  // Reset fields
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

  stars.forEach(star => {
    const val = parseInt(star.getAttribute('data-val'));

    star.addEventListener('mouseenter', () => {
      stars.forEach(s => {
        const sv = parseInt(s.getAttribute('data-val'));
        s.classList.toggle('lit', sv <= val);
      });
      document.getElementById('ratingLabelText').textContent = labels[val];
    });

    star.addEventListener('mouseleave', () => {
      stars.forEach(s => {
        const sv = parseInt(s.getAttribute('data-val'));
        s.classList.remove('lit');
        s.classList.toggle('selected', sv <= selectedRatingValue);
      });
      document.getElementById('ratingLabelText').textContent =
        selectedRatingValue > 0 ? labels[selectedRatingValue] : 'Click a star to rate';
    });

    star.addEventListener('click', () => {
      selectedRatingValue = val;
      document.getElementById('selectedRating').value = String(val);
      stars.forEach(s => {
        const sv = parseInt(s.getAttribute('data-val'));
        s.classList.toggle('selected', sv <= val);
      });
      document.getElementById('ratingLabelText').textContent = labels[val];
    });
  });
}

function submitFeedback() {
  const rating = parseInt(document.getElementById('selectedRating').value);
  if (rating < 1) { showToast('Please select a star rating before submitting.', 'danger'); return; }

  const comment  = document.getElementById('feedbackComment').value.trim();
  const category = document.getElementById('feedbackCategory').value;
  const resId    = document.getElementById('feedbackResId').value;

  const res = store.getReservations().find(r => r.id === resId);
  if (!res) return;

  store.addFeedback({
    reservationId: resId,
    carName:  res.carName,
    carImage: res.carImage,
    carId:    res.carId,
    rating,
    comment:  comment || 'Great experience overall!',
    category,
    date:     new Date().toISOString().split('T')[0],
    managerResponse: ''
  });

  closeFeedbackModal();
  showToast('Thank you for your feedback! 🌟', 'success');
  renderReservations(currentResTab);
  renderFeedbackSection();
}

// ─── FEEDBACK VIEW ────────────────────────────────────────────
function renderFeedbackSection() {
  const feedbackList = document.getElementById('myFeedbackList');
  const emptyState = document.getElementById('feedbackEmptyState');
  const promptCard = document.getElementById('feedbackPromptCard');
  const openRateBtn = document.getElementById('openRateCompletedBtn');

  const feedbacks = store.getFeedback();

  // Check if there are completed but unreviewed reservations
  const unreviewed = store.getReservations().filter(
    r => r.status === 'completed' && !store.hasReviewed(r.id)
  );

  promptCard.style.display = unreviewed.length > 0 ? 'block' : 'none';

  if (openRateBtn) {
    openRateBtn.onclick = () => {
      if (unreviewed.length > 0) openFeedbackModal(unreviewed[0].id);
    };
  }

  if (feedbacks.length === 0) {
    feedbackList.innerHTML = '';
    emptyState.style.display = promptCard.style.display === 'none' ? 'flex' : 'none';
    return;
  }

  emptyState.style.display = 'none';
  feedbackList.innerHTML = feedbacks.map(fb => `
    <div class="feedback-card">
      <div class="feedback-header">
        <div class="feedback-car-info">
          <div class="feedback-car-name"><i class="fa-solid fa-car" style="color:var(--primary);margin-right:6px;"></i>${fb.carName}</div>
          <div class="feedback-date">${formatDate(fb.date)}</div>
        </div>
        <div class="rating-stars">${starsHTML(fb.rating)}</div>
      </div>
      <span class="feedback-badge"><i class="fa-solid fa-tag"></i> ${fb.category}</span>
      <div class="feedback-comment">"${fb.comment}"</div>
      ${fb.managerResponse ? `
        <div class="manager-reply">
          <strong><i class="fa-solid fa-comment-dots"></i> CarEase Response:</strong><br>
          ${fb.managerResponse}
        </div>
      ` : ''}
    </div>
  `).join('');
}

// ─── PROFILE VIEW ─────────────────────────────────────────────
function renderProfile() {
  const reservations = store.getReservations();
  const feedbacks    = store.getFeedback();
  const completed    = reservations.filter(r => r.status === 'completed').length;

  document.getElementById('profileAvatarBig').textContent = DEMO_CUSTOMER.initials;
  document.getElementById('profileName').textContent = DEMO_CUSTOMER.name;
  document.getElementById('profileEmail').textContent = DEMO_CUSTOMER.email;
  document.getElementById('profileMemberBadge').innerHTML = `<i class="fa-solid fa-crown"></i> ${DEMO_CUSTOMER.membership} Member`;

  document.getElementById('pStatBookings').textContent  = reservations.length;
  document.getElementById('pStatCompleted').textContent = completed;
  document.getElementById('pStatFeedback').textContent  = feedbacks.length;

  document.getElementById('dName').textContent      = DEMO_CUSTOMER.name;
  document.getElementById('dEmail').textContent     = DEMO_CUSTOMER.email;
  document.getElementById('dPhone').textContent     = DEMO_CUSTOMER.phone;
  document.getElementById('dLicense').textContent   = DEMO_CUSTOMER.licenseNo;
  document.getElementById('dMembership').textContent = DEMO_CUSTOMER.membership;
  document.getElementById('dSince').textContent     = DEMO_CUSTOMER.memberSince;
}

// ─── DEMO: Add sample completed reservation for testing ───────
function seedDemoReservationsIfNeeded() {
  const existing = store.getReservations();
  if (existing.length > 0) return; // already has data

  // Add a completed reservation so user can test Rating feature
  store.addReservation({
    customerName:  DEMO_CUSTOMER.name,
    customerEmail: DEMO_CUSTOMER.email,
    carId:   'CAR-104',
    carName: 'Toyota Fortuner Legender',
    carImage:'https://images.unsplash.com/photo-1606664515524-ed2f786a0bd6?auto=format&fit=crop&w=800&q=80',
    carType: 'SUV',
    startDate: '2026-09-10',
    endDate:   '2026-09-14',
    days: 4,
    totalPrice: 26000,
    dailyRate: 6500,
    driverOption: 'Self-Drive',
    pickupLoc: 'New Town, Kolkata',
    notes: '',
    status: 'completed',
    paymentStatus: 'Paid',
    bookedAt: '2026-09-08T09:30:00.000Z'
  });

  // Add an active/approved one
  store.addReservation({
    customerName:  DEMO_CUSTOMER.name,
    customerEmail: DEMO_CUSTOMER.email,
    carId:   'CAR-103',
    carName: 'Mahindra XUV700 AX7L',
    carImage:'https://images.unsplash.com/photo-1533473359331-0135ef1b58bf?auto=format&fit=crop&w=800&q=80',
    carType: 'SUV',
    startDate: '2026-09-24',
    endDate:   '2026-09-28',
    days: 4,
    totalPrice: 19200,
    dailyRate: 4800,
    driverOption: 'Assigned Driver',
    pickupLoc: 'Salt Lake City, Kolkata',
    notes: 'Preferred early morning handover.',
    status: 'approved',
    paymentStatus: 'Advance Paid',
    bookedAt: '2026-09-20T11:00:00.000Z'
  });
}

// ─── Modal Backdrop Click ─────────────────────────────────────
function initModalBackdrops() {
  ['reserveModal', 'cancelModal', 'feedbackModal', 'resDetailModal'].forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('click', (e) => {
      if (e.target === el) el.classList.remove('active');
    });
  });
}

// ─── Keyboard Accessibility ───────────────────────────────────
function initKeyboardListeners() {
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      ['reserveModal', 'cancelModal', 'feedbackModal', 'resDetailModal'].forEach(id => {
        document.getElementById(id)?.classList.remove('active');
      });
    }
  });
}

// ─── App Init ─────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  seedDemoReservationsIfNeeded();
  initAuth();
  initNavigation();
  initBrowseFilters();
  initReserveForm();
  initStarRating();
  initModalBackdrops();
  initKeyboardListeners();
  renderBrowse();
  updateResBadge();
});
