/* ==========================================
   CAREASE MANAGER PORTAL - APP LOGIC & ENGINE
   Itemized Pricing Edition (Base Fee + Fuel + Driver Allowance)
   ========================================== */

// Fuel / Energy Pricing Constants in India (INR)
const FUEL_RATES = {
  'Petrol': 102, // ₹102 per Liter
  'Diesel': 90,  // ₹90 per Liter
  'Electric': 15, // ₹15 per kWh
  'Hybrid': 96    // ₹96 per Liter
};

const DEFAULT_DRIVER_DAILY_RATE = 600; // ₹600 / day driver allowance

// Initial Seed Data with Fuel Mileage & Distance Specs
const INITIAL_DATA = {
  cars: [
    {
      id: 'CAR-101',
      name: 'Tata Nexon EV Empowered+',
      type: 'Luxury EV',
      brand: 'Tata Motors',
      year: 2024,
      licensePlate: 'KA-01-EV-8899',
      seats: 5,
      fuel: 'Electric',
      mileage: 8, // 8 km per kWh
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
      mileage: 11, // 11 km / Liter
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
      mileage: 13, // 13 km / Liter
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
      mileage: 10, // 10 km / Liter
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
      mileage: 15, // 15 km / Liter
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
      mileage: 14, // 14 km / Liter
      dailyRate: 9500,
      status: 'rented',
      image: 'https://images.unsplash.com/photo-1618843479313-40f8afb4b4d8?auto=format&fit=crop&w=800&q=80',
      features: ['MBUX Infotainment', '4MATIC AWD', 'Ambient Lighting', 'Active Brake Assist']
    }
  ],

  reservations: [
    {
      id: 'RES-8041',
      customerName: 'Rajesh Kumar',
      customerEmail: 'rajesh.k@gmail.com',
      carId: 'CAR-102',
      carName: 'BMW M340i xDrive',
      startDate: '2026-09-20',
      endDate: '2026-09-25',
      days: 5,
      dailyRate: 11500,
      baseCarFee: 57500, // 11,500 * 5
      estimatedKm: 450,
      fuelType: 'Petrol',
      mileage: 11,
      fuelUnitPrice: 102,
      fuelCost: 4173, // (450/11)*102
      driverAssigned: 'Suresh Yadav (DRV-04)',
      driverFeePerDay: 600,
      driverCost: 3000, // 600 * 5
      totalPrice: 64673, // 57500 + 4173 + 3000
      status: 'approved',
      paymentStatus: 'Paid'
    },
    {
      id: 'RES-8042',
      customerName: 'Ananya Sharma',
      customerEmail: 'ananya.sharma@tech.in',
      carId: 'CAR-106',
      carName: 'Mercedes-Benz GLA 220d',
      startDate: '2026-09-22',
      endDate: '2026-09-26',
      days: 4,
      dailyRate: 9500,
      baseCarFee: 38000,
      estimatedKm: 350,
      fuelType: 'Diesel',
      mileage: 14,
      fuelUnitPrice: 90,
      fuelCost: 2250, // (350/14)*90
      driverAssigned: 'Self-Drive',
      driverFeePerDay: 0,
      driverCost: 0,
      totalPrice: 40250, // 38000 + 2250 + 0
      status: 'in-progress',
      paymentStatus: 'Paid'
    },
    {
      id: 'RES-8043',
      customerName: 'Rohan Verma',
      customerEmail: 'rohan.v@company.co.in',
      carId: 'CAR-101',
      carName: 'Tata Nexon EV Empowered+',
      startDate: '2026-09-28',
      endDate: '2026-10-02',
      days: 4,
      dailyRate: 3500,
      baseCarFee: 14000,
      estimatedKm: 300,
      fuelType: 'Electric',
      mileage: 8,
      fuelUnitPrice: 15,
      fuelCost: 563, // (300/8)*15
      driverAssigned: 'Ramesh Singh (DRV-01)',
      driverFeePerDay: 600,
      driverCost: 2400,
      totalPrice: 16963, // 14000 + 563 + 2400
      status: 'pending',
      paymentStatus: 'Advance Paid'
    },
    {
      id: 'RES-8044',
      customerName: 'Priya Patel',
      customerEmail: 'priya.patel@mumbai.org',
      carId: 'CAR-103',
      carName: 'Mahindra XUV700 AX7L',
      startDate: '2026-10-05',
      endDate: '2026-10-10',
      days: 5,
      dailyRate: 4800,
      baseCarFee: 24000,
      estimatedKm: 500,
      fuelType: 'Diesel',
      mileage: 13,
      fuelUnitPrice: 90,
      fuelCost: 3462, // (500/13)*90
      driverAssigned: 'Ramesh Singh (DRV-01)',
      driverFeePerDay: 600,
      driverCost: 3000,
      totalPrice: 30462,
      status: 'pending',
      paymentStatus: 'Pending'
    },
    {
      id: 'RES-8045',
      customerName: 'Aarav Mehta',
      customerEmail: 'aarav.m@finance.in',
      carId: 'CAR-104',
      carName: 'Toyota Fortuner Legender',
      startDate: '2026-09-15',
      endDate: '2026-09-18',
      days: 3,
      dailyRate: 6500,
      baseCarFee: 19500,
      estimatedKm: 400,
      fuelType: 'Diesel',
      mileage: 10,
      fuelUnitPrice: 90,
      fuelCost: 3600, // (400/10)*90
      driverAssigned: 'Self-Drive',
      driverFeePerDay: 0,
      driverCost: 0,
      totalPrice: 23100,
      status: 'completed',
      paymentStatus: 'Paid'
    }
  ],

  customers: [
    {
      id: 'CUST-301',
      name: 'Rajesh Kumar',
      email: 'rajesh.k@gmail.com',
      phone: '+91 98200 12345',
      licenseNo: 'DL-1420110012345',
      membership: 'VIP Gold',
      totalBookings: 8,
      status: 'active'
    },
    {
      id: 'CUST-302',
      name: 'Ananya Sharma',
      email: 'ananya.sharma@tech.in',
      phone: '+91 98765 43210',
      licenseNo: 'KA-0120150098765',
      membership: 'Platinum',
      totalBookings: 12,
      status: 'active'
    },
    {
      id: 'CUST-303',
      name: 'Rohan Verma',
      email: 'rohan.v@company.co.in',
      phone: '+91 99300 54321',
      licenseNo: 'DL-0420180054321',
      membership: 'Silver',
      totalBookings: 3,
      status: 'active'
    },
    {
      id: 'CUST-304',
      name: 'Priya Patel',
      email: 'priya.patel@mumbai.org',
      phone: '+91 98111 88822',
      licenseNo: 'MH-0220190088822',
      membership: 'Gold',
      totalBookings: 5,
      status: 'active'
    }
  ],

  drivers: [
    {
      id: 'DRV-01',
      name: 'Ramesh Singh',
      phone: '+91 98920 11111',
      licenseNo: 'CDL-MH-883910',
      experience: '7 Years',
      rating: 4.9,
      status: 'active',
      assignedVehicle: 'Mahindra XUV700 AX7L'
    },
    {
      id: 'DRV-02',
      name: 'Gurdeep Singh',
      phone: '+91 98190 22222',
      licenseNo: 'CDL-DL-774129',
      experience: '5 Years',
      rating: 4.8,
      status: 'on-trip',
      assignedVehicle: 'Mercedes-Benz GLA 220d'
    },
    {
      id: 'DRV-03',
      name: 'Vikram Patil',
      phone: '+91 99200 33333',
      licenseNo: 'CDL-KA-661023',
      experience: '9 Years',
      rating: 5.0,
      status: 'off-duty',
      assignedVehicle: 'None'
    },
    {
      id: 'DRV-04',
      name: 'Suresh Yadav',
      phone: '+91 98700 44444',
      licenseNo: 'CDL-MH-992184',
      experience: '4 Years',
      rating: 4.7,
      status: 'on-trip',
      assignedVehicle: 'BMW M340i xDrive'
    }
  ],

  feedback: [
    {
      id: 'FBD-501',
      customerName: 'Rajesh Kumar',
      carName: 'BMW M340i xDrive',
      rating: 5,
      date: '2026-09-18',
      comment: 'The BMW M340i was delivered in mint condition! Excellent driving experience on Mumbai-Pune expressway with driver Suresh. Clear fuel & driver billing.',
      managerResponse: 'Dhanyavaad Rajesh ji! We are delighted you enjoyed the transparent pricing breakdown.'
    },
    {
      id: 'FBD-502',
      customerName: 'Aarav Mehta',
      carName: 'Toyota Fortuner Legender',
      rating: 5,
      date: '2026-09-19',
      comment: 'Fortuner Legender made our road trip to Goa comfortable and effortless. Transparent fuel cost calculation.',
      managerResponse: ''
    },
    {
      id: 'FBD-503',
      customerName: 'Ananya Sharma',
      carName: 'Tata Nexon EV Empowered+',
      rating: 4,
      date: '2026-09-10',
      comment: 'Great EV experience in Bengaluru city traffic! EV charging cost calculation is super fair.',
      managerResponse: 'Thank you Ananya! We credited ₹500 cashback to your CarEase wallet.'
    }
  ]
};

