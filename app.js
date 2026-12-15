/* ==========================================
   CAREASE DRIVER PORTAL - APP LOGIC
   ========================================== */

const INITIAL_DATA = {
  driver: {
    id: 'DRV-SB',
    name: 'Soham Bandyopadhyay',
    email: 'soham.b@carease.in',
    phone: '+91 98765 43210',
    assignedCarId: 'CAR-102',
    rating: 4.9,
    status: 'on-trip'
  },
  car: {
    id: 'CAR-102',
    name: 'BMW M340i xDrive',
    type: 'Sedan',
    brand: 'BMW',
    year: 2024,
    licensePlate: 'HR-26-DQ-3333',
    seats: 5,
    fuel: 'Petrol',
    mileage: '11 km/L',
    status: 'rented',
    image: 'https://images.unsplash.com/photo-1555215695-3004980ad54e?auto=format&fit=crop&w=800&q=80',
    features: ['387 HP Inline-6', 'xDrive AWD', 'Laserlights', 'Harman Kardon']
  },
  bookings: [
    {
      id: 'RES-8041',
      customerName: 'Rajesh Kumar',
      customerEmail: 'rajesh.k@gmail.com',
      customerPhone: '+91 98200 12345',
      pickupLocation: 'Mumbai International Airport (T2)',
      dropLocation: 'Taj Mahal Palace, Colaba',
      startDate: '2026-09-20',
      endDate: '2026-09-25',
      driverAllowance: 3000,
      status: 'In Progress'
    },
    {
      id: 'RES-8045',
      customerName: 'Ananya Sharma',
      customerEmail: 'ananya.s@tech.in',
      customerPhone: '+91 98765 43210',
      pickupLocation: 'Bandra West, Mumbai',
      dropLocation: 'Pune City Centre',
      startDate: '2026-10-05',
      endDate: '2026-10-08',
      driverAllowance: 1800,
      status: 'Upcoming'
    }
  ]
};

class AppStore {
  constructor() {
    this.initStore();
  }

  initStore() {
    const localData = localStorage.getItem('carease_driver_state');
    if (localData) {
      try {
        this.state = JSON.parse(localData);
      } catch (e) {
        this.state = INITIAL_DATA;
        this.save();
      }
    } else {
      this.state = INITIAL_DATA;
      this.save();
    }
  }

  save() {
    localStorage.setItem('carease_driver_state', JSON.stringify(this.state));
  }

  get(key) {
    return this.state[key];
  }

  set(key, data) {
    this.state[key] = data;
    this.save();
  }
}

const store = new AppStore();

function formatINR(amount) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0
  }).format(amount || 0);
}

