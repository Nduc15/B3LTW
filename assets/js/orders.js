/**
 * ORDERS.JS — Đơn vận chuyển
 * -------------------------------------------------------------
 * - Bảng đơn (admin: toàn bộ, khách hàng: đơn của mình)
 * - Admin: phân công tài xế, hoàn tất, huỷ đơn
 * - Khách hàng: tạo đơn từ form "Đặt chuyến", huỷ đơn đang chờ
 */
(function () {
    'use strict';

    const { api, toast, icon, confirm: confirmDialog, escapeHtml, debounce, money, dateTime, initials, setBusy } = window.UI;

    const ROLE = window.UI.cfg.role;

    const STATUS = {
        pending: { label: 'Chờ điều phối', tone: 'is-info' },
        delivering: { label: 'Đang giao', tone: 'is-warn' },
        completed: { label: 'Hoàn tất', tone: 'is-ok' },
        cancelled: { label: 'Đã huỷ', tone: 'is-mute' }
    };

    const state = {
        status: '',
        keyword: '',
        controller: null,
        loadedOnce: false,
        table: null,
        tbody: null,
        columns: 8
    };

    document.addEventListener('DOMContentLoaded', () => {
        initList();
        initBooking();
    });

    /* =========================================================
     * 1. DANH SÁCH ĐƠN
     * ======================================================= */
    function initList() {
        const table = document.querySelector('[data-order-table]');
        const tbody = document.getElementById('orderRows');
        if (!table || !tbody) return;

        state.table = table;
        state.tbody = tbody;
        state.mode = table.dataset.orderTable;
        state.columns = state.mode === 'customer' ? 7 : 8;

        const tabs = document.getElementById('orderTabs');
        if (tabs) {
            tabs.addEventListener('click', (event) => {
                const tab = event.target.closest('.tab');
                if (!tab) return;
                tabs.querySelectorAll('.tab').forEach((el) => el.classList.toggle('is-active', el === tab));
                state.status = tab.dataset.status || '';
                loadOrders();
            });
        }

        const search = document.getElementById('orderSearch');
        const searchWrap = document.getElementById('orderSearchWrap');
        const searchClear = document.getElementById('orderSearchClear');

        if (search) {
            const run = debounce(() => {
                state.keyword = search.value.trim();
                loadOrders();
            }, 300);

            search.addEventListener('input', () => {
                searchWrap.classList.toggle('is-filled', search.value !== '');
                run();
            });

            search.addEventListener('keydown', (event) => {
                if (event.key === 'Escape') {
                    event.preventDefault();
                    search.value = '';
                    searchWrap.classList.remove('is-filled');
                    state.keyword = '';
                    loadOrders();
                }
            });
        }

        if (searchClear && search) {
            searchClear.addEventListener('click', () => {
                search.value = '';
                searchWrap.classList.remove('is-filled');
                state.keyword = '';
                loadOrders();
                search.focus();
            });
        }

        const reload = document.getElementById('btnReloadOrders');
        if (reload) {
            reload.addEventListener('click', () => {
                loadOrders();
                toast('Đã làm mới danh sách đơn.', 'info', 2000);
            });
        }

        tbody.addEventListener('click', handleTableClick);

        const assignForm = document.getElementById('assignForm');
        if (assignForm) assignForm.addEventListener('submit', submitAssign);

        loadOrders();
    }

    async function loadOrders(options = {}) {
        const silent = options.silent === true;

        if (state.controller) state.controller.abort();
        state.controller = new AbortController();

        if (silent || state.loadedOnce) state.tbody.classList.add('is-loading');

        try {
            const res = await api('api/orders.php', {
                params: { action: 'list', status: state.status, keyword: state.keyword },
                signal: state.controller.signal
            });

            renderOrders(res.data || []);
            updateCounts(res.counts);
            state.loadedOnce = true;
        } catch (error) {
            if (error.name === 'AbortError') return;

            state.tbody.innerHTML = `
                <tr>
                    <td colspan="${state.columns}">
                        <div class="empty">
                            <span class="empty-icon">${icon('alert', 18)}</span>
                            <p class="empty-title">Không tải được danh sách đơn</p>
                            <p class="empty-text">${escapeHtml(error.message)}</p>
                        </div>
                    </td>
                </tr>`;
        } finally {
            state.tbody.classList.remove('is-loading');
        }
    }

    function updateCounts(counts) {
        if (!counts) return;
        document.querySelectorAll('[data-count]').forEach((el) => {
            const key = el.dataset.count;
            if (counts[key] !== undefined) el.textContent = counts[key];
        });
    }

    function renderOrders(orders) {
        if (!orders.length) {
            state.tbody.innerHTML = `
                <tr>
                    <td colspan="${state.columns}">
                        <div class="empty">
                            <span class="empty-icon">${icon('package', 18)}</span>
                            <p class="empty-title">Chưa có đơn nào</p>
                            <p class="empty-text">${ROLE === 'admin'
                                ? 'Đơn mới từ khách hàng sẽ xuất hiện ở đây.'
                                : 'Vào mục “Đặt chuyến” để tạo đơn giao hàng đầu tiên.'}</p>
                        </div>
                    </td>
                </tr>`;
            return;
        }

        state.tbody.innerHTML = orders.map(orderRow).join('');
    }

    function orderRow(order) {
        const meta = STATUS[order.status] || { label: order.status, tone: 'is-mute' };

        const customerCell = state.mode === 'admin'
            ? `<td class="col-customer">${escapeHtml(order.customer_name || '—')}</td>`
            : '';

        let shipperCell;

        if (order.shipper_name) {
            shipperCell = `<div class="stack">
                   <span class="strong">${escapeHtml(order.shipper_name)}${order.shipper_deleted
                        ? ' <span class="sub">(đã xoá)</span>' : ''}</span>
                   <span class="sub">${escapeHtml(order.shipper_phone || '')}</span>
               </div>`;
        } else if (order.preferred_shipper_name) {
            const label = state.mode === 'admin' ? 'Khách yêu cầu' : 'Bạn đã yêu cầu';
            shipperCell = `<div class="stack">
                   <span class="sub">${label}</span>
                   <span class="strong">${escapeHtml(order.preferred_shipper_name)}${order.preferred_shipper_deleted
                        ? ' <span class="sub">(đã xoá)</span>' : ''}</span>
               </div>`;
        } else {
            shipperCell = '<span class="status-chip is-mute chip-static">Chưa phân công</span>';
        }

        return `
            <tr data-id="${order.id}"
                data-preferred="${order.preferred_shipper_id || 0}"
                data-preferred-name="${escapeHtml(order.preferred_shipper_name || '')}">
                <td><span class="mono">${escapeHtml(order.order_code)}</span></td>
                ${customerCell}
                <td>
                    <div class="route">
                        <span title="${escapeHtml(order.sender_address)}">${escapeHtml(order.sender_address)}</span>
                        <span class="sub" title="${escapeHtml(order.receiver_address)}">→ ${escapeHtml(order.receiver_address)}</span>
                    </div>
                </td>
                <td>${shipperCell}</td>
                <td class="num">${money(order.shipping_fee)}</td>
                <td><span class="status-chip ${meta.tone} chip-static">${meta.label}</span></td>
                <td class="col-date sub">${dateTime(order.created_at)}</td>
                <td class="col-actions">
                    <div class="cell-actions">${rowActions(order)}</div>
                </td>
            </tr>`;
    }

    function rowActions(order) {
        if (ROLE === 'admin') {
            if (order.status === 'pending') {
                const label = order.preferred_shipper_id ? 'Xác nhận' : 'Phân công';
                const iconName = order.preferred_shipper_id ? 'check' : 'truck';
                return `<button type="button" class="btn btn-secondary btn-sm" data-order-action="assign" data-id="${order.id}">
                            ${icon(iconName, 14)} ${label}
                        </button>`;
            }
            if (order.status === 'delivering') {
                return `
                    <button type="button" class="icon-btn" data-order-action="assign" data-id="${order.id}"
                            title="Đổi tài xế" aria-label="Đổi tài xế">${icon('truck', 15)}</button>
                    <button type="button" class="icon-btn" data-order-action="complete" data-id="${order.id}"
                            title="Hoàn tất đơn" aria-label="Hoàn tất đơn">${icon('check', 15)}</button>
                    <button type="button" class="icon-btn is-danger" data-order-action="cancel" data-id="${order.id}"
                            title="Huỷ đơn" aria-label="Huỷ đơn">${icon('x', 15)}</button>`;
            }
            return '';
        }

        if (order.status === 'pending') {
            return `<button type="button" class="btn btn-secondary btn-sm" data-order-action="cancel" data-id="${order.id}">
                        ${icon('x', 14)} Huỷ đơn
                    </button>`;
        }

        return '';
    }

    function handleTableClick(event) {
        const button = event.target.closest('[data-order-action]');
        if (!button) return;

        const id = Number(button.dataset.id);
        const row = button.closest('tr');

        switch (button.dataset.orderAction) {
            case 'assign':
                openAssignDialog(id, row);
                break;
            case 'complete':
                completeOrder(id, row);
                break;
            case 'cancel':
                cancelOrder(id, row);
                break;
            default:
                break;
        }
    }

    async function completeOrder(id) {
        const code = rowCode(id);

        const ok = await confirmDialog({
            title: 'Hoàn tất đơn hàng',
            html: `Xác nhận đơn <strong>${escapeHtml(code)}</strong> đã giao xong? `
                + 'Tài xế sẽ được cộng 1 lượt giao và trở về trạng thái Đang rảnh.',
            confirmLabel: 'Hoàn tất đơn',
            danger: false
        });
        if (!ok) return;

        try {
            const res = await api('api/orders.php', {
                method: 'POST',
                body: formDataOf({ action: 'update_status', id, status: 'completed' })
            });
            toast(res.message, 'ok');
            loadOrders({ silent: true });
        } catch (error) {
            toast(error.message, 'bad');
        }
    }

    async function cancelOrder(id) {
        const code = rowCode(id);

        const ok = await confirmDialog({
            title: 'Huỷ đơn hàng',
            html: `Huỷ đơn <strong>${escapeHtml(code)}</strong>? Tài xế sẽ được giải phóng khỏi chuyến này.`,
            confirmLabel: 'Huỷ đơn',
            danger: true
        });
        if (!ok) return;

        try {
            const res = await api('api/orders.php', {
                method: 'POST',
                body: formDataOf({ action: 'cancel', id })
            });
            toast(res.message, 'ok');
            loadOrders({ silent: true });
        } catch (error) {
            toast(error.message, 'bad');
        }
    }

    function rowCode(id) {
        const row = state.tbody.querySelector(`tr[data-id="${id}"]`);
        const code = row ? row.querySelector('.mono') : null;
        return code ? code.textContent.trim() : `#${id}`;
    }

    /* =========================================================
     * 2. PHÂN CÔNG TÀI XẾ (admin)
     * ======================================================= */
    async function openAssignDialog(id, row) {
        const dialog = document.getElementById('assignDialog');
        const select = document.getElementById('assignShipper');
        const orderIdInput = document.getElementById('assignOrderId');
        const summary = document.getElementById('assignSummary');
        const saveBtn = document.getElementById('btnAssign');

        if (!dialog || !select) return;

        const preferredId = Number((row && row.dataset.preferred) || 0);
        const preferredName = (row && row.dataset.preferredName) || '';

        document.getElementById('assignTitle').textContent = preferredId
            ? 'Xác nhận điều phối'
            : 'Phân công tài xế';
        orderIdInput.value = id;
        saveBtn.textContent = preferredId ? 'Xác nhận giao' : 'Phân công';
        clearAssignErrors();

        const route = row ? row.querySelector('.route') : null;
        summary.textContent = (route
            ? `${rowCode(id)} · ${route.querySelector('span').textContent.trim()} → ${route.querySelectorAll('span')[1].textContent.replace('→', '').trim()}`
            : rowCode(id)) + (preferredName ? ` · Khách yêu cầu: ${preferredName}` : '');

        select.innerHTML = '<option value="">Đang tải danh sách tài xế…</option>';
        window.UI.openDialog('assignDialog');

        try {
            const res = await api('api/shippers.php', { params: { action: 'available' } });
            const drivers = res.data || [];

            if (!drivers.length) {
                select.innerHTML = '<option value="">Không có tài xế nào đang rảnh</option>';
                return;
            }

            select.innerHTML = '<option value="">— Chọn tài xế —</option>' + drivers.map((driver) => `
                <option value="${driver.id}">
                    ${escapeHtml(driver.fullname)} · ${escapeHtml(driver.vehicle_type)} · ${escapeHtml(driver.operating_area)}
                </option>`).join('');

            if (preferredId) {
                const option = select.querySelector(`option[value="${preferredId}"]`);
                if (option) {
                    select.value = String(preferredId);
                } else {
                    summary.textContent += ' · Tài xế khách yêu cầu hiện không rảnh';
                }
            }
        } catch (error) {
            select.innerHTML = '<option value="">Không tải được danh sách tài xế</option>';
            toast(error.message, 'bad');
        }
    }

    async function submitAssign(event) {
        event.preventDefault();

        const form = event.target;
        const select = document.getElementById('assignShipper');
        const saveBtn = document.getElementById('btnAssign');
        const shipperId = Number(select.value);

        clearAssignErrors();

        if (!shipperId) {
            showAssignError('shipper_id', 'Vui lòng chọn một tài xế.');
            return;
        }

        setBusy(saveBtn, true, 'Đang xác nhận…');

        try {
            const res = await api('api/orders.php', {
                method: 'POST',
                body: formDataOf({
                    action: 'assign',
                    id: Number(form.elements.id.value),
                    shipper_id: shipperId
                })
            });

            window.UI.closeDialog('assignDialog');
            toast(res.message, 'ok');
            loadOrders({ silent: true });
        } catch (error) {
            if (error.field) {
                showAssignError(error.field, error.message);
            } else {
                showAssignError('form', error.message);
            }
            toast(error.message, 'bad');
        } finally {
            setBusy(saveBtn, false);
        }
    }

    function clearAssignErrors() {
        document.querySelectorAll('#assignForm .field-error').forEach((el) => {
            el.textContent = '';
            el.classList.remove('is-shown');
        });
        document.querySelectorAll('#assignForm .select').forEach((el) => el.classList.remove('is-invalid'));
    }

    function showAssignError(field, message) {
        const slot = document.querySelector(`#assignForm [data-error-for="${field}"]`);
        if (slot) {
            slot.textContent = message;
            slot.classList.add('is-shown');
        }
        const input = document.querySelector(`#assignForm [name="${field}"]`);
        if (input) input.classList.add('is-invalid');
    }

    /* =========================================================
     * 3. ĐẶT CHUYẾN (khách hàng)
     * ======================================================= */
    function updateFeePreview() {
        const select = document.getElementById('orderShipper');
        const feeEl = document.getElementById('feePreview');
        if (!select || !feeEl) return;

        const option = select.selectedOptions[0];
        const fee = Number((option && option.dataset.fee) || feeEl.dataset.defaultFee || 0);
        feeEl.textContent = money(fee);
    }

    async function fillDriverOptions(select, selectedId) {
        select.innerHTML = '<option value="">Đang tải danh sách tài xế…</option>';

        try {
            const res = await api('api/shippers.php', { params: { action: 'available' } });
            const drivers = res.data || [];

            select.innerHTML = '<option value="0">Để hệ thống tự điều phối</option>' + drivers.map((driver) => `
                <option value="${driver.id}" data-fee="${Number(driver.fee) || 0}">
                    ${escapeHtml(driver.fullname)} · ${escapeHtml(driver.vehicle_type)} · ${money(driver.fee)}
                </option>`).join('');

            if (selectedId && drivers.some((driver) => String(driver.id) === String(selectedId))) {
                select.value = String(selectedId);
            }
        } catch (error) {
            select.innerHTML = '<option value="0">Để hệ thống tự điều phối</option>';
            toast(error.message, 'bad');
        }

        updateFeePreview();
    }

    function initBooking() {
        const form = document.getElementById('orderForm');
        if (!form) return;

        const select = document.getElementById('orderShipper');
        const submitBtn = document.getElementById('btnCreateOrder');

        if (select) select.addEventListener('change', updateFeePreview);

        document.querySelectorAll('[data-book]').forEach((button) => {
            button.addEventListener('click', () => openBooking(Number(button.dataset.book) || 0));
        });

        const newBtn = document.getElementById('btnNewOrder');
        if (newBtn) newBtn.addEventListener('click', () => openBooking(0));

        form.addEventListener('submit', async (event) => {
            event.preventDefault();
            clearBookingErrors();

            const payload = new FormData(form);

            setBusy(submitBtn, true, 'Đang tạo đơn…');

            try {
                const res = await api('api/orders.php', { method: 'POST', body: payload });

                window.UI.closeDialog('orderDialog');
                form.reset();
                updateFeePreview();
                toast(res.message, 'ok', 6000);

                // Tài xế vừa nhận đơn không còn "rảnh" → gỡ thẻ khỏi danh sách tại chỗ
                const bookedId = res.data && res.data.shipper_id;
                if (bookedId) {
                    const card = document.querySelector(`[data-driver-id="${bookedId}"]`);
                    if (card) {
                        card.style.transition = 'opacity .25s ease, transform .25s ease';
                        card.style.opacity = '0';
                        card.style.transform = 'translateY(-6px)';
                        window.setTimeout(() => card.remove(), 250);
                    }
                }
            } catch (error) {
                if (error.field === 'shipper_id') {
                    // Tài xế vừa bận: làm mới danh sách để chọn người khác
                    fillDriverOptions(select, 0);
                }
                if (error.field) {
                    showBookingError(error.field, error.message);
                } else {
                    showBookingError('form', error.message);
                }
                toast(error.message, 'bad');
            } finally {
                setBusy(submitBtn, false);
            }
        });
    }

    async function openBooking(shipperId) {
        const form = document.getElementById('orderForm');
        const select = document.getElementById('orderShipper');

        if (!form || !select) return;

        form.reset();
        clearBookingErrors();
        document.getElementById('orderDialogTitle').textContent = shipperId
            ? 'Đặt chuyến với tài xế đã chọn'
            : 'Đặt chuyến giao hàng';

        window.UI.openDialog('orderDialog');
        await fillDriverOptions(select, shipperId);
        form.elements.sender_address.focus();
    }

    function clearBookingErrors() {
        document.querySelectorAll('#orderForm .field-error').forEach((el) => {
            el.textContent = '';
            el.classList.remove('is-shown');
        });
        document.querySelectorAll('#orderForm .input, #orderForm .select, #orderForm .textarea')
            .forEach((el) => el.classList.remove('is-invalid'));
    }

    function showBookingError(field, message) {
        const slot = document.querySelector(`#orderForm [data-error-for="${field}"]`);
        if (slot) {
            slot.textContent = message;
            slot.classList.add('is-shown');
        }
        const input = document.querySelector(`#orderForm [name="${field}"]`);
        if (input) {
            input.classList.add('is-invalid');
            input.focus();
        }
    }

    function formDataOf(values) {
        const data = new FormData();
        Object.entries(values).forEach(([key, value]) => data.append(key, value));
        return data;
    }
})();
