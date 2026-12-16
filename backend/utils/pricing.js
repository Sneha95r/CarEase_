const FUEL_RATES = {
  Petrol: 102,
  Diesel: 90,
  Electric: 15,
  Hybrid: 96,
  CNG: 76
};

const DRIVER_DAILY_RATE = 1200; // ₹1,200 / day default driver service fee

function calculateDays(pickupDate, returnDate) {
  const start = new Date(pickupDate);
  const end = new Date(returnDate);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return 0;
  }
  const diffMs = end.getTime() - start.getTime();
  return Math.max(1, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
}

function calculateDriverFeeBreakdown({
  feeType = 'PER_DAY',
  dailyRate = DRIVER_DAILY_RATE,
  fixedFee = 0,
  days = 1,
  additionalAllowance = 0,
  overtimeFee = 0,
  managerAdjustment = 0
}) {
  const safeDays = Math.max(1, Number(days) || 1);
  const safeDailyRate = Math.max(0, Number(dailyRate) || 0);
  const safeFixedFee = Math.max(0, Number(fixedFee) || 0);
  const safeAllowance = Math.max(0, Number(additionalAllowance) || 0);
  const safeOvertime = Math.max(0, Number(overtimeFee) || 0);
  const safeAdjustment = Number(managerAdjustment) || 0;

  const baseFee = feeType === 'FIXED_TRIP' ? Math.round(safeFixedFee) : Math.round(safeDailyRate * safeDays);
  const finalAmount = Math.max(0, Math.round(baseFee + safeAllowance + safeOvertime + safeAdjustment));

  return {
    feeType,
    dailyRate: feeType === 'FIXED_TRIP' ? 0 : safeDailyRate,
    numberOfDays: safeDays,
    baseFee,
    additionalAllowance: safeAllowance,
    overtimeFee: safeOvertime,
    managerAdjustment: safeAdjustment,
    finalAmount,
    currency: 'INR'
  };
}

function calculateItemizedPricing({
  dailyRate,
  days,
  fuelType,
  mileage,
  estimatedKm,
  driverOption,
  driverRequired,
  driverDailyRate = DRIVER_DAILY_RATE,
  otherCharges = 0,
  includeFuelEstimate = false
}) {
  const safeDays = Math.max(1, Number(days) || 1);
  const safeDailyRate = Number(dailyRate) || 0;
  const safeMileage = Math.max(1, Number(mileage) || 14);
  const safeEstimatedKm = Math.max(0, Number(estimatedKm) || safeDays * 100);
  const fuelUnitPrice = FUEL_RATES[fuelType] ?? 100;

  const baseCarFee = Math.round(safeDailyRate * safeDays);
  const fuelCost = includeFuelEstimate ? Math.round((safeEstimatedKm / safeMileage) * fuelUnitPrice) : 0;
  const needsDriver = Boolean(driverRequired) || driverOption === 'Assigned Driver' || driverOption === 'DRIVER_ASSISTED';
  const driverFeePerDay = needsDriver ? Number(driverDailyRate) : 0;
  const driverCost = Math.round(driverFeePerDay * safeDays);
  const safeOther = Math.max(0, Math.round(Number(otherCharges) || 0)) + fuelCost;
  const totalAmount = baseCarFee + driverCost + safeOther;

  return {
    days: safeDays,
    dailyRate: safeDailyRate,
    baseCarFee,
    rentalAmount: baseCarFee,
    estimatedKm: safeEstimatedKm,
    fuelType,
    mileage: safeMileage,
    fuelUnitPrice,
    fuelCost,
    otherCharges: safeOther,
    driverFeePerDay,
    driverCost,
    driverFee: driverCost,
    totalAmount
  };
}

module.exports = {
  FUEL_RATES,
  DRIVER_DAILY_RATE,
  calculateDays,
  calculateDriverFeeBreakdown,
  calculateItemizedPricing
};