// State Store Manager
class AppStore {
  constructor() {
    this.initStore();
  }

  initStore() {
    // Reset localstorage to force initial itemized pricing schema
    const localData = localStorage.getItem('carease_manager_state_itemized_v3');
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
    localStorage.setItem('carease_manager_state_itemized_v3', JSON.stringify(this.state));
  }

  get(key) {
    return this.state[key] || [];
  }

  set(key, data) {
    this.state[key] = data;
    this.save();
  }
}

const store = new AppStore();

// Format INR Currency Utility
function formatINR(amount) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0
  }).format(amount || 0);
}

// Navigation Controller
function initNavigation() {
  const navItems = document.querySelectorAll('.nav-item');
  const viewSections = document.querySelectorAll('.view-section');
  const pageTitle = document.getElementById('pageTitle');
  const pageSubtitle = document.getElementById('pageSubtitle');

  const titles = {
    'dashboard': { title: 'Manager Dashboard', sub: 'Overview of system performance, key metrics & fleet activity (CarEase India)' },
    'cars': { title: 'Manage Cars & Fleet', sub: 'Control vehicle availability, rates, fuel mileage (km/L) and inventory' },
    'reservations': { title: 'Manage Reservations', sub: 'Review, approve, modify or cancel customer bookings with itemized pricing' },
    'customers-drivers': { title: 'Customers & Drivers', sub: 'Manage customer accounts, membership tiers and assigned drivers' },
    'feedback': { title: 'Feedback & Ratings', sub: 'Customer reviews, ratings breakdown, and response actions' },
    'reports': { title: 'Reports & Analytics', sub: 'Detailed system statistics, booking trends, and CSV export' }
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

      if (targetView === 'reports') {
        renderReportsCharts();
      } else if (targetView === 'dashboard') {
        renderDashboardCharts();
      }
    });
  });
}

