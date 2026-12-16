/**
 * UI.JS — Hạ tầng giao diện dùng chung
 * -------------------------------------------------------------
 * - Gọi API JSON (tự gắn CSRF, báo lỗi thống nhất)
 * - Toast, hộp thoại xác nhận, mở/đóng dialog
 * - Tiện ích: escape HTML, debounce, định dạng tiền & ngày, icon SVG
 */
(function () {
    'use strict';

    const CFG = window.FASTSHIP || { base: '/', csrf: '', role: 'guest' };

    /* ---------------------------------------------------------
     * Icon SVG (rút gọn, cùng nét với includes/icons.php)
     * ------------------------------------------------------- */
    const ICONS = {
        'star': '<path d="m12 2.8 2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.6l-5.8 3.1 1.1-6.5L2.6 9.6l6.5-.9Z"/>',
        'pin': '<path d="M20 10.2c0 5.8-8 11.8-8 11.8s-8-6-8-11.8a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="2.8"/>',
        'edit': '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
        'trash': '<path d="M3 6h18"/><path d="M19 6v13a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2"/><path d="M10 11v6M14 11v6"/>',
        'check-circle': '<circle cx="12" cy="12" r="9"/><path d="m8.5 12.5 2.5 2.5 4.5-5"/>',
        'x-circle': '<circle cx="12" cy="12" r="9"/><path d="m15 9-6 6M9 9l6 6"/>',
        'x': '<path d="M18 6 6 18M6 6l12 12"/>',
        'alert': '<path d="M10.3 3.9 1.9 18a2 2 0 0 0 1.7 3h16.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
        'info': '<circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><path d="M12 8h.01"/>',
        'truck': '<path d="M14 17V7a1 1 0 0 0-1-1H2a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h1"/><path d="M14 9h3.6a1 1 0 0 1 .8.4L21 13v4a1 1 0 0 1-1 1h-1"/><circle cx="7" cy="18" r="2"/><circle cx="17" cy="18" r="2"/>',
        'package': '<path d="M12 2.5 21 7v10l-9 4.5L3 17V7l9-4.5Z"/><path d="m3 7 9 4.5L21 7"/><path d="M12 21.5V11.5"/>',
        'users': '<path d="M16 20v-1.5a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4V20"/><circle cx="9" cy="7.5" r="3.5"/><path d="M21.5 20v-1.5a4 4 0 0 0-3-3.85"/>',
        'clock': '<circle cx="12" cy="12" r="9"/><path d="M12 7.5V12l3 1.8"/>',
        'check': '<path d="M20 6 9 17l-5-5"/>'
    };

    function icon(name, size = 16, cls = '') {
        const path = ICONS[name];
        if (!path) return '';
        return '<svg class="i' + (cls ? ' ' + cls : '') + '" width="' + size + '" height="' + size + '"'
            + ' viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75"'
            + ' stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">'
            + path + '</svg>';
    }

    /* ---------------------------------------------------------
     * Gọi API
     * ------------------------------------------------------- */
    async function api(path, options = {}) {
        const { method = 'GET', params = null, body = null, signal = null } = options;
        const target = new URL(CFG.base + String(path).replace(/^\/+/, ''), window.location.origin);

        if (params) {
            Object.entries(params).forEach(([key, value]) => {
                if (value !== undefined && value !== null && value !== '') {
                    target.searchParams.set(key, value);
                }
            });
        }

        const headers = { 'Accept': 'application/json' };
        const init = { method, headers, credentials: 'same-origin', signal };

        if (method !== 'GET' && method !== 'HEAD') {
            headers['X-CSRF-Token'] = CFG.csrf;
        }
        if (body instanceof FormData) {
            init.body = body;
        } else if (body) {
            headers['Content-Type'] = 'application/json';
            init.body = JSON.stringify(body);
        }

        let response;
        try {
            response = await fetch(target.toString(), init);
        } catch (error) {
            if (error.name === 'AbortError') throw error;
            throw new Error('Không kết nối được máy chủ. Kiểm tra Apache và MySQL đã bật chưa.');
        }

        const contentType = response.headers.get('content-type') || '';
        if (!contentType.includes('application/json')) {
            throw new Error('Máy chủ trả về dữ liệu không phải JSON (HTTP ' + response.status + '). Xem lại log PHP.');
        }

        let payload;
        try {
            payload = await response.json();
        } catch (error) {
            throw new Error('Không đọc được phản hồi JSON từ máy chủ.');
        }

        if (!response.ok || payload.success === false) {
            const error = new Error(payload.message || 'Yêu cầu thất bại (HTTP ' + response.status + ').');
            error.status = response.status;
            error.field = payload.field || null;
            throw error;
        }

        return payload;
    }

    /* ---------------------------------------------------------
     * Toast
     * ------------------------------------------------------- */
    function toast(message, type = 'ok', duration = 3600) {
        let stack = document.querySelector('.toast-stack');
        if (!stack) {
            stack = document.createElement('div');
            stack.className = 'toast-stack';
            stack.setAttribute('role', 'status');
            stack.setAttribute('aria-live', 'polite');
            document.body.appendChild(stack);
        }

        const iconName = { ok: 'check-circle', bad: 'x-circle', warn: 'alert', info: 'info' }[type] || 'info';

        const el = document.createElement('div');
        el.className = 'toast is-' + type;
        el.innerHTML = icon(iconName, 16)
            + '<p class="toast-msg">' + escapeHtml(message) + '</p>'
            + '<button type="button" class="toast-close" aria-label="Đóng thông báo">' + icon('x', 12) + '</button>';

        const remove = () => {
            if (!el.isConnected || el.classList.contains('is-leaving')) return;
            el.classList.add('is-leaving');
            window.setTimeout(() => el.remove(), 200);
        };

        el.querySelector('.toast-close').addEventListener('click', remove);
        stack.appendChild(el);

        if (duration > 0) window.setTimeout(remove, duration);
        return remove;
    }

    /* ---------------------------------------------------------
     * Hộp thoại xác nhận
     * ------------------------------------------------------- */
    let confirmResolver = null;

    function confirmDialog(options = {}) {
        const dialog = document.getElementById('confirmDialog');
        const message = options.message || 'Bạn có chắc chắn muốn thực hiện thao tác này?';

        if (!dialog || typeof dialog.showModal !== 'function') {
            return Promise.resolve(window.confirm(message));
        }

        const titleEl = dialog.querySelector('#confirmTitle');
        const messageEl = dialog.querySelector('#confirmMessage');
        const okBtn = dialog.querySelector('[data-confirm-ok]');
        const cancelBtn = dialog.querySelector('[data-confirm-cancel]');

        if (titleEl) titleEl.textContent = options.title || 'Xác nhận thao tác';
        if (messageEl) messageEl.innerHTML = options.html || escapeHtml(message);
        if (okBtn) {
            okBtn.textContent = options.confirmLabel || 'Xác nhận';
            okBtn.className = 'btn ' + (options.danger === false ? 'btn-primary' : 'btn-danger');
        }
        if (cancelBtn) cancelBtn.textContent = options.cancelLabel || 'Huỷ';

        dialog.returnValue = '';

        return new Promise((resolve) => {
            confirmResolver = resolve;
            dialog.showModal();
        });
    }

    function setupConfirmDialog() {
        const dialog = document.getElementById('confirmDialog');
        if (!dialog) return;

        const okBtn = dialog.querySelector('[data-confirm-ok]');
        const cancelBtn = dialog.querySelector('[data-confirm-cancel]');

        if (okBtn) okBtn.addEventListener('click', () => dialog.close('ok'));
        if (cancelBtn) cancelBtn.addEventListener('click', () => dialog.close('cancel'));

        // Bấm ra ngoài nội dung (vào lớp nền) thì huỷ
        dialog.addEventListener('click', (event) => {
            if (event.target === dialog) dialog.close('cancel');
        });

        dialog.addEventListener('close', () => {
            const resolve = confirmResolver;
            confirmResolver = null;
            if (resolve) resolve(dialog.returnValue === 'ok');
        });
    }

    /* ---------------------------------------------------------
     * Dialog thường
     * ------------------------------------------------------- */
    function openDialog(idOrEl) {
        const dialog = typeof idOrEl === 'string' ? document.getElementById(idOrEl) : idOrEl;
        if (dialog && typeof dialog.showModal === 'function' && !dialog.open) {
            dialog.showModal();
        }
    }

    function closeDialog(idOrEl) {
        const dialog = typeof idOrEl === 'string' ? document.getElementById(idOrEl) : idOrEl;
        if (dialog && dialog.open) dialog.close();
    }

    function setupDialogs() {
        document.querySelectorAll('dialog.modal').forEach((dialog) => {
            dialog.querySelectorAll('[data-close-dialog]').forEach((btn) => {
                btn.addEventListener('click', () => dialog.close());
            });
        });

        // Dialog dạng form: submit xong đóng bằng JS, không để trình duyệt tự điều hướng
        document.querySelectorAll('form[method="dialog"]').forEach((form) => {
            form.addEventListener('submit', (event) => {
                if (event.submitter && event.submitter.value === 'cancel') {
                    event.preventDefault();
                    closeDialog(form.closest('dialog'));
                }
            });
        });
    }

    /* ---------------------------------------------------------
     * Tiện ích
     * ------------------------------------------------------- */
    const ESCAPE_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

    function escapeHtml(value) {
        if (value === null || value === undefined) return '';
        return String(value).replace(/[&<>"']/g, (ch) => ESCAPE_MAP[ch]);
    }

    function debounce(fn, wait = 300) {
        let timer = null;
        const wrapped = function (...args) {
            window.clearTimeout(timer);
            timer = window.setTimeout(() => fn.apply(this, args), wait);
        };
        wrapped.cancel = () => window.clearTimeout(timer);
        return wrapped;
    }

    function money(value) {
        return new Intl.NumberFormat('vi-VN').format(Number(value) || 0) + ' ₫';
    }

    function dateTime(value) {
        if (!value) return '—';
        const match = String(value).match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/);
        return match ? `${match[3]}/${match[2]}/${match[1]} ${match[4]}:${match[5]}` : String(value);
    }

    function setBusy(button, busy, busyLabel) {
        if (!button) return;
        if (busy) {
            button.dataset.idleHtml = button.dataset.idleHtml || button.innerHTML;
            button.disabled = true;
            button.innerHTML = '<span class="skeleton" style="width:12px;height:12px;border-radius:50%"></span>'
                + escapeHtml(busyLabel || 'Đang xử lý…');
        } else {
            button.disabled = false;
            if (button.dataset.idleHtml) {
                button.innerHTML = button.dataset.idleHtml;
                delete button.dataset.idleHtml;
            }
        }
    }

    function initials(name) {
        const clean = String(name || '').replace(/\([^)]*\)/g, ' ').trim();
        const parts = clean.split(/\s+/).filter((part) => /\p{L}/u.test(part));
        if (!parts.length) return '?';
        if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
        return (parts[0].charAt(0) + parts[parts.length - 1].charAt(0)).toUpperCase();
    }

    document.addEventListener('DOMContentLoaded', () => {
        setupConfirmDialog();
        setupDialogs();
    });

    window.UI = {
        cfg: CFG,
        api,
        toast,
        icon,
        confirm: confirmDialog,
        openDialog,
        closeDialog,
        escapeHtml,
        debounce,
        money,
        dateTime,
        setBusy,
        initials
    };
})();