function initNavigation() {
  const navItems = document.querySelectorAll('.nav-item');
  const viewSections = document.querySelectorAll('.view-section');
  const pageTitle = document.getElementById('pageTitle');
  const pageSubtitle = document.getElementById('pageSubtitle');

  const titles = {
    'dashboard': { title: 'Current Trip', sub: 'Manage your active booking and update status' },
    'bookings': { title: 'Assigned Bookings', sub: 'Review your upcoming and completed trips' },
    'car': { title: 'My Vehicle', sub: 'View details and specifications of your assigned car' },
    'customer': { title: 'Customer Details', sub: 'Information about the customer for the current trip' }
  };

  navItems.forEach(item => {
    item.addEventListener('click', () => {
      const targetView = item.getAttribute('data-view');
      if (!targetView) return;

      navItems.forEach(i => i.classList.remove('active'));
      item.classList.add('active');

      viewSections.forEach(sec => {
        if (sec.id === targetView + 'View') {
          sec.classList.add('active');
        } else {
          sec.classList.remove('active');
        }
      });

      if (titles[targetView]) {
        pageTitle.textContent = titles[targetView].title;
        pageSubtitle.textContent = titles[targetView].sub;
      }
    });
  });
}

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
      <div style="font-weight: 700; font-size: 0.9rem;">${message}</div>
    </div>
  `;

  container.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateX(40px)';
    setTimeout(() => toast.remove(), 300);
  }, 3500);
}

function getActiveBooking() {
  const bookings = store.get('bookings');
  return bookings.find(b => b.status !== 'Completed' && b.status !== 'Upcoming') || bookings[0];
}

function renderDashboard() {
  const activeBooking = getActiveBooking();
  
  if (activeBooking) {
    document.getElementById('activeBookingTag').textContent = '#' + activeBooking.id;
    document.getElementById('activeBookingDetails').innerHTML = `
      <div style="display: flex; justify-content: space-between; border-bottom: 1px solid var(--border-color); padding-bottom: 10px;">
        <span style="color: var(--text-muted);">Customer:</span>
        <strong style="color: var(--text-light);">${activeBooking.customerName}</strong>
      </div>
      <div style="display: flex; justify-content: space-between; border-bottom: 1px solid var(--border-color); padding-bottom: 10px;">
        <span style="color: var(--text-muted);">Pickup:</span>
        <strong style="color: var(--text-light); text-align: right;">${activeBooking.pickupLocation}</strong>
      </div>
      <div style="display: flex; justify-content: space-between; border-bottom: 1px solid var(--border-color); padding-bottom: 10px;">
        <span style="color: var(--text-muted);">Drop:</span>
        <strong style="color: var(--text-light); text-align: right;">${activeBooking.dropLocation}</strong>
      </div>
      <div style="display: flex; justify-content: space-between;">
        <span style="color: var(--text-muted);">Dates:</span>
        <strong style="color: var(--text-light);">${activeBooking.startDate} to ${activeBooking.endDate}</strong>
      </div>
    `;

    document.getElementById('kpiTripStatus').textContent = activeBooking.status;
    document.getElementById('kpiTripStatusLabel').textContent = activeBooking.status === 'Completed' ? 'Done' : 'Active';
    document.getElementById('kpiDriverFee').textContent = formatINR(activeBooking.driverAllowance);
    
    // Reset button styles
    const btns = ['Pending', 'En Route', 'Arrived', 'In Progress', 'Completed'];
    btns.forEach(status => {
      const btnId = 'btnStatus' + status.replace(/\s+/g, '');
      const btn = document.getElementById(btnId);
      if (btn) {
        if (status === activeBooking.status) {
          btn.className = 'btn btn-primary btn-block'; // Active state
        } else {
          btn.className = 'btn btn-secondary btn-block';
        }
      }
    });

  } else {
    document.getElementById('activeBookingDetails').innerHTML = `<p style="color: var(--text-muted);">No active booking at the moment.</p>`;
    document.getElementById('kpiTripStatus').textContent = 'Off Duty';
  }
}

window.updateStatus = function(newStatus) {
  const bookings = store.get('bookings');
  const activeBooking = getActiveBooking();
  
  if (activeBooking) {
    activeBooking.status = newStatus;
    store.set('bookings', bookings);
    showToast(`Trip status updated to: ${newStatus}`, 'success');
    renderAllViews();
  }
};

function renderBookings() {
  const bookings = store.get('bookings');
  const tbody = document.getElementById('assignedBookingsBody');
  const filter = document.getElementById('resStatusFilter').value.toLowerCase();
  const search = document.getElementById('resSearch').value.toLowerCase();
  
  tbody.innerHTML = '';
  
  const filtered = bookings.filter(b => {
    const matchesFilter = filter === 'all' || b.status.toLowerCase().includes(filter);
    const matchesSearch = b.customerName.toLowerCase().includes(search) || b.id.toLowerCase().includes(search);
    return matchesFilter && matchesSearch;
  });

  if (filtered.length === 0) {
    tbody.innerHTML = `<tr><td colspan="5" style="text-align: center; padding: 20px; color: var(--text-muted);">No bookings found.</td></tr>`;
    return;
  }

  filtered.forEach(b => {
    let statusClass = 'pending';
    if (b.status === 'Completed') statusClass = 'approved';
    if (b.status === 'In Progress' || b.status === 'En Route' || b.status === 'Arrived') statusClass = 'in-progress';
    
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td><strong>${b.id}</strong></td>
      <td>
        <div style="font-weight: 700;">${b.customerName}</div>
      </td>
      <td>${b.startDate} - ${b.endDate}</td>
      <td><strong style="color: var(--accent-cyan);">${formatINR(b.driverAllowance)}</strong></td>
      <td><span class="status-badge ${statusClass}">${b.status}</span></td>
    `;
    tbody.appendChild(tr);
  });
}

function renderCar() {
  const car = store.get('car');
  const container = document.getElementById('assignedCarContainer');
  
  container.innerHTML = `
    <div class="car-card" style="max-width: 600px; margin: 0 auto;">
      <div class="car-image-container">
        <img src="${car.image}" alt="${car.name}" class="car-image">
        <span class="car-type-badge">${car.type}</span>
      </div>
      <div class="car-card-body">
        <div class="car-title">${car.name}</div>
        <div class="car-subtitle">${car.brand} • ${car.year} • RTO: <strong>${car.licensePlate}</strong></div>
        
        <div class="car-specs" style="margin-top: 16px; margin-bottom: 16px;">
          <div class="car-spec-item"><i class="fa-solid fa-user-group"></i> ${car.seats} Seats</div>
          <div class="car-spec-item"><i class="fa-solid fa-gas-pump"></i> ${car.fuel}</div>
          <div class="car-spec-item" style="color: var(--accent-amber);"><i class="fa-solid fa-gauge-high"></i> ${car.mileage}</div>
        </div>

        <div style="background: rgba(255,255,255,0.03); padding: 12px; border-radius: 8px; margin-top: 10px;">
          <strong style="display: block; margin-bottom: 8px; font-size: 0.9rem; color: var(--text-muted);">Vehicle Features:</strong>
          <div style="display: flex; gap: 8px; flex-wrap: wrap;">
            ${car.features.map(f => `<span class="tag" style="font-size: 0.75rem;">${f}</span>`).join('')}
          </div>
        </div>
      </div>
    </div>
  `;
}

