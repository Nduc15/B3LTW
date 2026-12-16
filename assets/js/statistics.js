/**
 * STATISTICS.JS — Báo Cáo Thống Kê Doanh Thu & Hiệu Suất Tài Xế
 * Giao diện vận hành: Chart.js + Fetch API AJAX
 */

(function () {
    'use strict';

    let currentPeriod = 'all';
    let barChartInstance = null;
    let doughnutChartInstance = null;
    let cachedShippers = [];

    const base = window.FASTSHIP ? window.FASTSHIP.base : '/';

    function apiUrl(path) {
        return base.replace(/\/$/, '') + '/' + path.replace(/^\//, '');
    }

    function formatVND(amount) {
        return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(amount);
    }

    function formatNum(n) {
        return new Intl.NumberFormat('vi-VN').format(n);
    }

    function escapeHtml(str) {
        if (str === null || str === undefined) return '';
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
    }

    // -------------------------------------------------------------
    // Khởi chạy khi DOM sẵn sàng
    // -------------------------------------------------------------
    document.addEventListener('DOMContentLoaded', () => {
        setupTabs();
        setupSearch();
        setupReload();
        refreshAll();
    });

    function setupTabs() {
        const tabsWrap = document.getElementById('statsPeriodTabs');
        if (!tabsWrap) return;

        tabsWrap.querySelectorAll('.tab').forEach(btn => {
            btn.addEventListener('click', () => {
                tabsWrap.querySelectorAll('.tab').forEach(b => b.classList.remove('is-active'));
                btn.classList.add('is-active');

                currentPeriod = btn.dataset.period || 'all';

                // Cập nhật link xuất CSV
                const exportBtn = document.getElementById('btnExportCSV');
                if (exportBtn) {
                    exportBtn.href = apiUrl(`api/statistics.php?action=export_csv&period=${currentPeriod}`);
                }

                refreshAll();
            });
        });
    }

    function setupReload() {
        const reloadBtn = document.getElementById('btnReloadStats');
        if (reloadBtn) {
            reloadBtn.addEventListener('click', () => refreshAll());
        }

        const closeBtn = document.getElementById('btnCloseTripsModal');
        if (closeBtn) {
            closeBtn.addEventListener('click', () => {
                const dlg = document.getElementById('shipperTripsModal');
                if (dlg) dlg.close();
            });
        }
    }

    function setupSearch() {
        const searchInput = document.getElementById('statSearchInput');
        const clearBtn = document.getElementById('statSearchClear');

        if (searchInput) {
            searchInput.addEventListener('input', () => {
                const val = searchInput.value.trim().toLowerCase();
                if (clearBtn) clearBtn.style.display = val ? 'inline-flex' : 'none';
                filterTable(val);
            });
        }

        if (clearBtn) {
            clearBtn.addEventListener('click', () => {
                if (searchInput) {
                    searchInput.value = '';
                    clearBtn.style.display = 'none';
                    filterTable('');
                    searchInput.focus();
                }
            });
        }
    }

    function refreshAll() {
        loadKPIs();
        loadCharts();
        loadLeaderboard();
    }

    // -------------------------------------------------------------
    // 1. TẢI CÁC THẺ KPI TỔNG HỢP
    // -------------------------------------------------------------
    async function loadKPIs() {
        try {
            const res = await fetch(apiUrl(`api/statistics.php?action=summary&period=${currentPeriod}`));
            const data = await res.json();
            if (!data.success) return;

            const d = data.data;
            const elRev = document.getElementById('kpiRevenue');
            const elInc = document.getElementById('kpiDriverIncome');
            const elFee = document.getElementById('kpiPlatformFee');
            const elRate = document.getElementById('kpiSuccessRate');
            const elRatio = document.getElementById('kpiOrderRatio');

            if (elRev) elRev.textContent = formatVND(d.total_revenue);
            if (elInc) elInc.textContent = formatVND(d.driver_income);
            if (elFee) elFee.textContent = formatVND(d.platform_fee);
            if (elRate) elRate.textContent = `${d.success_rate}%`;
            if (elRatio) elRatio.textContent = `${formatNum(d.completed_orders)} / ${formatNum(d.total_orders)} đơn giao thành công`;
        } catch (err) {
            console.error('Lỗi nạp KPI:', err);
        }
    }

    // -------------------------------------------------------------
    // 2. VẼ BIỂU ĐỒ CHART.JS
    // -------------------------------------------------------------
    async function loadCharts() {
        try {
            const res = await fetch(apiUrl(`api/statistics.php?action=chart_data&period=${currentPeriod}`));
            const data = await res.json();
            if (!data.success) return;

            renderBarChart(data.shippers_chart);
            renderDoughnutChart(data.status_chart);
        } catch (err) {
            console.error('Lỗi nạp biểu đồ:', err);
        }
    }

    function renderBarChart(chartData) {
        const canvas = document.getElementById('shipperBarChart');
        if (!canvas || typeof Chart === 'undefined') return;

        if (barChartInstance) barChartInstance.destroy();

        barChartInstance = new Chart(canvas, {
            type: 'bar',
            data: {
                labels: chartData.labels,
                datasets: [
                    {
                        label: 'Doanh thu (VNĐ)',
                        data: chartData.revenues,
                        backgroundColor: '#2f4a63',
                        borderRadius: 4,
                        yAxisID: 'y'
                    },
                    {
                        label: 'Đơn hoàn thành',
                        data: chartData.orders,
                        backgroundColor: '#8a5a12',
                        borderRadius: 4,
                        yAxisID: 'y1'
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: {
                        position: 'top',
                        labels: {
                            font: { family: "'Be Vietnam Pro', system-ui, sans-serif", size: 12 },
                            boxWidth: 12
                        }
                    },
                    tooltip: {
                        callbacks: {
                            label: function (ctx) {
                                if (ctx.datasetIndex === 0) {
                                    return ` Doanh thu: ${formatVND(ctx.raw)}`;
                                }
                                return ` Hoàn tất: ${ctx.raw} chuyến`;
                            }
                        }
                    }
                },
                scales: {
                    y: {
                        type: 'linear',
                        position: 'left',
                        ticks: {
                            callback: v => (v >= 1000 ? (v / 1000) + 'k' : v),
                            font: { family: "'Be Vietnam Pro', system-ui, sans-serif", size: 11 }
                        },
                        grid: { color: '#eef2f6' }
                    },
                    y1: {
                        type: 'linear',
                        position: 'right',
                        grid: { drawOnChartArea: false },
                        ticks: {
                            stepSize: 1,
                            font: { family: "'Be Vietnam Pro', system-ui, sans-serif", size: 11 }
                        }
                    },
                    x: {
                        ticks: {
                            font: { family: "'Be Vietnam Pro', system-ui, sans-serif", size: 11 }
                        },
                        grid: { display: false }
                    }
                }
            }
        });
    }

    function renderDoughnutChart(statusData) {
        const canvas = document.getElementById('statusDoughnutChart');
        if (!canvas || typeof Chart === 'undefined') return;

        if (doughnutChartInstance) doughnutChartInstance.destroy();

        const values = [
            statusData.completed || 0,
            statusData.delivering || 0,
            statusData.pending || 0,
            statusData.cancelled || 0,
        ];

        doughnutChartInstance = new Chart(canvas, {
            type: 'doughnut',
            data: {
                labels: ['Hoàn tất', 'Đang giao', 'Chờ điều phối', 'Đã huỷ'],
                datasets: [{
                    data: values,
                    backgroundColor: ['#1f6b41', '#8a5a12', '#2f4a63', '#9c2b23'],
                    borderWidth: 2,
                    borderColor: '#ffffff'
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: {
                        position: 'bottom',
                        labels: {
                            font: { family: "'Be Vietnam Pro', system-ui, sans-serif", size: 11.5 },
                            boxWidth: 10,
                            padding: 10
                        }
                    },
                    tooltip: {
                        callbacks: {
                            label: function (ctx) {
                                const total = values.reduce((a, b) => a + b, 0);
                                const val = ctx.raw;
                                const pct = total > 0 ? ((val / total) * 100).toFixed(1) : 0;
                                return ` ${ctx.label}: ${val} đơn (${pct}%)`;
                            }
                        }
                    }
                },
                cutout: '66%'
            }
        });
    }

    // -------------------------------------------------------------
    // 3. BẢNG XẾP HẠNG TÀI XẾ
    // -------------------------------------------------------------
    async function loadLeaderboard() {
        const tbody = document.getElementById('leaderboardRows');
        const countEl = document.getElementById('leaderboardCount');
        if (!tbody) return;

        tbody.innerHTML = `<tr><td colspan="9" style="text-align:center;padding:24px;color:var(--muted)">Đang tải bảng xếp hạng...</td></tr>`;

        try {
            const res = await fetch(apiUrl(`api/statistics.php?action=shipper_table&period=${currentPeriod}`));
            const json = await res.json();

            if (!json.success) {
                tbody.innerHTML = `<tr><td colspan="9" style="text-align:center;color:var(--bad);padding:20px">${json.message}</td></tr>`;
                return;
            }

            cachedShippers = json.data || [];
            if (countEl) countEl.textContent = `${cachedShippers.length} tài xế`;
            renderTable(cachedShippers);
        } catch (err) {
            tbody.innerHTML = `<tr><td colspan="9" style="text-align:center;color:var(--bad);padding:20px">Không thể tải dữ liệu xếp hạng.</td></tr>`;
        }
    }

    function renderTable(list) {
        const tbody = document.getElementById('leaderboardRows');
        if (!tbody) return;

        if (!list || list.length === 0) {
            tbody.innerHTML = `<tr><td colspan="9" style="text-align:center;padding:32px;color:var(--muted)">Chưa có dữ liệu vận chuyển nào trong mốc thời gian này.</td></tr>`;
            return;
        }

        let html = '';
        list.forEach(s => {
            let rankHtml = '';
            if (s.rank === 1) {
                rankHtml = `<span style="display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;border-radius:99px;background:#fef08a;color:#854d0e;font-weight:700;font-size:12px;">🥇</span>`;
            } else if (s.rank === 2) {
                rankHtml = `<span style="display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;border-radius:99px;background:#e2e8f0;color:#334155;font-weight:700;font-size:12px;">🥈</span>`;
            } else if (s.rank === 3) {
                rankHtml = `<span style="display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;border-radius:99px;background:#fed7aa;color:#9a3412;font-weight:700;font-size:12px;">🥉</span>`;
            } else {
                rankHtml = `<span style="font-weight:600;color:var(--muted);">${s.rank}</span>`;
            }

            const initial = s.fullname ? s.fullname.charAt(0).toUpperCase() : '?';

            html += `
                <tr>
                    <td style="text-align:center;">${rankHtml}</td>
                    <td>
                        <div style="display:flex;align-items:center;gap:10px;">
                            <span class="avatar avatar-sm">${initial}</span>
                            <div>
                                <strong style="display:block;color:var(--ink);">${escapeHtml(s.fullname)}</strong>
                                <small style="color:var(--muted);">${escapeHtml(s.phone)}</small>
                            </div>
                        </div>
                    </td>
                    <td>
                        <div>${escapeHtml(s.vehicle_type)}</div>
                        <small style="color:var(--muted);">${escapeHtml(s.license_plate)}</small>
                    </td>
                    <td>
                        <span style="font-size:13px;color:var(--text);">${escapeHtml(s.operating_area)}</span>
                    </td>
                    <td style="text-align:center;">
                        <strong>${s.completed_orders}</strong>
                        <span style="color:var(--faint)">/ ${s.total_assigned} đơn</span>
                        <div style="font-size:11px;color:var(--ok);font-weight:500;">(${s.completion_rate}%)</div>
                    </td>
                    <td style="text-align:right;">
                        <span style="font-weight:600;color:var(--ok);">${formatVND(s.total_revenue)}</span>
                    </td>
                    <td style="text-align:right;">
                        <span style="font-weight:600;color:var(--ink);">${formatVND(s.driver_income)}</span>
                    </td>
                    <td style="text-align:center;">
                        <span style="display:inline-flex;align-items:center;gap:3px;font-weight:600;color:var(--warn);background:var(--warn-bg);padding:2px 6px;border-radius:4px;font-size:12px;">
                            ★ ${parseFloat(s.rating).toFixed(1)}
                        </span>
                    </td>
                    <td style="text-align:right;">
                        <button type="button" class="btn btn-secondary btn-sm" onclick="window.viewShipperTrips(${s.id})">
                            Lịch sử cuốc
                        </button>
                    </td>
                </tr>
            `;
        });

        tbody.innerHTML = html;
    }

    function filterTable(keyword) {
        if (!keyword) {
            renderTable(cachedShippers);
            return;
        }

        const filtered = cachedShippers.filter(s => {
            return (s.fullname || '').toLowerCase().includes(keyword) ||
                   (s.phone || '').toLowerCase().includes(keyword) ||
                   (s.license_plate || '').toLowerCase().includes(keyword) ||
                   (s.operating_area || '').toLowerCase().includes(keyword);
        });

        renderTable(filtered);
    }

    // -------------------------------------------------------------
    // 4. XEM CHI TIẾT CUỐC XE CỦA TÀI XẾ (MODAL)
    // -------------------------------------------------------------
    window.viewShipperTrips = async function (shipperId) {
        const dlg = document.getElementById('shipperTripsModal');
        const rows = document.getElementById('modalTripsRows');
        const title = document.getElementById('modalTripsTitle');
        if (!dlg || !rows) return;

        rows.innerHTML = `<tr><td colspan="6" style="text-align:center;padding:20px;color:var(--muted)">Đang nạp cuốc xe...</td></tr>`;
        dlg.showModal();

        try {
            const res = await fetch(apiUrl(`api/statistics.php?action=shipper_orders&shipper_id=${shipperId}`));
            const json = await res.json();

            if (!json.success) {
                rows.innerHTML = `<tr><td colspan="6" style="text-align:center;color:var(--bad);padding:14px">${json.message}</td></tr>`;
                return;
            }

            const shipper = json.shipper;
            const stats = json.stats;
            const orders = json.orders;

            if (title) {
                title.textContent = `Cuốc xe của tài xế: ${shipper.fullname} (${shipper.vehicle_type} - ${shipper.license_plate})`;
            }

            document.getElementById('mTotalTrips').textContent = stats.total_orders;
            document.getElementById('mCompletedTrips').textContent = stats.completed_orders;
            document.getElementById('mRevenueTrips').textContent = formatVND(stats.total_revenue);
            document.getElementById('mIncomeTrips').textContent = formatVND(stats.driver_income);

            if (!orders || orders.length === 0) {
                rows.innerHTML = `<tr><td colspan="6" style="text-align:center;padding:24px;color:var(--muted)">Tài xế này chưa nhận đơn vận chuyển nào.</td></tr>`;
                return;
            }

            let html = '';
            orders.forEach(o => {
                let badge = '';
                if (o.status === 'completed') {
                    badge = `<span class="badge is-ok">Hoàn tất</span>`;
                } else if (o.status === 'delivering') {
                    badge = `<span class="badge is-warn">Đang giao</span>`;
                } else if (o.status === 'cancelled') {
                    badge = `<span class="badge is-bad">Đã huỷ</span>`;
                } else {
                    badge = `<span class="badge is-mute">Chờ xử lý</span>`;
                }

                html += `
                    <tr>
                        <td><strong style="color:var(--accent);">${escapeHtml(o.order_code)}</strong></td>
                        <td>
                            <strong>${escapeHtml(o.receiver_name)}</strong>
                            <div style="font-size:11.5px;color:var(--muted);">${escapeHtml(o.receiver_phone)}</div>
                        </td>
                        <td style="max-width:240px;">
                            <div style="font-size:11.5px;color:var(--muted);">Gửi: ${escapeHtml(o.sender_address)}</div>
                            <div style="font-size:12px;color:var(--ink);">Nhận: ${escapeHtml(o.receiver_address)}</div>
                        </td>
                        <td style="text-align:right;font-weight:600;color:var(--ok);">
                            ${formatVND(o.shipping_fee)}
                        </td>
                        <td style="text-align:center;">${badge}</td>
                        <td style="font-size:11.5px;color:var(--muted);">${escapeHtml(o.created_at)}</td>
                    </tr>
                `;
            });

            rows.innerHTML = html;
        } catch (err) {
            rows.innerHTML = `<tr><td colspan="6" style="text-align:center;color:var(--bad);padding:14px">Lỗi máy chủ khi lấy dữ liệu chuyến đi.</td></tr>`;
        }
    };

})();
