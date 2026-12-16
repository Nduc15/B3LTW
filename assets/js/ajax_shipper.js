/**
 * AJAX_SHIPPER.JS — Module Quản lý Người vận chuyển (Admin)
 * -------------------------------------------------------------
 * CRUD + lọc + đổi trạng thái, toàn bộ qua Fetch API, không tải lại trang.
 * Kỹ thuật: debounce 300ms, AbortController (huỷ request cũ), event delegation,
 * cập nhật DOM tại chỗ và toast thông báo.
 */
(function () {
    'use strict';

    const { api, toast, icon, confirm: confirmDialog, escapeHtml, debounce, initials, setBusy } = window.UI;

    const STATUS_LABEL = {
        available: 'Đang rảnh',
        delivering: 'Đang giao',
        inactive: 'Tạm nghỉ'
    };

    const state = {
        keyword: '',
        status: '',
        area: '',
        loading: false,
        loadedOnce: false,
        controller: null
    };

    let els = {};

    document.addEventListener('DOMContentLoaded', init);

    function init() {
        els = {
            tbody: document.getElementById('shipperRows'),
            searchWrap: document.getElementById('searchWrap'),
            search: document.getElementById('searchInput'),
            searchClear: document.getElementById('searchClear'),
            statusFilter: document.getElementById('statusFilter'),
            areaFilter: document.getElementById('areaFilter'),
            areaOptions: document.getElementById('areaOptions'),
            reload: document.getElementById('btnReload'),
            add: document.getElementById('btnAddShipper'),
            count: document.getElementById('resultCount'),
            dialog: document.getElementById('shipperDialog'),
            form: document.getElementById('shipperForm'),
            formAction: document.getElementById('formAction'),
            formId: document.getElementById('shipperId'),
            dialogTitle: document.getElementById('shipperDialogTitle'),
            save: document.getElementById('btnSave'),
            statusSelect: document.getElementById('status'),
            statusHint: document.getElementById('statusHint'),
            statusLocked: document.getElementById('statusLocked'),
            statTotal: document.getElementById('statTotal'),
            statAvailable: document.getElementById('statAvailable'),
            statDelivering: document.getElementById('statDelivering'),
            statInactive: document.getElementById('statInactive')
        };

        if (!els.tbody) return;

        bindEvents();
        loadAreas();
        loadShippers();

        // Phím tắt "/" để tìm kiếm nhanh
        document.addEventListener('keydown', (event) => {
            if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey) return;
            const target = event.target;
            const typing = target instanceof HTMLElement
                && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
            if (typing) return;
            event.preventDefault();
            els.search.focus();
            els.search.select();
        });
    }

    /* ---------------------------------------------------------
     * Sự kiện
     * ------------------------------------------------------- */
    function bindEvents() {
        const runSearch = debounce(() => {
            state.keyword = els.search.value.trim();
            loadShippers();
        }, 300);

        els.search.addEventListener('input', () => {
            els.searchWrap.classList.toggle('is-filled', els.search.value !== '');
            runSearch();
        });

        els.search.addEventListener('keydown', (event) => {
            if (event.key === 'Escape') {
                event.preventDefault();
                clearSearch();
            }
        });

        els.searchClear.addEventListener('click', clearSearch);

        els.statusFilter.addEventListener('change', () => {
            state.status = els.statusFilter.value;
            loadShippers();
        });

        els.areaFilter.addEventListener('change', () => {
            state.area = els.areaFilter.value;
            loadShippers();
        });

        els.reload.addEventListener('click', () => {
            loadAreas();
            loadShippers();
            toast('Đã làm mới danh sách.', 'info', 2000);
        });

        els.add.addEventListener('click', openAddModal);

        els.form.addEventListener('submit', handleSubmit);

        // Ủy quyền sự kiện cho các nút trong bảng
        els.tbody.addEventListener('click', (event) => {
            const button = event.target.closest('[data-action]');
            if (!button) return;

            const row = button.closest('tr');
            const id = Number(button.dataset.id);
            const name = row ? row.dataset.name : '';

            switch (button.dataset.action) {
                case 'edit':
                    openEditModal(id);
                    break;
                case 'delete':
                    askDelete(id, name);
                    break;
                case 'toggle':
                    toggleStatus(button, id, button.dataset.status);
                    break;
                case 'retry':
                    loadShippers();
                    break;
                default:
                    break;
            }
        });
    }

    function clearSearch() {
        if (els.search.value === '') return;
        els.search.value = '';
        els.searchWrap.classList.remove('is-filled');
        state.keyword = '';
        loadShippers();
        els.search.focus();
    }

    /* ---------------------------------------------------------
     * Tải dữ liệu
     * ------------------------------------------------------- */
    async function loadAreas() {
        try {
            const res = await api('api/shippers.php', { params: { action: 'areas' } });
            const areas = Array.isArray(res.data) ? res.data : [];

            const currentArea = els.areaFilter.value;

            els.areaFilter.innerHTML = '<option value="">Mọi khu vực</option>'
                + areas.map((area) => `<option value="${escapeHtml(area)}">${escapeHtml(area)}</option>`).join('');

            if (currentArea && areas.includes(currentArea)) {
                els.areaFilter.value = currentArea;
            } else if (currentArea) {
                els.areaFilter.value = '';
                state.area = '';
            }

            els.areaOptions.innerHTML = areas
                .map((area) => `<option value="${escapeHtml(area)}"></option>`)
                .join('');
        } catch (error) {
            // Không chặn trang nếu riêng danh sách khu vực lỗi
            console.warn('Không tải được danh sách khu vực:', error.message);
        }
    }

    async function loadShippers(options = {}) {
        const silent = options.silent === true;

        if (state.controller) state.controller.abort();
        state.controller = new AbortController();

        if (silent || state.loadedOnce) {
            els.tbody.classList.add('is-loading');
        }

        state.loading = true;

        try {
            const res = await api('api/shippers.php', {
                params: {
                    action: 'list',
                    keyword: state.keyword,
                    status: state.status,
                    area: state.area
                },
                signal: state.controller.signal
            });

            renderRows(res.data || []);
            updateStats(res.stats);
            updateCount(res.count || 0, res.stats ? res.stats.total : null);
            state.loadedOnce = true;
        } catch (error) {
            if (error.name === 'AbortError') return;

            els.tbody.innerHTML = `
                <tr>
                    <td colspan="8">
                        <div class="empty">
                            <span class="empty-icon">${icon('alert', 18)}</span>
                            <p class="empty-title">Không tải được danh sách</p>
                            <p class="empty-text">${escapeHtml(error.message)}</p>
                            <p style="margin-top:12px">
                                <button type="button" class="btn btn-secondary btn-sm" data-action="retry">Thử lại</button>
                            </p>
                        </div>
                    </td>
                </tr>`;
        } finally {
            state.loading = false;
            els.tbody.classList.remove('is-loading');
        }
    }

    /* ---------------------------------------------------------
     * Render
     * ------------------------------------------------------- */
    function rowHtml(shipper) {
        const status = shipper.status;
        const tone = status === 'available' ? 'is-ok' : (status === 'delivering' ? 'is-warn' : 'is-mute');
        const label = STATUS_LABEL[status] || status;
        const locked = status === 'delivering' || Number(shipper.active_orders) > 0;
        const rating = Number(shipper.rating || 0).toFixed(1);

        const toggleAttrs = locked
            ? 'disabled title="Tài xế đang có đơn chưa hoàn tất"'
            : 'title="Bấm để đổi giữa Đang rảnh và Tạm nghỉ"';

        return `
            <tr data-id="${shipper.id}" data-name="${escapeHtml(shipper.fullname)}">
                <td class="col-id"><span class="id">#${String(shipper.id).padStart(2, '0')}</span></td>
                <td>
                    <div class="person">
                        <span class="avatar">${escapeHtml(initials(shipper.fullname))}</span>
                        <span class="person-text">
                            <strong>${escapeHtml(shipper.fullname)}</strong>
                            <span class="sub">CCCD ${escapeHtml(shipper.identity_card || '—')}</span>
                        </span>
                    </div>
                </td>
                <td class="col-contact">
                    <div class="stack">
                        <span class="strong">${escapeHtml(shipper.phone)}</span>
                        <span class="sub">${shipper.email ? escapeHtml(shipper.email) : 'Chưa có email'}</span>
                    </div>
                </td>
                <td class="col-vehicle">
                    <div class="stack">
                        <span>${escapeHtml(shipper.vehicle_type)}</span>
                        <span class="sub"><span class="plate">${escapeHtml(shipper.license_plate)}</span></span>
                    </div>
                </td>
                <td class="col-area"><span class="area">${escapeHtml(shipper.operating_area)}</span></td>
                <td class="col-reputation">
                    <div class="stack">
                        <span class="rating">${icon('star', 12)} ${rating}</span>
                        <span class="sub">${Number(shipper.total_orders) || 0} đơn</span>
                    </div>
                </td>
                <td>
                    <button type="button" class="status-chip ${tone}" data-action="toggle" data-id="${shipper.id}"
                            data-status="${escapeHtml(status)}" ${toggleAttrs}>${escapeHtml(label)}</button>
                </td>
                <td class="col-actions">
                    <div class="cell-actions">
                        <button type="button" class="icon-btn" data-action="edit" data-id="${shipper.id}"
                                title="Sửa hồ sơ" aria-label="Sửa hồ sơ ${escapeHtml(shipper.fullname)}">
                            ${icon('edit', 15)}
                        </button>
                        <button type="button" class="icon-btn is-danger" data-action="delete" data-id="${shipper.id}"
                                title="Xoá tài xế" aria-label="Xoá ${escapeHtml(shipper.fullname)}">
                            ${icon('trash', 15)}
                        </button>
                    </div>
                </td>
            </tr>`;
    }

    function renderRows(shippers) {
        if (!shippers.length) {
            els.tbody.innerHTML = `
                <tr>
                    <td colspan="8">
                        <div class="empty">
                            <span class="empty-icon">${icon('users', 18)}</span>
                            <p class="empty-title">Không có tài xế nào khớp bộ lọc</p>
                            <p class="empty-text">Thử xoá từ khoá tìm kiếm hoặc chọn khu vực khác.</p>
                        </div>
                    </td>
                </tr>`;
            return;
        }

        els.tbody.innerHTML = shippers.map(rowHtml).join('');
    }

    function replaceRow(shipper) {
        const current = els.tbody.querySelector(`tr[data-id="${shipper.id}"]`);
        if (!current) return;
        current.insertAdjacentHTML('beforebegin', rowHtml(shipper));
        current.remove();
    }

    function updateStats(stats) {
        if (!stats) return;
        if (els.statTotal) els.statTotal.textContent = stats.total;
        if (els.statAvailable) els.statAvailable.textContent = stats.available_count;
        if (els.statDelivering) els.statDelivering.textContent = stats.delivering_count;
        if (els.statInactive) els.statInactive.textContent = stats.inactive_count;
    }

    function updateCount(shown, total) {
        if (!els.count) return;
        els.count.textContent = total === null || total === undefined
            ? `${shown} tài xế`
            : `${shown}/${total} tài xế`;
    }

    /* ---------------------------------------------------------
     * Thêm / Sửa
     * ------------------------------------------------------- */
    function clearErrors() {
        els.form.querySelectorAll('.field-error').forEach((el) => {
            el.textContent = '';
            el.classList.remove('is-shown');
        });
        els.form.querySelectorAll('.input, .select').forEach((el) => el.classList.remove('is-invalid'));
    }

    function showErrors(errors) {
        Object.entries(errors).forEach(([field, message]) => {
            const slot = els.form.querySelector(`[data-error-for="${field}"]`);
            if (slot) {
                slot.textContent = message;
                slot.classList.add('is-shown');
            }
            const input = els.form.querySelector(`[name="${field}"]`);
            if (input) input.classList.add('is-invalid');
        });

        const firstInvalid = els.form.querySelector('.is-invalid');
        if (firstInvalid) firstInvalid.focus();
    }

    function validateForm(data) {
        const errors = {};
        const fullname = String(data.get('fullname') || '').trim();
        const phone = String(data.get('phone') || '').replace(/[^0-9]/g, '');
        const identity = String(data.get('identity_card') || '').replace(/[^0-9]/g, '');
        const plate = String(data.get('license_plate') || '').trim();
        const area = String(data.get('operating_area') || '').trim();
        const email = String(data.get('email') || '').trim();

        if (fullname.length < 2) errors.fullname = 'Vui lòng nhập họ tên (ít nhất 2 ký tự).';
        if (!/^0\d{9,10}$/.test(phone)) errors.phone = 'SĐT gồm 10–11 chữ số, bắt đầu bằng 0.';
        if (!/^\d{9,12}$/.test(identity)) errors.identity_card = 'CCCD/CMND gồm 9–12 chữ số.';
        if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.email = 'Email không đúng định dạng.';
        if (plate.length < 5) errors.license_plate = 'Biển số xe ít nhất 5 ký tự.';
        if (area.length < 2) errors.operating_area = 'Vui lòng nhập khu vực hoạt động.';

        return errors;
    }

    function openAddModal() {
        els.form.reset();
        clearErrors();
        els.formAction.value = 'create';
        els.formId.value = '';
        els.dialogTitle.textContent = 'Thêm người vận chuyển';
        els.save.textContent = 'Lưu hồ sơ';
        els.statusSelect.disabled = false;
        els.statusLocked.hidden = true;
        els.statusHint.hidden = false;
        els.statusSelect.value = 'available';

        window.UI.openDialog('shipperDialog');
        els.form.querySelector('#fullname').focus();
    }

    async function openEditModal(id) {
        els.form.reset();
        clearErrors();
        els.dialogTitle.textContent = 'Đang tải hồ sơ…';
        els.save.textContent = 'Lưu thay đổi';
        window.UI.openDialog('shipperDialog');

        try {
            const res = await api('api/shippers.php', { params: { action: 'get', id } });
            const shipper = res.data;

            els.formAction.value = 'update';
            els.formId.value = shipper.id;
            els.dialogTitle.textContent = `Hồ sơ: ${shipper.fullname}`;

            els.form.elements.fullname.value = shipper.fullname || '';
            els.form.elements.phone.value = shipper.phone || '';
            els.form.elements.identity_card.value = shipper.identity_card || '';
            els.form.elements.email.value = shipper.email || '';
            els.form.elements.vehicle_type.value = shipper.vehicle_type;
            els.form.elements.license_plate.value = shipper.license_plate || '';
            els.form.elements.operating_area.value = shipper.operating_area || '';

            const locked = shipper.status === 'delivering';
            els.statusSelect.disabled = locked;
            els.statusSelect.value = locked ? 'available' : (shipper.status === 'inactive' ? 'inactive' : 'available');
            els.statusLocked.hidden = !locked;
            els.statusHint.hidden = locked;

            els.form.elements.fullname.focus();
        } catch (error) {
            window.UI.closeDialog('shipperDialog');
            toast(error.message, 'bad');
        }
    }

    async function handleSubmit(event) {
        event.preventDefault();

        clearErrors();

        const formData = new FormData(els.form);
        const errors = validateForm(formData);

        if (Object.keys(errors).length) {
            showErrors(errors);
            return;
        }

        if (els.statusSelect.disabled) {
            formData.delete('status'); // giữ nguyên trạng thái do server quyết định
        }

        setBusy(els.save, true, 'Đang lưu…');

        try {
            const res = await api('api/shippers.php', { method: 'POST', body: formData });

            window.UI.closeDialog('shipperDialog');
            toast(res.message, 'ok');
            updateStats(res.stats);
            loadAreas();
            loadShippers({ silent: true });
        } catch (error) {
            if (error.field) {
                showErrors({ [error.field]: error.message });
            } else {
                showErrors({ form: error.message });
            }
            toast(error.message, 'bad');
        } finally {
            setBusy(els.save, false);
        }
    }

    /* ---------------------------------------------------------
     * Xoá
     * ------------------------------------------------------- */
    async function askDelete(id, name) {
        const ok = await confirmDialog({
            title: 'Xoá người vận chuyển',
            html: `Xoá hồ sơ <strong>${escapeHtml(name)}</strong> khỏi danh sách? `
                + 'Hồ sơ sẽ không còn xuất hiện để phân công, nhưng các đơn đã giao vẫn giữ tên tài xế.',
            confirmLabel: 'Xoá hồ sơ',
            danger: true
        });

        if (!ok) return;

        const row = els.tbody.querySelector(`tr[data-id="${id}"]`);

        try {
            const res = await api('api/shippers.php', {
                method: 'POST',
                body: formDataOf({ action: 'delete', id })
            });

            toast(res.message, 'ok');
            updateStats(res.stats);

            if (row) {
                row.classList.add('is-removing');
                window.setTimeout(() => loadShippers({ silent: true }), 260);
            } else {
                loadShippers({ silent: true });
            }
        } catch (error) {
            toast(error.message, 'bad');
        }
    }

    /* ---------------------------------------------------------
     * Đổi trạng thái nhanh
     * ------------------------------------------------------- */
    async function toggleStatus(button, id, currentStatus) {
        if (button.disabled) return;

        const target = currentStatus === 'available' ? 'inactive' : 'available';
        button.disabled = true;

        try {
            const res = await api('api/shippers.php', {
                method: 'POST',
                body: formDataOf({ action: 'toggle_status', id, status: target })
            });

            toast(res.message, 'ok');
            updateStats(res.stats);

            // Đang lọc mà đổi trạng thái → dòng có thể không còn thuộc bộ lọc, phải tải lại
            if (state.keyword || state.status || state.area) {
                loadShippers({ silent: true });
            } else {
                replaceRow(res.data);
            }
        } catch (error) {
            toast(error.message, 'bad');
            button.disabled = false;
        }
    }

    function formDataOf(values) {
        const data = new FormData();
        Object.entries(values).forEach(([key, value]) => data.append(key, value));
        return data;
    }
})();