function renderCustomer() {
  const activeBooking = getActiveBooking();
  const container = document.getElementById('customerInfoContainer');
  
  if (!activeBooking) {
    container.innerHTML = `<div class="card"><p style="color: var(--text-muted);">No customer assigned currently.</p></div>`;
    return;
  }
  
  container.innerHTML = `
    <div class="card">
      <div class="card-header">
        <div class="card-title"><i class="fa-solid fa-id-card-clip"></i> Primary Contact</div>
      </div>
      <div style="display: flex; flex-direction: column; gap: 15px;">
        <div style="display: flex; align-items: center; gap: 15px;">
          <div style="width: 50px; height: 50px; border-radius: 50%; background: var(--accent-indigo); display: flex; align-items: center; justify-content: center; font-size: 1.5rem; font-weight: 700;">
            ${activeBooking.customerName.charAt(0)}
          </div>
          <div>
            <div style="font-size: 1.2rem; font-weight: 700;">${activeBooking.customerName}</div>
            <div style="color: var(--text-muted); font-size: 0.9rem;">VIP Passenger</div>
          </div>
        </div>
        
        <div style="margin-top: 10px;">
          <div style="margin-bottom: 12px;">
            <span style="color: var(--text-muted); font-size: 0.85rem; display: block; margin-bottom: 4px;">Phone Number</span>
            <a href="tel:${activeBooking.customerPhone}" style="color: var(--accent-cyan); text-decoration: none; font-size: 1.1rem; font-weight: 600;"><i class="fa-solid fa-phone"></i> ${activeBooking.customerPhone}</a>
          </div>
          <div>
            <span style="color: var(--text-muted); font-size: 0.85rem; display: block; margin-bottom: 4px;">Email Address</span>
            <a href="mailto:${activeBooking.customerEmail}" style="color: var(--text-light); text-decoration: none;"><i class="fa-solid fa-envelope"></i> ${activeBooking.customerEmail}</a>
          </div>
        </div>
      </div>
    </div>
    
    <div class="card">
      <div class="card-header">
        <div class="card-title"><i class="fa-solid fa-location-arrow"></i> Trip Route</div>
      </div>
      <div style="display: flex; flex-direction: column; gap: 20px; position: relative;">
        <div style="position: absolute; left: 11px; top: 25px; bottom: 25px; width: 2px; background: var(--border-color); z-index: 1;"></div>
        
        <div style="display: flex; gap: 15px; position: relative; z-index: 2;">
          <div style="width: 24px; height: 24px; border-radius: 50%; background: var(--surface-light); border: 2px solid var(--accent-emerald); display: flex; align-items: center; justify-content: center; margin-top: 2px;">
             <div style="width: 8px; height: 8px; border-radius: 50%; background: var(--accent-emerald);"></div>
          </div>
          <div>
            <div style="font-weight: 700; color: var(--text-light);">Pickup Location</div>
            <div style="color: var(--text-muted); font-size: 0.9rem; margin-top: 4px;">${activeBooking.pickupLocation}</div>
          </div>
        </div>
        
        <div style="display: flex; gap: 15px; position: relative; z-index: 2;">
          <div style="width: 24px; height: 24px; border-radius: 50%; background: var(--surface-light); border: 2px solid var(--accent-amber); display: flex; align-items: center; justify-content: center; margin-top: 2px;">
             <i class="fa-solid fa-location-dot" style="color: var(--accent-amber); font-size: 0.7rem;"></i>
          </div>
          <div>
            <div style="font-weight: 700; color: var(--text-light);">Drop-off Location</div>
            <div style="color: var(--text-muted); font-size: 0.9rem; margin-top: 4px;">${activeBooking.dropLocation}</div>
          </div>
        </div>
      </div>
    </div>
  `;
}

function renderAllViews() {
  renderDashboard();
  renderBookings();
  renderCar();
  renderCustomer();
}

document.addEventListener('DOMContentLoaded', () => {
  initNavigation();
  renderAllViews();
  
  // Setup event listeners for filters/search
  document.getElementById('resStatusFilter')?.addEventListener('change', renderBookings);
  document.getElementById('resSearch')?.addEventListener('input', renderBookings);
});