// Authentication Controller
function initAuth() {
  const authOverlay = document.getElementById('authOverlay');
  const loginForm = document.getElementById('loginForm');
  const btnLogout = document.getElementById('btnLogout');
  const demoFillBtn = document.getElementById('demoFillBtn');

  const isLogged = localStorage.getItem('cas_manager_logged');
  if (isLogged === 'true') {
    authOverlay.classList.add('hidden');
  } else {
    authOverlay.classList.remove('hidden');
  }

  demoFillBtn.addEventListener('click', () => {
    document.getElementById('loginEmail').value = 'sneha.roy@carease.in';
    document.getElementById('loginPassword').value = 'manager123';
  });

  loginForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const email = document.getElementById('loginEmail').value;
    const pass = document.getElementById('loginPassword').value;

    if (email && pass) {
      localStorage.setItem('cas_manager_logged', 'true');
      authOverlay.classList.add('hidden');
      showToast('Namaste Sneha Roy! Manager Portal Login Successful', 'success');
      renderAllViews();
    } else {
      showToast('Please enter valid credentials', 'danger');
    }
  });

  btnLogout.addEventListener('click', () => {
    localStorage.removeItem('cas_manager_logged');
    authOverlay.classList.remove('hidden');
    showToast('Logged out safely', 'warning');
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

// Dashboard Overview Renderer
function renderDashboard() {
  const cars = store.get('cars');
  const reservations = store.get('reservations');

  const totalCars = cars.length;
  const availableCars = cars.filter(c => c.status === 'available').length;
  const pendingRes = reservations.filter(r => r.status === 'pending').length;
  const totalRevenue = reservations.reduce((acc, r) => acc + (r.status !== 'cancelled' ? r.totalPrice : 0), 0);

  document.getElementById('kpiTotalCars').textContent = totalCars;
  document.getElementById('kpiAvailableCars').textContent = availableCars;
  document.getElementById('kpiPendingRes').textContent = pendingRes;
  document.getElementById('kpiRevenue').textContent = formatINR(totalRevenue);

  // Recent Bookings Table in Dashboard
  const tableBody = document.getElementById('recentBookingsTable');
  tableBody.innerHTML = '';
  
  const recent = reservations.slice(0, 5);
  recent.forEach(r => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td><strong>${r.id}</strong></td>
      <td>${r.customerName}</td>
      <td>${r.carName}</td>
      <td>${r.startDate} to ${r.endDate}</td>
      <td>
        <strong style="color: var(--accent-emerald);">${formatINR(r.totalPrice)}</strong>
        <div style="font-size: 0.72rem; color: var(--text-muted);">
          Car: ${formatINR(r.baseCarFee)} | Fuel: ${formatINR(r.fuelCost)} | Driver: ${formatINR(r.driverCost)}
        </div>
      </td>
      <td><span class="status-badge ${r.status}">${r.status}</span></td>
      <td>
        <button class="btn btn-secondary btn-sm" onclick="switchView('reservations')">
          Manage <i class="fa-solid fa-arrow-right" style="margin-left: 4px;"></i>
        </button>
      </td>
    `;
    tableBody.appendChild(tr);
  });

  renderDashboardCharts();
}

// Manage Cars Renderer
function renderCars() {
  const cars = store.get('cars');
  const grid = document.getElementById('carsGrid');
  const typeFilter = document.getElementById('carTypeFilter').value;
  const statusFilter = document.getElementById('carStatusFilter').value;
  const searchQuery = document.getElementById('carSearch').value.toLowerCase();

  grid.innerHTML = '';

  const filtered = cars.filter(c => {
    const matchesType = typeFilter === 'all' || c.type === typeFilter;
    const matchesStatus = statusFilter === 'all' || c.status === statusFilter;
    const matchesSearch = c.name.toLowerCase().includes(searchQuery) || 
                          c.brand.toLowerCase().includes(searchQuery) ||
                          c.licensePlate.toLowerCase().includes(searchQuery);
    return matchesType && matchesStatus && matchesSearch;
  });

  if (filtered.length === 0) {
    grid.innerHTML = `<div style="grid-column: 1/-1; text-align: center; padding: 40px; color: var(--text-muted);">
      <i class="fa-solid fa-car-side" style="font-size: 3rem; margin-bottom: 12px; opacity: 0.5;"></i>
      <p>No vehicles found matching criteria.</p>
    </div>`;
    return;
  }

  filtered.forEach(c => {
    const card = document.createElement('div');
    card.className = 'car-card';
    const mileageUnit = c.fuel === 'Electric' ? 'km/kWh' : 'km/L';
    card.innerHTML = `
      <div class="car-image-container">
        <img src="${c.image}" alt="${c.name}" class="car-image" onerror="this.src='https://images.unsplash.com/photo-1549399542-7e3f8b79c341?auto=format&fit=crop&w=800&q=80'">
        <span class="car-type-badge">${c.type}</span>
        <span class="car-status-badge status-badge ${c.status}">${c.status}</span>
      </div>
      <div class="car-card-body">
        <div class="car-title">${c.name}</div>
        <div class="car-subtitle">${c.brand} • ${c.year} • RTO: <strong>${c.licensePlate}</strong></div>
        
        <div class="car-specs">
          <div class="car-spec-item"><i class="fa-solid fa-user-group"></i> ${c.seats} Seats</div>
          <div class="car-spec-item"><i class="fa-solid fa-gas-pump"></i> ${c.fuel}</div>
          <div class="car-spec-item" style="color: var(--accent-amber);"><i class="fa-solid fa-gauge-high"></i> ${c.mileage} ${mileageUnit}</div>
        </div>

        <div class="car-card-footer">
          <div class="car-price">${formatINR(c.dailyRate)} <span>/ day</span></div>
          <div class="action-buttons">
            <button class="btn btn-secondary btn-sm" onclick="openEditCarModal('${c.id}')" title="Edit Vehicle">
              <i class="fa-solid fa-pen"></i>
            </button>
            <button class="btn ${c.status === 'disabled' ? 'btn-success' : 'btn-danger'} btn-sm" onclick="toggleCarStatus('${c.id}')" title="${c.status === 'disabled' ? 'Enable Car' : 'Disable Car'}">
              <i class="fa-solid ${c.status === 'disabled' ? 'fa-check' : 'fa-ban'}"></i>
            </button>
            <button class="btn btn-danger btn-sm" onclick="deleteCar('${c.id}')" title="Delete Car">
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
  document.getElementById('carFormMileage').value = '14';
  document.getElementById('carFormSeats').value = '5';
  document.getElementById('carFormStatus').value = 'available';
  document.getElementById('carFormImage').value = 'https://images.unsplash.com/photo-1549399542-7e3f8b79c341?auto=format&fit=crop&w=800&q=80';
  
  document.getElementById('carModal').classList.add('active');
}

function openEditCarModal(carId) {
  const cars = store.get('cars');
  const car = cars.find(c => c.id === carId);
  if (!car) return;

  document.getElementById('carModalTitle').textContent = `Edit Vehicle: ${car.name}`;
  document.getElementById('carFormId').value = car.id;
  document.getElementById('carFormName').value = car.name;
  document.getElementById('carFormBrand').value = car.brand;
  document.getElementById('carFormType').value = car.type;
  document.getElementById('carFormYear').value = car.year;
  document.getElementById('carFormPlate').value = car.licensePlate;
  document.getElementById('carFormRate').value = car.dailyRate;
  document.getElementById('carFormFuel').value = car.fuel;
  document.getElementById('carFormMileage').value = car.mileage || 12;
  document.getElementById('carFormSeats').value = car.seats;
  document.getElementById('carFormStatus').value = car.status;
  document.getElementById('carFormImage').value = car.image;

  document.getElementById('carModal').classList.add('active');
}

function closeCarModal() {
  document.getElementById('carModal').classList.remove('active');
}

function handleSaveCar(e) {
  e.preventDefault();
  const id = document.getElementById('carFormId').value;
  const name = document.getElementById('carFormName').value;
  const brand = document.getElementById('carFormBrand').value;
  const type = document.getElementById('carFormType').value;
  const year = parseInt(document.getElementById('carFormYear').value);
  const licensePlate = document.getElementById('carFormPlate').value;
  const dailyRate = parseFloat(document.getElementById('carFormRate').value);
  const fuel = document.getElementById('carFormFuel').value;
  const mileage = parseFloat(document.getElementById('carFormMileage').value);
  const seats = parseInt(document.getElementById('carFormSeats').value);
  const status = document.getElementById('carFormStatus').value;
  const image = document.getElementById('carFormImage').value;

  let cars = store.get('cars');

  if (id) {
    cars = cars.map(c => c.id === id ? { ...c, name, brand, type, year, licensePlate, dailyRate, fuel, mileage, seats, status, image } : c);
    showToast(`Vehicle ${name} updated successfully!`, 'success');
  } else {
    const newId = 'CAR-' + Math.floor(100 + Math.random() * 900);
    cars.push({ id: newId, name, brand, type, year, licensePlate, dailyRate, fuel, mileage, seats, status, image, features: ['Air Conditioning', 'GPS Navigation'] });
    showToast(`New Vehicle ${name} added to inventory!`, 'success');
  }

  store.set('cars', cars);
  closeCarModal();
  renderCars();
  renderDashboard();
}

function toggleCarStatus(carId) {
  let cars = store.get('cars');
  cars = cars.map(c => {
    if (c.id === carId) {
      const newStatus = c.status === 'disabled' ? 'available' : 'disabled';
      showToast(`Vehicle ${c.name} is now ${newStatus.toUpperCase()}`, 'warning');
      return { ...c, status: newStatus };
    }
    return c;
  });
  store.set('cars', cars);
  renderCars();
  renderDashboard();
}

function deleteCar(carId) {
  if (confirm('Are you sure you want to remove this vehicle from the fleet?')) {
    let cars = store.get('cars');
    cars = cars.filter(c => c.id !== carId);
    store.set('cars', cars);
    showToast('Vehicle removed from database', 'danger');
    renderCars();
    renderDashboard();
  }
}

// Manage Reservations Renderer
function renderReservations() {
  const reservations = store.get('reservations');
  const tableBody = document.getElementById('reservationsTableBody');
  const statusFilter = document.getElementById('resStatusFilter').value;
  const searchQuery = document.getElementById('resSearch').value.toLowerCase();

  tableBody.innerHTML = '';

  const filtered = reservations.filter(r => {
    const matchesStatus = statusFilter === 'all' || r.status === statusFilter;
    const matchesSearch = r.id.toLowerCase().includes(searchQuery) ||
                          r.customerName.toLowerCase().includes(searchQuery) ||
                          r.carName.toLowerCase().includes(searchQuery);
    return matchesStatus && matchesSearch;
  });

  if (filtered.length === 0) {
    tableBody.innerHTML = `<tr><td colspan="8" style="text-align: center; color: var(--text-muted); padding: 30px;">No reservations found matching criteria.</td></tr>`;
    return;
  }

  filtered.forEach(r => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td><strong>${r.id}</strong></td>
      <td>
        <div style="font-weight: 700;">${r.customerName}</div>
        <div style="font-size: 0.78rem; color: var(--text-muted);">${r.customerEmail}</div>
      </td>
      <td>${r.carName}</td>
      <td>${r.startDate} to ${r.endDate} (${r.days}d)</td>
      <td>
        <strong style="color: var(--accent-emerald); font-size: 0.95rem;">${formatINR(r.totalPrice)}</strong>
        <div style="font-size: 0.72rem; color: var(--text-muted); margin-top: 2px;">
          <span>Car: ${formatINR(r.baseCarFee)}</span> • 
          <span style="color: var(--accent-amber);">Fuel: ${formatINR(r.fuelCost)}</span> • 
          <span style="color: var(--accent-cyan);">Driver: ${formatINR(r.driverCost)}</span>
        </div>
      </td>
      <td><span class="tag">${r.driverAssigned}</span></td>
      <td><span class="status-badge ${r.status}">${r.status}</span></td>
      <td>
        <div class="action-buttons">
          ${r.status === 'pending' ? `
            <button class="btn btn-success btn-sm" onclick="updateReservationStatus('${r.id}', 'approved')" title="Approve Booking">
              <i class="fa-solid fa-check"></i> Approve
            </button>
          ` : ''}
          ${r.status !== 'cancelled' && r.status !== 'completed' ? `
            <button class="btn btn-danger btn-sm" onclick="updateReservationStatus('${r.id}', 'cancelled')" title="Cancel Reservation">
              <i class="fa-solid fa-xmark"></i> Cancel
            </button>
          ` : ''}
          <button class="btn btn-secondary btn-sm" onclick="viewReservationDetails('${r.id}')" title="View Itemized Breakdown">
            <i class="fa-solid fa-receipt"></i> Details
          </button>
        </div>
      </td>
    `;
    tableBody.appendChild(tr);
  });
}

function updateReservationStatus(resId, newStatus) {
  let reservations = store.get('reservations');
  reservations = reservations.map(r => {
    if (r.id === resId) {
      showToast(`Reservation ${resId} updated to ${newStatus.toUpperCase()}`, newStatus === 'approved' ? 'success' : 'danger');
      return { ...r, status: newStatus };
    }
    return r;
  });
  store.set('reservations', reservations);
  renderReservations();
  renderDashboard();
}

function viewReservationDetails(resId) {
  const reservations = store.get('reservations');
  const r = reservations.find(item => item.id === resId);
  if (!r) return;

  const fuelUnit = r.fuelType === 'Electric' ? 'kWh' : 'Liters';
  const fuelRateLabel = r.fuelType === 'Electric' ? '₹15 / kWh' : `₹${r.fuelUnitPrice} / Liter`;
  const mileageUnit = r.fuelType === 'Electric' ? 'km/kWh' : 'km/L';
  const fuelEstUnits = (r.estimatedKm / r.mileage).toFixed(1);

  const content = document.getElementById('resDetailsContent');
  content.innerHTML = `
    <div style="display: flex; flex-direction: column; gap: 16px;">
      <div style="display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid var(--border-color); padding-bottom: 12px;">
        <div>
          <h4 style="font-size: 1.25rem; font-weight: 800;">Booking ID: ${r.id}</h4>
          <div style="font-size: 0.85rem; color: var(--text-muted);">${r.customerName} (${r.customerEmail})</div>
        </div>
        <span class="status-badge ${r.status}">${r.status}</span>
      </div>

      <!-- Itemized Price Breakdown Table -->
      <div style="background: rgba(0,0,0,0.25); border: 1px solid var(--border-color); border-radius: var(--radius-md); padding: 16px;">
        <h5 style="font-size: 0.9rem; font-weight: 700; color: var(--accent-cyan); text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 12px;">
          <i class="fa-solid fa-receipt"></i> Itemized Price Calculation Breakdown
        </h5>

        <table style="width: 100%; font-size: 0.88rem; border-collapse: collapse;">
          <tbody>
            <tr style="border-bottom: 1px dashed var(--border-color);">
              <td style="padding: 10px 0; color: var(--text-muted);">
                <strong>1. Base Car Rental Fee</strong><br>
                <span style="font-size: 0.78rem;">${r.carName} @ ${formatINR(r.dailyRate)} × ${r.days} Days</span>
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
                <span style="font-size: 0.78rem;">Assigned: ${r.driverAssigned} (${r.driverCost > 0 ? `${formatINR(r.driverFeePerDay)} × ${r.days} Days` : 'Self-Drive No Charge'})</span>
              </td>
              <td style="padding: 10px 0; text-align: right; font-weight: 700; color: var(--accent-cyan);">${formatINR(r.driverCost)}</td>
            </tr>

            <tr>
              <td style="padding: 14px 0 4px 0; font-size: 1.05rem; font-weight: 800; color: var(--text-main);">
                Grand Total Amount Payable
              </td>
              <td style="padding: 14px 0 4px 0; text-align: right; font-size: 1.35rem; font-weight: 800; color: var(--accent-emerald);">
                ${formatINR(r.totalPrice)}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="form-grid" style="font-size: 0.85rem; padding: 4px 8px;">
        <div><strong>Start Date:</strong> ${r.startDate}</div>
        <div><strong>End Date:</strong> ${r.endDate} (${r.days} Days)</div>
        <div><strong>Payment Status:</strong> <span class="tag" style="color: var(--accent-emerald); font-weight: 700;">${r.paymentStatus}</span></div>
        <div><strong>Fuel Type:</strong> ${r.fuelType}</div>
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
  const customers = store.get('customers');
  const drivers = store.get('drivers');

  // Customers table
  const custBody = document.getElementById('customersTableBody');
  custBody.innerHTML = '';
  customers.forEach(c => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td><strong>${c.id}</strong></td>
      <td>
        <div style="font-weight: 700;">${c.name}</div>
        <div style="font-size: 0.78rem; color: var(--text-muted);">${c.email}</div>
      </td>
      <td>${c.phone}</td>
      <td><code>${c.licenseNo}</code></td>
      <td><span class="tag" style="color: var(--accent-cyan); font-weight: 700;">${c.membership}</span></td>
      <td><strong>${c.totalBookings} Trips</strong></td>
      <td><span class="status-badge ${c.status}">${c.status}</span></td>
      <td>
        <button class="btn btn-secondary btn-sm" onclick="openEditCustomerModal('${c.id}')">
          <i class="fa-solid fa-pen"></i> Edit
        </button>
      </td>
    `;
    custBody.appendChild(tr);
  });

  // Drivers table
  const drvBody = document.getElementById('driversTableBody');
  drvBody.innerHTML = '';
  drivers.forEach(d => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td><strong>${d.id}</strong></td>
      <td><strong>${d.name}</strong></td>
      <td>${d.phone}</td>
      <td><code>${d.licenseNo}</code></td>
      <td>${d.experience}</td>
      <td><strong style="color: var(--accent-amber);"><i class="fa-solid fa-star"></i> ${d.rating}</strong></td>
      <td><span class="status-badge ${d.status === 'on-trip' ? 'rented' : (d.status === 'active' ? 'available' : 'maintenance')}">${d.status}</span></td>
      <td><span class="tag">${d.assignedVehicle}</span></td>
      <td>
        <button class="btn btn-secondary btn-sm" onclick="toggleDriverDuty('${d.id}')">
          Status Toggle
        </button>
      </td>
    `;
    drvBody.appendChild(tr);
  });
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
  const customers = store.get('customers');
  const c = customers.find(item => item.id === custId);
  if (!c) return;

  document.getElementById('custModalTitle').textContent = `Edit Customer: ${c.name}`;
  document.getElementById('custFormId').value = c.id;
  document.getElementById('custFormName').value = c.name;
  document.getElementById('custFormEmail').value = c.email;
  document.getElementById('custFormPhone').value = c.phone;
  document.getElementById('custFormLicense').value = c.licenseNo;
  document.getElementById('custFormMembership').value = c.membership;
  document.getElementById('custModal').classList.add('active');
}

function closeCustomerModal() {
  document.getElementById('custModal').classList.remove('active');
}

function handleSaveCustomer(e) {
  e.preventDefault();
  const id = document.getElementById('custFormId').value;
  const name = document.getElementById('custFormName').value;
  const email = document.getElementById('custFormEmail').value;
  const phone = document.getElementById('custFormPhone').value;
  const licenseNo = document.getElementById('custFormLicense').value;
  const membership = document.getElementById('custFormMembership').value;

  let customers = store.get('customers');
  if (id) {
    customers = customers.map(c => c.id === id ? { ...c, name, email, phone, licenseNo, membership } : c);
    showToast(`Customer ${name} updated!`, 'success');
  } else {
    const newId = 'CUST-' + Math.floor(300 + Math.random() * 900);
    customers.push({ id: newId, name, email, phone, licenseNo, membership, totalBookings: 0, status: 'active' });
    showToast(`Customer ${name} registered!`, 'success');
  }

  store.set('customers', customers);
  closeCustomerModal();
  renderCustomersAndDrivers();
}

function toggleDriverDuty(drvId) {
  let drivers = store.get('drivers');
  drivers = drivers.map(d => {
    if (d.id === drvId) {
      const nextStatus = d.status === 'active' ? 'off-duty' : 'active';
      showToast(`Driver ${d.name} status updated to ${nextStatus.toUpperCase()}`, 'warning');
      return { ...d, status: nextStatus };
    }
    return d;
  });
  store.set('drivers', drivers);
  renderCustomersAndDrivers();
}

function switchCustTab(tabName) {
  document.querySelectorAll('#customersView .tab-btn').forEach(btn => btn.classList.remove('active'));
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
  const feedbackList = store.get('feedback');
  const grid = document.getElementById('feedbackGrid');
  grid.innerHTML = '';

  const totalReviews = feedbackList.length;
  const avgRating = (feedbackList.reduce((acc, f) => acc + f.rating, 0) / (totalReviews || 1)).toFixed(1);

  document.getElementById('avgRatingNum').textContent = avgRating;
  document.getElementById('totalReviewsNum').textContent = `${totalReviews} Customer Reviews`;

  feedbackList.forEach(f => {
    let starsHtml = '';
    for (let i = 1; i <= 5; i++) {
      starsHtml += `<i class="fa-${i <= f.rating ? 'solid' : 'regular'} fa-star"></i>`;
    }

    const card = document.createElement('div');
    card.className = 'feedback-card';
    card.innerHTML = `
      <div class="feedback-header">
        <div>
          <div style="font-weight: 700; color: var(--text-main);">${f.customerName}</div>
          <div style="font-size: 0.78rem; color: var(--text-muted);">${f.carName} • ${f.date}</div>
        </div>
        <div class="rating-stars">${starsHtml}</div>
      </div>
      <div class="feedback-text">"${f.comment}"</div>
      ${f.managerResponse ? `
        <div class="manager-response-box">
          <strong><i class="fa-solid fa-reply"></i> Manager Response:</strong><br>
          ${f.managerResponse}
        </div>
      ` : `
        <button class="btn btn-secondary btn-sm" onclick="respondToFeedback('${f.id}')" style="align-self: flex-start;">
          <i class="fa-solid fa-comment-dots"></i> Respond
        </button>
      `}
    `;
    grid.appendChild(card);
  });
}

function respondToFeedback(feedbackId) {
  const responseText = prompt('Enter your manager response to this customer review:');
  if (responseText) {
    let feedbackList = store.get('feedback');
    feedbackList = feedbackList.map(f => f.id === feedbackId ? { ...f, managerResponse: responseText } : f);
    store.set('feedback', feedbackList);
    showToast('Response posted successfully!', 'success');
    renderFeedback();
  }
}

// Chart Instances
let dashboardChartInstance = null;
let reportsBookingChartInstance = null;
let reportsFleetChartInstance = null;

function renderDashboardCharts() {
  const ctx = document.getElementById('dashboardChart');
  if (!ctx) return;

  if (dashboardChartInstance) {
    dashboardChartInstance.destroy();
  }

  dashboardChartInstance = new Chart(ctx, {
    type: 'line',
    data: {
      labels: ['May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct'],
      datasets: [
        {
          label: 'Bookings Count',
          data: [28, 42, 55, 68, 85, 92],
          borderColor: '#6366f1',
          backgroundColor: 'rgba(99, 102, 241, 0.15)',
          fill: true,
          tension: 0.4
        },
        {
          label: 'Revenue (₹ Lakhs)',
          data: [1.2, 1.8, 2.4, 3.1, 4.1, 4.8],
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
      plugins: {
        legend: { labels: { color: '#94a3b8' } }
      },
      scales: {
        x: { grid: { color: 'rgba(255, 255, 255, 0.05)' }, ticks: { color: '#94a3b8' } },
        y: { grid: { color: 'rgba(255, 255, 255, 0.05)' }, ticks: { color: '#94a3b8' } }
      }
    }
  });
}

function renderReportsCharts() {
  const ctx1 = document.getElementById('reportsBookingChart');
  const ctx2 = document.getElementById('reportsFleetChart');

  if (ctx1) {
    if (reportsBookingChartInstance) reportsBookingChartInstance.destroy();
    reportsBookingChartInstance = new Chart(ctx1, {
      type: 'bar',
      data: {
        labels: ['SUV', 'Luxury EV', 'Sedan', 'Sports', 'Hatchback'],
        datasets: [{
          label: 'Bookings by Vehicle Type',
          data: [45, 38, 30, 22, 12],
          backgroundColor: ['#6366f1', '#06b6d4', '#10b981', '#f59e0b', '#8b5cf6'],
          borderRadius: 8
        }]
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
    const cars = store.get('cars');
    const available = cars.filter(c => c.status === 'available').length;
    const rented = cars.filter(c => c.status === 'rented').length;
    const maintenance = cars.filter(c => c.status === 'maintenance').length;
    const disabled = cars.filter(c => c.status === 'disabled').length;

    if (reportsFleetChartInstance) reportsFleetChartInstance.destroy();
    reportsFleetChartInstance = new Chart(ctx2, {
      type: 'doughnut',
      data: {
        labels: ['Available', 'Rented', 'Maintenance', 'Disabled'],
        datasets: [{
          data: [available, rented, maintenance, disabled],
          backgroundColor: ['#10b981', '#f59e0b', '#ef4444', '#64748b']
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { position: 'bottom', labels: { color: '#94a3b8' } }
        }
      }
    });
  }
}

function exportReportCSV() {
  const reservations = store.get('reservations');
  let csvContent = 'data:text/csv;charset=utf-8,ID,Customer,Car,Start Date,End Date,Days,Base Fee (INR),Fuel Cost (INR),Driver Cost (INR),Total Price (INR),Status\n';
  
  reservations.forEach(r => {
    csvContent += `${r.id},"${r.customerName}","${r.carName}",${r.startDate},${r.endDate},${r.days},${r.baseCarFee},${r.fuelCost},${r.driverCost},${r.totalPrice},${r.status}\n`;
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

// Global View Switcher Helper
function switchView(viewName) {
  const navItem = document.querySelector(`.nav-item[data-view="${viewName}"]`);
  if (navItem) navItem.click();
}

function renderAllViews() {
  renderDashboard();
  renderCars();
  renderReservations();
  renderCustomersAndDrivers();
  renderFeedback();
}

// App Initialization
document.addEventListener('DOMContentLoaded', () => {
  initNavigation();
  initAuth();

  // Attach Car Modal Submit
  document.getElementById('carForm').addEventListener('submit', handleSaveCar);
  
  // Attach Customer Modal Submit
  document.getElementById('custForm').addEventListener('submit', handleSaveCustomer);

  // Attach search and filters
  document.getElementById('carSearch').addEventListener('input', renderCars);
  document.getElementById('carTypeFilter').addEventListener('change', renderCars);
  document.getElementById('carStatusFilter').addEventListener('change', renderCars);

  document.getElementById('resSearch').addEventListener('input', renderReservations);
  document.getElementById('resStatusFilter').addEventListener('change', renderReservations);

  renderAllViews();
});
