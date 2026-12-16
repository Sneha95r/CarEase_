/* Shared Booking Request, Driver Availability & Fee Management Module for Admin & Manager */
(function (global) {
  'use strict';

  const {
    formatINR,
    formatDate,
    formatDateTime,
    escapeHtml,
    renderStatusBadge,
    renderTimeline
  } = global.CarEaseAPI;

  function createRequestManager({
    endpointUrl,
    tbodySelector,
    searchSelector,
    filterSelector,
    badgeSelector,
    onMutated,
    toastFn
  }) {
    let requests = [];
    let activeRequest = null;
    let selectedDriverId = null;

    function notify(msg, type = 'success') {
      if (typeof toastFn === 'function') toastFn(msg, type);
    }

    function ensureModalExists() {
      if (document.getElementById('wfRequestModal')) return;
      const modal = document.createElement('div');
      modal.className = 'modal-overlay';
      modal.id = 'wfRequestModal';
      modal.innerHTML = `
        <div class="modal-content" style="max-width: 860px;">
          <div class="modal-header">
            <h3 id="wfModalTitle">Customer Booking Request</h3>
            <span class="close-modal" id="wfModalClose"><i class="fa-solid fa-xmark"></i></span>
          </div>
          <div class="modal-body" id="wfModalBody" style="max-height:76vh;overflow-y:auto;"></div>
          <div class="modal-footer" id="wfModalFooter">
            <button type="button" class="btn btn-secondary" id="wfModalCloseBtn">Close</button>
          </div>
        </div>
      `;
      document.body.appendChild(modal);

      const close = () => modal.classList.remove('active');
      modal.querySelector('#wfModalClose').addEventListener('click', close);
      modal.querySelector('#wfModalCloseBtn').addEventListener('click', close);
      modal.addEventListener('click', (e) => { if (e.target === modal) close(); });
    }

    async function loadRequests() {
      const res = await global.CarEaseAPI.request(endpointUrl);
      requests = res.reservations || [];
      updateBadge();
      renderTable();
      return requests;
    }

    function updateBadge() {
      const el = document.querySelector(badgeSelector);
      if (!el) return;
      const actionCount = requests.filter((r) =>
        ['REQUESTED', 'UNDER_REVIEW', 'APPROVED', 'DRIVER_SEARCHING'].includes(r.bookingStatus)
      ).length;
      el.textContent = `${actionCount} Action`;
    }

    function renderTable() {
      const tbody = document.querySelector(tbodySelector);
      if (!tbody) return;

      const q = (document.querySelector(searchSelector)?.value || '').trim().toLowerCase();
      const statusFilter = document.querySelector(filterSelector)?.value || 'all';

      const filtered = requests.filter((r) => {
        const matchStatus =
          statusFilter === 'all' ||
          (statusFilter === 'PENDING'
            ? ['REQUESTED', 'UNDER_REVIEW'].includes(r.bookingStatus)
            : r.bookingStatus === statusFilter);

        const matchQ =
          !q ||
          r.bookingId.toLowerCase().includes(q) ||
          (r.customer?.name || '').toLowerCase().includes(q) ||
          (r.customer?.phone || '').toLowerCase().includes(q) ||
          (r.car?.name || '').toLowerCase().includes(q) ||
          (r.pickupLocation || '').toLowerCase().includes(q);

        return matchStatus && matchQ;
      });

      if (filtered.length === 0) {
        tbody.innerHTML =
          '<tr><td colspan="10" style="text-align:center;color:var(--text-muted);padding:32px;">No customer booking requests match the current filter.</td></tr>';
        return;
      }

      tbody.innerHTML = filtered
        .map((r) => {
          const reqPhone = r.bookingDetails?.customerPhone || r.customer?.phone || '—';
          const canApprove = ['REQUESTED', 'UNDER_REVIEW'].includes(r.bookingStatus);
          const needsDriverAssign =
            r.driverRequired && ['APPROVED', 'DRIVER_SEARCHING'].includes(r.bookingStatus);

          return `
            <tr>
              <td>
                <strong>${escapeHtml(r.bookingId)}</strong>
                ${r.confirmationId ? `<div style="font-size:0.7rem;color:#34d399;">${escapeHtml(r.confirmationId)}</div>` : ''}
              </td>
              <td>
                <div style="font-weight:700;">${escapeHtml(r.customer?.name || r.bookingDetails?.customerName || 'Customer')}</div>
                <div style="font-size:0.74rem;color:var(--text-muted);">${escapeHtml(reqPhone)}</div>
              </td>
              <td>
                <div style="font-weight:600;">${escapeHtml(r.car?.name || 'Vehicle')}</div>
                <div style="font-size:0.74rem;color:var(--text-muted);">${escapeHtml(r.car?.registrationNumber || '')}</div>
              </td>
              <td>
                <div style="font-size:0.8rem;"><strong>From:</strong> ${escapeHtml(r.pickupLocation)}</div>
                <div style="font-size:0.78rem;color:var(--text-muted);"><strong>To:</strong> ${escapeHtml(r.dropoffLocation)}</div>
              </td>
              <td style="font-size:0.8rem;">
                <div>${formatDateTime(r.pickupDate)}</div>
                <div style="color:var(--text-muted);">→ ${formatDateTime(r.returnDate)} (${r.days}d)</div>
              </td>
              <td>
                <strong style="color:var(--accent-emerald);">${formatINR(r.totalAmount)}</strong>
                <div style="font-size:0.72rem;color:var(--text-muted);">
                  Car: ${formatINR(r.rentalAmount || r.baseCarFee)}
                  ${r.driverRequired ? ` • Driver: ${formatINR(r.driverFee ?? r.driverCost)}` : ''}
                </div>
              </td>
              <td>
                <span class="tag">${r.driverRequired ? 'Driver Assisted' : 'Self-Drive'}</span>
                ${r.assignedDriver ? `<div style="font-size:0.72rem;color:#34d399;margin-top:3px;">${escapeHtml(r.assignedDriver.fullName)}</div>` : ''}
              </td>
              <td>${renderStatusBadge(r.bookingStatus)}</td>
              <td style="font-size:0.78rem;color:var(--text-muted);">${formatDate(r.createdAt)}</td>
              <td>
                <div class="action-buttons">
                  <button class="btn btn-secondary btn-sm" data-action="view" data-id="${r._id}">
                    <i class="fa-solid fa-eye"></i> Manage
                  </button>
                  ${canApprove ? `<button class="btn btn-success btn-sm" data-action="approve" data-id="${r._id}"><i class="fa-solid fa-check"></i></button>` : ''}
                  ${needsDriverAssign ? `<button class="btn btn-primary btn-sm" data-action="view" data-id="${r._id}"><i class="fa-solid fa-user-plus"></i> Driver</button>` : ''}
                </div>
              </td>
            </tr>
          `;
        })
        .join('');

      tbody.querySelectorAll('button[data-action]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.getAttribute('data-id');
          const action = btn.getAttribute('data-action');
          if (action === 'approve') quickApprove(id);
          else openDetailModal(id);
        });
      });
    }

    async function quickApprove(resId) {
      try {
        const res = await global.CarEaseAPI.request(`/api/reservations/${resId}/approve`, { method: 'PATCH' });
        notify(res.message, 'success');
        await loadRequests();
        if (typeof onMutated === 'function') await onMutated();
      } catch (err) {
        notify(err.message, 'danger');
      }
    }

    async function openDetailModal(resId) {
      ensureModalExists();
      selectedDriverId = null;
      const modal = document.getElementById('wfRequestModal');
      const body = document.getElementById('wfModalBody');
      body.innerHTML = '<div style="text-align:center;padding:30px;color:var(--text-muted);">Loading request details...</div>';
      modal.classList.add('active');

      try {
        const resData = await global.CarEaseAPI.request(`/api/reservations/${resId}`);
        activeRequest = resData.reservation;

        let driverPool = { availableDrivers: [], occupiedDrivers: [] };
        if (activeRequest.driverRequired) {
          driverPool = await global.CarEaseAPI.request(`/api/drivers/available?reservationId=${activeRequest._id}`);
        }

        renderDetailModalContent(activeRequest, driverPool);
      } catch (err) {
        body.innerHTML = `<div style="color:#f87171;padding:20px;">${escapeHtml(err.message)}</div>`;
      }
    }

    function renderDetailModalContent(r, driverPool) {
      document.getElementById('wfModalTitle').innerHTML =
        `Booking Request ${escapeHtml(r.bookingId)} ${renderStatusBadge(r.bookingStatus)}`;

      const body = document.getElementById('wfModalBody');
      const bs = r.bookingStatus;
      const canReview = ['REQUESTED', 'UNDER_REVIEW'].includes(bs);
      const canSendDriver = r.driverRequired && ['APPROVED', 'DRIVER_SEARCHING'].includes(bs);
      const canAdjustFee =
        r.driverRequired &&
        r.currentAssignment &&
        ['PENDING', 'ACCEPTED'].includes(r.currentAssignment.assignmentStatus);

      const feeDoc = r.driverFeeDetails;
      const currentRate = feeDoc?.dailyRate ?? r.driverFeePerDay ?? 1200;
      const currentAllowance = feeDoc?.additionalAllowance ?? 0;
      const currentOvertime = feeDoc?.overtimeFee ?? 0;
      const currentAdj = feeDoc?.managerAdjustment ?? 0;

      body.innerHTML = `
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:14px;margin-bottom:16px;">
          <div class="fee-summary-box" style="background:rgba(255,255,255,0.03);border-color:var(--border-color);">
            <div style="font-size:0.75rem;font-weight:700;color:var(--accent-cyan);text-transform:uppercase;margin-bottom:6px;">Customer Details</div>
            <div><strong>${escapeHtml(r.customer?.name || '')}</strong></div>
            <div style="font-size:0.82rem;color:var(--text-muted);">${escapeHtml(r.customer?.email || '')}</div>
            <div style="font-size:0.82rem;color:var(--text-muted);">${escapeHtml(r.bookingDetails?.customerPhone || r.customer?.phone || '')}</div>
          </div>

          <div class="fee-summary-box" style="background:rgba(255,255,255,0.03);border-color:var(--border-color);">
            <div style="font-size:0.75rem;font-weight:700;color:var(--accent-cyan);text-transform:uppercase;margin-bottom:6px;">Vehicle & Route</div>
            <div><strong>${escapeHtml(r.car?.name || '')}</strong> (${escapeHtml(r.car?.registrationNumber || '')})</div>
            <div style="font-size:0.82rem;color:var(--text-muted);">${escapeHtml(r.pickupLocation)} → ${escapeHtml(r.dropoffLocation)}</div>
            <div style="font-size:0.82rem;color:var(--text-muted);">${formatDateTime(r.pickupDate)} → ${formatDateTime(r.returnDate)} (${r.days}d)</div>
          </div>

          <div class="fee-summary-box">
            <div style="font-size:0.75rem;font-weight:700;color:#34d399;text-transform:uppercase;margin-bottom:6px;">Price & Fee Summary (INR)</div>
            <div style="font-size:0.84rem;">Car Rental: <strong>${formatINR(r.rentalAmount || r.baseCarFee)}</strong></div>
            <div style="font-size:0.84rem;">Driver Fee: <strong>${formatINR(r.driverFee ?? r.driverCost)}</strong> ${feeDoc ? `(${escapeHtml(feeDoc.paymentStatus)})` : ''}</div>
            <div style="font-size:0.96rem;margin-top:4px;">Grand Total: <strong style="color:#34d399;">${formatINR(r.totalAmount)}</strong></div>
          </div>
        </div>

        ${r.notes ? `<div style="padding:10px 14px;background:rgba(255,255,255,0.03);border:1px solid var(--border-color);border-radius:10px;font-size:0.84rem;margin-bottom:14px;">
          <strong>Special Instructions:</strong> ${escapeHtml(r.notes)}
        </div>` : ''}

        ${canReview ? `
          <div style="padding:14px;background:rgba(99,102,241,0.08);border:1px solid rgba(99,102,241,0.28);border-radius:12px;margin-bottom:16px;">
            <div style="font-weight:700;margin-bottom:10px;">Step 1: Review Customer Request</div>
            <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;">
              <button type="button" class="btn btn-success" id="wfApproveBtn">
                <i class="fa-solid fa-check"></i> Approve Request
              </button>
              <input type="text" id="wfRejectReason" class="form-control" style="max-width:300px;padding-left:14px;" placeholder="Rejection reason (required to reject)">
              <button type="button" class="btn btn-danger" id="wfRejectBtn">
                <i class="fa-solid fa-xmark"></i> Reject Request
              </button>
            </div>
          </div>
        ` : ''}

        ${canSendDriver ? `
          <div style="padding:16px;background:rgba(139,92,246,0.08);border:1px solid rgba(139,92,246,0.3);border-radius:12px;margin-bottom:16px;">
            <div style="font-weight:700;margin-bottom:4px;"><i class="fa-solid fa-id-card"></i> Select an Available Driver & Proposed Fee</div>
            <div style="font-size:0.8rem;color:var(--text-muted);margin-bottom:10px;">
              Available: <strong>${driverPool.availableDrivers.length}</strong> • Occupied / Ineligible: <strong>${driverPool.occupiedDrivers.length}</strong>
            </div>

            ${driverPool.availableDrivers.length === 0
              ? '<div style="padding:14px;background:rgba(245,158,11,0.12);border-radius:10px;color:#fbbf24;font-size:0.86rem;">No available drivers right now. Booking remains in <strong>DRIVER_SEARCHING</strong> until a driver becomes free.</div>'
              : `<div class="driver-pick-grid" id="wfAvailDriversGrid">
                  ${driverPool.availableDrivers.map((d) => `
                    <div class="driver-pick-card" data-driver-id="${d._id}" data-rate="${d.expectedDailyRate || 1200}">
                      <div style="display:flex;align-items:center;gap:10px;margin-bottom:8px;">
                        <img src="${escapeHtml(d.profilePhoto || '')}" onerror="this.src='https://ui-avatars.com/api/?name=${encodeURIComponent(d.fullName)}&background=6366f1&color=fff'" style="width:38px;height:38px;border-radius:50%;object-fit:cover;">
                        <div>
                          <div style="font-weight:700;font-size:0.88rem;">${escapeHtml(d.fullName)}</div>
                          <div style="font-size:0.74rem;color:var(--text-muted);">${escapeHtml(d.city)} • ${escapeHtml(d.experience)} • ★ ${d.rating}</div>
                        </div>
                      </div>
                      <div style="font-size:0.76rem;color:var(--text-muted);">${escapeHtml(d.phone)}</div>
                      <div style="font-size:0.78rem;color:#34d399;margin-top:4px;font-weight:700;">Expected Rate: ${formatINR(d.expectedDailyRate || 1200)}/day</div>
                    </div>
                  `).join('')}
                </div>`
            }

            ${driverPool.occupiedDrivers.length > 0 ? `
              <details style="margin-top:10px;">
                <summary style="font-size:0.78rem;color:var(--text-muted);cursor:pointer;">View ${driverPool.occupiedDrivers.length} Occupied / Ineligible Driver(s)</summary>
                <div class="driver-pick-grid">
                  ${driverPool.occupiedDrivers.map((d) => `
                    <div class="driver-pick-card occupied">
                      <div style="font-weight:700;font-size:0.84rem;">${escapeHtml(d.fullName)} (${escapeHtml(d.city)})</div>
                      <div style="font-size:0.74rem;color:#f87171;margin-top:3px;">${escapeHtml(d.eligibilityReason)}</div>
                    </div>
                  `).join('')}
                </div>
              </details>
            ` : ''}

            <div class="form-grid" style="margin-top:14px;">
              <div>
                <label class="form-label">Fee Type</label>
                <select id="wfFeeType" class="form-control" style="padding-left:12px;">
                  <option value="PER_DAY">Per Day (₹/day × ${r.days}d)</option>
                  <option value="FIXED_TRIP">Fixed Per-Trip Fee</option>
                </select>
              </div>
              <div>
                <label class="form-label" id="wfRateLabel">Daily Rate (₹ INR)</label>
                <input type="number" id="wfFeeRate" class="form-control" style="padding-left:12px;" value="${currentRate}" min="0">
              </div>
              <div>
                <label class="form-label">Additional Allowance (₹)</label>
                <input type="number" id="wfAllowance" class="form-control" style="padding-left:12px;" value="${currentAllowance}" min="0">
              </div>
              <div>
                <label class="form-label">Overtime / Adjustment (₹)</label>
                <input type="number" id="wfOvertime" class="form-control" style="padding-left:12px;" value="${currentOvertime + currentAdj}">
              </div>
            </div>

            <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;margin-top:14px;">
              <div style="font-size:0.9rem;">
                Proposed Driver Fee: <strong id="wfProposedPreview" style="color:#34d399;">${formatINR(currentRate * r.days)}</strong>
              </div>
              <button type="button" class="btn btn-primary" id="wfSendDriverBtn" ${driverPool.availableDrivers.length === 0 ? 'disabled' : ''}>
                <i class="fa-solid fa-paper-plane"></i> Send Request to Driver
              </button>
            </div>
          </div>
        ` : ''}

        ${canAdjustFee ? `
          <div style="padding:14px;background:rgba(16,185,129,0.08);border:1px solid rgba(16,185,129,0.3);border-radius:12px;margin-bottom:16px;">
            <div style="font-weight:700;margin-bottom:6px;">
              Current Assignment: ${escapeHtml(r.currentAssignment.driverId?.fullName || 'Driver')} — ${renderStatusBadge(r.currentAssignment.assignmentStatus)}
            </div>
            <div style="font-size:0.8rem;color:var(--text-muted);margin-bottom:10px;">
              Proposed Fee: <strong>${formatINR(r.currentAssignment.proposedFee)}</strong>
              ${r.currentAssignment.acceptedFee !== null ? ` • Accepted Fee: <strong>${formatINR(r.currentAssignment.acceptedFee)}</strong>` : ''}
              ${r.currentAssignment.assignmentStatus === 'ACCEPTED' ? ' • <span style="color:#fbbf24;">Note: Modifying an accepted fee requires renewed driver approval.</span>' : ''}
            </div>
            <div class="form-grid">
              <div>
                <label class="form-label">Daily Rate (₹)</label>
                <input type="number" id="wfEditRate" class="form-control" style="padding-left:12px;" value="${currentRate}" min="0">
              </div>
              <div>
                <label class="form-label">Additional Allowance (₹)</label>
                <input type="number" id="wfEditAllow" class="form-control" style="padding-left:12px;" value="${currentAllowance}" min="0">
              </div>
              <div>
                <label class="form-label">Overtime Fee (₹)</label>
                <input type="number" id="wfEditOvertime" class="form-control" style="padding-left:12px;" value="${currentOvertime}" min="0">
              </div>
              <div>
                <label class="form-label">Adjustment Note</label>
                <input type="text" id="wfEditNote" class="form-control" style="padding-left:12px;" placeholder="e.g. Night highway allowance">
              </div>
            </div>
            <button type="button" class="btn btn-secondary btn-sm" id="wfUpdateFeeBtn" style="margin-top:10px;">
              <i class="fa-solid fa-indian-rupee-sign"></i> Update Driver Fee
            </button>
          </div>
        ` : ''}

        ${Array.isArray(r.assignmentHistory) && r.assignmentHistory.length > 0 ? `
          <div style="margin-bottom:16px;">
            <div style="font-size:0.8rem;font-weight:700;text-transform:uppercase;color:var(--text-muted);margin-bottom:8px;">Driver Assignment History</div>
            <div style="display:flex;flex-direction:column;gap:8px;">
              ${r.assignmentHistory.map((a) => `
                <div style="padding:10px 12px;background:rgba(255,255,255,0.03);border:1px solid var(--border-color);border-radius:10px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;font-size:0.82rem;">
                  <div>
                    <strong>${escapeHtml(a.driverId?.fullName || 'Driver')}</strong> (${escapeHtml(a.assignmentCode)})
                    • Fee: <strong>${formatINR(a.proposedFee)}</strong>
                    ${a.declineReason ? `<div style="color:#f87171;font-size:0.76rem;">Reason: ${escapeHtml(a.declineReason)}</div>` : ''}
                  </div>
                  ${renderStatusBadge(a.assignmentStatus)}
                </div>
              `).join('')}
            </div>
          </div>
        ` : ''}

        <div>
          <div style="font-size:0.8rem;font-weight:700;text-transform:uppercase;color:var(--text-muted);margin-bottom:6px;">Booking Timeline</div>
          ${renderTimeline(r.statusTimeline)}
        </div>
      `;

      // Bind handlers
      const approveBtn = document.getElementById('wfApproveBtn');
      if (approveBtn) {
        approveBtn.addEventListener('click', async () => {
          await quickApprove(r._id);
          await openDetailModal(r._id);
        });
      }

      const rejectBtn = document.getElementById('wfRejectBtn');
      if (rejectBtn) {
        rejectBtn.addEventListener('click', async () => {
          const reason = document.getElementById('wfRejectReason').value.trim();
          if (!reason) {
            notify('Please enter a rejection reason.', 'danger');
            return;
          }
          try {
            const resp = await global.CarEaseAPI.request(`/api/reservations/${r._id}/reject`, {
              method: 'PATCH',
              body: JSON.stringify({ rejectionReason: reason })
            });
            notify(resp.message, 'warning');
            await loadRequests();
            if (typeof onMutated === 'function') await onMutated();
            await openDetailModal(r._id);
          } catch (err) {
            notify(err.message, 'danger');
          }
        });
      }

      // Driver card selection & fee preview
      const driverCards = document.querySelectorAll('#wfAvailDriversGrid .driver-pick-card');
      const feeTypeEl = document.getElementById('wfFeeType');
      const feeRateEl = document.getElementById('wfFeeRate');
      const allowanceEl = document.getElementById('wfAllowance');
      const overtimeEl = document.getElementById('wfOvertime');
      const previewEl = document.getElementById('wfProposedPreview');

      const updateFeePreview = () => {
        if (!previewEl || !feeRateEl) return;
        const rate = Number(feeRateEl.value) || 0;
        const base = feeTypeEl.value === 'FIXED_TRIP' ? rate : rate * r.days;
        const total = Math.max(0, Math.round(base + (Number(allowanceEl.value) || 0) + (Number(overtimeEl.value) || 0)));
        previewEl.textContent = formatINR(total);
        const lbl = document.getElementById('wfRateLabel');
        if (lbl) lbl.textContent = feeTypeEl.value === 'FIXED_TRIP' ? 'Fixed Trip Fee (₹ INR)' : 'Daily Rate (₹ INR)';
      };

      if (feeTypeEl) {
        feeTypeEl.addEventListener('change', updateFeePreview);
        feeRateEl.addEventListener('input', updateFeePreview);
        allowanceEl.addEventListener('input', updateFeePreview);
        overtimeEl.addEventListener('input', updateFeePreview);
        updateFeePreview();
      }

      driverCards.forEach((card) => {
        card.addEventListener('click', () => {
          driverCards.forEach((c) => c.classList.remove('selected'));
          card.classList.add('selected');
          selectedDriverId = card.getAttribute('data-driver-id');
          if (feeTypeEl?.value === 'PER_DAY' && feeRateEl) {
            feeRateEl.value = card.getAttribute('data-rate') || '1200';
            updateFeePreview();
          }
        });
      });

      const sendBtn = document.getElementById('wfSendDriverBtn');
      if (sendBtn) {
        sendBtn.addEventListener('click', async () => {
          if (!selectedDriverId) {
            notify('Please select an available driver first.', 'danger');
            return;
          }
          const feePreviewText = previewEl ? previewEl.textContent : '';
          if (!confirm(`Send assignment request to this driver with proposed fee ${feePreviewText}?`)) return;

          try {
            const isFixed = feeTypeEl.value === 'FIXED_TRIP';
            const resp = await global.CarEaseAPI.request(`/api/reservations/${r._id}/assign-driver`, {
              method: 'POST',
              body: JSON.stringify({
                driverId: selectedDriverId,
                feeType: feeTypeEl.value,
                dailyRate: isFixed ? 0 : Number(feeRateEl.value),
                fixedFee: isFixed ? Number(feeRateEl.value) : 0,
                additionalAllowance: Number(allowanceEl.value) || 0,
                overtimeFee: Number(overtimeEl.value) || 0
              })
            });
            notify(resp.message, 'success');
            await loadRequests();
            if (typeof onMutated === 'function') await onMutated();
            await openDetailModal(r._id);
          } catch (err) {
            notify(err.message, 'danger');
          }
        });
      }

      const updateFeeBtn = document.getElementById('wfUpdateFeeBtn');
      if (updateFeeBtn && r.currentAssignment) {
        updateFeeBtn.addEventListener('click', async () => {
          try {
            const resp = await global.CarEaseAPI.request(`/api/assignments/${r.currentAssignment._id}/fee`, {
              method: 'PATCH',
              body: JSON.stringify({
                feeType: 'PER_DAY',
                dailyRate: Number(document.getElementById('wfEditRate').value),
                additionalAllowance: Number(document.getElementById('wfEditAllow').value) || 0,
                overtimeFee: Number(document.getElementById('wfEditOvertime').value) || 0,
                adjustmentNote: document.getElementById('wfEditNote').value.trim()
              })
            });
            notify(resp.message, resp.reapprovalRequired ? 'warning' : 'success');
            await loadRequests();
            if (typeof onMutated === 'function') await onMutated();
            await openDetailModal(r._id);
          } catch (err) {
            notify(err.message, 'danger');
          }
        });
      }
    }

    document.querySelector(searchSelector)?.addEventListener('input', renderTable);
    document.querySelector(filterSelector)?.addEventListener('change', renderTable);

    return { loadRequests, renderTable, openDetailModal };
  }

  global.CarEaseRequestManager = { create: createRequestManager };
})(window);
