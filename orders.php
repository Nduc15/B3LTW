<?php
// ==============================================================
// TRANG QUẢN LÝ ĐƠN HÀNG (FASTSHIP ORDERS MANAGER)
// Kiến trúc: PHP Core & MySQL PDO Thuần 100% (Không dùng Framework)
// ==============================================================

require_once __DIR__ . '/connect.php';
$pdo = getDB();

// --------------------------------------------------------------
// 1. XỬ LÝ PHÂN CÔNG TÀI XẾ & CẬP NHẬT TRẠNG THÁI (POST)
// --------------------------------------------------------------
if ($_SERVER['REQUEST_METHOD'] === 'POST' && isset($_POST['action'])) {
    $action    = $_POST['action'];
    $orderId   = intval($_POST['order_id'] ?? 0);
    $shipperId = !empty($_POST['shipper_id']) ? intval($_POST['shipper_id']) : null;
    $newStatus = trim($_POST['status'] ?? '');

    if ($orderId > 0) {
        $stmtOrder = $pdo->prepare("SELECT shipper_id, order_code FROM delivery_orders WHERE id = :id");
        $stmtOrder->execute([':id' => $orderId]);
        $order = $stmtOrder->fetch();

        if ($order) {
            $oldShipperId = $order['shipper_id'];

            if ($action === 'assign' && $shipperId) {
                // Phân công tài xế -> Đơn sang 'delivering', tài xế sang 'delivering'
                $pdo->prepare("UPDATE delivery_orders SET status = 'delivering', shipper_id = :sid WHERE id = :id")
                    ->execute([':sid' => $shipperId, ':id' => $orderId]);
                $pdo->prepare("UPDATE shippers SET status = 'delivering' WHERE id = :sid")
                    ->execute([':sid' => $shipperId]);
                $_SESSION['msg'] = "Đã phân công tài xế cho đơn <b>#{$order['order_code']}</b>!";
                $_SESSION['msg_type'] = 'success';

            } elseif ($action === 'update_status') {
                if ($newStatus === 'completed') {
                    // Hoàn tất đơn -> Trả tài xế về 'available' và cộng 1 đơn hoàn thành
                    $pdo->prepare("UPDATE delivery_orders SET status = 'completed' WHERE id = :id")
                        ->execute([':id' => $orderId]);
                    if ($oldShipperId) {
                        $pdo->prepare("UPDATE shippers SET status = 'available', total_orders = total_orders + 1 WHERE id = :sid")
                            ->execute([':sid' => $oldShipperId]);
                    }
                    $_SESSION['msg'] = "Đã xác nhận hoàn tất đơn <b>#{$order['order_code']}</b>!";
                    $_SESSION['msg_type'] = 'success';

                } elseif ($newStatus === 'cancelled') {
                    // Hủy đơn -> Trả tài xế về 'available'
                    $pdo->prepare("UPDATE delivery_orders SET status = 'cancelled' WHERE id = :id")
                        ->execute([':id' => $orderId]);
                    if ($oldShipperId) {
                        $pdo->prepare("UPDATE shippers SET status = 'available' WHERE id = :sid")
                            ->execute([':sid' => $oldShipperId]);
                    }
                    $_SESSION['msg'] = "Đã hủy đơn hàng <b>#{$order['order_code']}</b>!";
                    $_SESSION['msg_type'] = 'danger';
                }
            }
        }
    }
    header("Location: orders.php");
    exit;
}

// --------------------------------------------------------------
// 2. LỌC ĐƠN HÀNG THEO TABS & TÌM KIẾM (GET)
// --------------------------------------------------------------
$statusTab = trim($_GET['tab'] ?? '');
$keyword   = trim($_GET['keyword'] ?? '');

$where = ["1=1"];
$params = [];

if ($statusTab !== '' && in_array($statusTab, ['pending', 'delivering', 'completed', 'cancelled'])) {
    $where[] = "o.status = :tab";
    $params[':tab'] = $statusTab;
}
if ($keyword !== '') {
    $where[] = "(o.order_code LIKE :kw1 OR o.receiver_name LIKE :kw2 OR o.receiver_address LIKE :kw3)";
    $params[':kw1'] = "%{$keyword}%";
    $params[':kw2'] = "%{$keyword}%";
    $params[':kw3'] = "%{$keyword}%";
}

$sql = "SELECT o.*, s.fullname AS shipper_name, s.phone AS shipper_phone 
        FROM delivery_orders o 
        LEFT JOIN shippers s ON o.shipper_id = s.id 
        WHERE " . implode(' AND ', $where) . " 
        ORDER BY o.id DESC";

$stmt = $pdo->prepare($sql);
$stmt->execute($params);
$orders = $stmt->fetchAll();

// Đếm số lượng đơn cho từng Tab
$counts = $pdo->query("SELECT status, COUNT(*) AS total FROM delivery_orders GROUP BY status")->fetchAll();
$tabStats = ['all' => 0, 'pending' => 0, 'delivering' => 0, 'completed' => 0, 'cancelled' => 0];
foreach ($counts as $row) {
    $tabStats[$row['status']] = (int)$row['total'];
    $tabStats['all'] += (int)$row['total'];
}

// Danh sách tài xế đang rảnh để phân công
$availShippers = $pdo->query("SELECT id, fullname, vehicle_type, operating_area FROM shippers WHERE status = 'available' AND deleted_at IS NULL ORDER BY fullname ASC")->fetchAll();
?>
<!doctype html>
<html lang="vi">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Quản lý đơn hàng · <?= APP_NAME ?></title>
    <meta name="color-scheme" content="light">

    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@400;500;600;700&display=swap">
    <link rel="stylesheet" href="assets/css/style.css">
</head>
<body class="layout-app">

<div class="shell">
    <!-- THANH MENU BÊN TRÁI (SIDEBAR GỐC) -->
    <aside class="sidebar">
        <a class="brand" href="index.php">
            <span class="brand-mark"><?= icon('truck', '', 18) ?></span>
            <span class="brand-name">
                FastShip
                <span>ADMIN</span>
            </span>
        </a>

        <nav class="nav" aria-label="Điều hướng chính">
            <p class="nav-label">Quản trị</p>
            <a class="nav-link" href="index.php">
                <?= icon('truck') ?>
                <span>Người vận chuyển</span>
            </a>
            <a class="nav-link is-active" href="orders.php">
                <?= icon('package') ?>
                <span>Quản lý đơn hàng</span>
            </a>
        </nav>

        <div class="sidebar-foot">
            <div class="who">
                <span class="avatar">A</span>
                <div class="who-text">
                    <strong>Nguyễn Quản Trị</strong>
                    <span>Quản trị viên vận hành</span>
                </div>
            </div>
        </div>
    </aside>

    <div class="main-wrap">
        <header class="app-head">
            <div class="app-head-left">
                <span class="live-dot" title="Kết nối thời gian thực"></span>
                <span class="live-label">Hệ thống điều phối vận hành trực tuyến</span>
            </div>
        </header>

        <main class="content">

            <!-- Thông báo Toast nổi nếu có -->
            <?php if (!empty($_SESSION['msg'])): ?>
                <div style="background: <?= ($_SESSION['msg_type'] ?? '') === 'danger' ? '#fce8e6' : '#e6f4ea' ?>; 
                            color: <?= ($_SESSION['msg_type'] ?? '') === 'danger' ? '#c5221f' : '#137333' ?>; 
                            padding: 12px 18px; border-radius: 8px; margin-bottom: 20px; font-size: 13.5px; font-weight: 500; display: flex; align-items: center; gap: 8px;">
                    <?= icon(($_SESSION['msg_type'] ?? '') === 'danger' ? 'info' : 'check', '', 18) ?>
                    <span><?= $_SESSION['msg'] ?></span>
                </div>
                <?php unset($_SESSION['msg'], $_SESSION['msg_type']); ?>
            <?php endif; ?>

            <div class="page-head">
                <div>
                    <h1 class="page-title">Quản lý & Điều phối Đơn hàng</h1>
                </div>
            </div>

            <section class="panel">
                <div class="panel-head">
                    <!-- TABS LỌC THEO TRẠNG THÁI NGUYÊN BẢN GỐC -->
                    <div class="tabs" role="group" aria-label="Lọc theo trạng thái đơn">
                        <a href="orders.php" class="tab <?= ($statusTab === '') ? 'is-active' : '' ?>">
                            Tất cả <span class="tab-count"><?= $tabStats['all'] ?></span>
                        </a>
                        <a href="orders.php?tab=pending" class="tab <?= ($statusTab === 'pending') ? 'is-active' : '' ?>">
                            Chờ điều phối <span class="tab-count"><?= $tabStats['pending'] ?></span>
                        </a>
                        <a href="orders.php?tab=delivering" class="tab <?= ($statusTab === 'delivering') ? 'is-active' : '' ?>">
                            Đang giao <span class="tab-count"><?= $tabStats['delivering'] ?></span>
                        </a>
                        <a href="orders.php?tab=completed" class="tab <?= ($statusTab === 'completed') ? 'is-active' : '' ?>">
                            Hoàn tất <span class="tab-count"><?= $tabStats['completed'] ?></span>
                        </a>
                        <a href="orders.php?tab=cancelled" class="tab <?= ($statusTab === 'cancelled') ? 'is-active' : '' ?>">
                            Đã huỷ <span class="tab-count"><?= $tabStats['cancelled'] ?></span>
                        </a>
                    </div>

                    <!-- Ô TÌM KIẾM ĐƠN HÀNG -->
                    <form action="orders.php" method="GET" class="toolbar">
                        <?php if ($statusTab !== ''): ?>
                            <input type="hidden" name="tab" value="<?= e($statusTab) ?>">
                        <?php endif; ?>
                        <div class="search">
                            <span class="search-icon"><?= icon('search') ?></span>
                            <input type="search" name="keyword" class="input" autocomplete="off"
                                   placeholder="Mã đơn, người nhận, địa chỉ…" value="<?= e($keyword) ?>">
                        </div>
                        <button type="submit" class="btn btn-primary btn-sm">Tìm</button>
                        <?php if ($keyword !== ''): ?>
                            <a href="orders.php<?= $statusTab ? "?tab={$statusTab}" : "" ?>" class="btn btn-secondary btn-sm">Xóa tìm</a>
                        <?php endif; ?>
                    </form>
                </div>

                <div class="table-wrap">
                    <table class="table">
                        <thead>
                            <tr>
                                <th>Mã đơn</th>
                                <th>Lộ trình (Gửi → Nhận)</th>
                                <th>Người nhận</th>
                                <th>Hàng hóa / Cước</th>
                                <th>Tài xế phụ trách</th>
                                <th>Trạng thái</th>
                                <th style="min-width: 170px;">Thao tác điều phối</th>
                            </tr>
                        </thead>
                        <tbody>
                            <?php if (empty($orders)): ?>
                                <tr><td colspan="7" style="text-align:center; padding:35px; color:#9aa0a6;">Không tìm thấy đơn hàng nào!</td></tr>
                            <?php else: ?>
                                <?php foreach ($orders as $o): ?>
                                    <tr>
                                        <td><strong>#<?= e($o['order_code']) ?></strong></td>
                                        <td style="font-size:12.5px; line-height:1.45;">
                                            <div style="color:#1a73e8;">📍 Gửi: <?= e($o['sender_address']) ?></div>
                                            <div style="color:#137333;">🎯 Nhận: <?= e($o['receiver_address']) ?></div>
                                        </td>
                                        <td>
                                            <strong><?= e($o['receiver_name']) ?></strong>
                                            <div style="font-size:12px; color:#70757a;"><?= e($o['receiver_phone']) ?></div>
                                        </td>
                                        <td>
                                            <div><?= e($o['package_desc'] ?: 'Kiện hàng') ?></div>
                                            <strong style="color:#c5221f; font-size:13px;"><?= number_format($o['shipping_fee']) ?> đ</strong>
                                        </td>
                                        <td>
                                            <?php if ($o['shipper_name']): ?>
                                                <strong><?= e($o['shipper_name']) ?></strong>
                                                <div style="font-size:12px; color:#70757a;"><?= e($o['shipper_phone']) ?></div>
                                            <?php else: ?>
                                                <span style="color:#9aa0a6; font-style:italic;">Chưa phân công</span>
                                            <?php endif; ?>
                                        </td>
                                        <td>
                                            <?php if ($o['status'] === 'pending'): ?>
                                                <span class="status-chip is-warn chip-static">Chờ điều phối</span>
                                            <?php elseif ($o['status'] === 'delivering'): ?>
                                                <span class="status-chip is-info chip-static">Đang giao</span>
                                            <?php elseif ($o['status'] === 'completed'): ?>
                                                <span class="status-chip is-ok chip-static">Hoàn tất</span>
                                            <?php else: ?>
                                                <span class="status-chip is-bad chip-static">Đã huỷ</span>
                                            <?php endif; ?>
                                        </td>
                                        <td>
                                            <?php if ($o['status'] === 'pending'): ?>
                                                <!-- Form gán tài xế -->
                                                <form action="orders.php" method="POST" style="display:flex; gap:6px; align-items:center;">
                                                    <input type="hidden" name="action" value="assign">
                                                    <input type="hidden" name="order_id" value="<?= $o['id'] ?>">
                                                    <select name="shipper_id" class="select" style="padding:4px 8px; font-size:12px; height:30px;" required>
                                                        <option value="">-- Chọn tài xế --</option>
                                                        <?php foreach ($availShippers as $as): ?>
                                                            <option value="<?= $as['id'] ?>"><?= e($as['fullname']) ?> (<?= e($as['vehicle_type']) ?>)</option>
                                                        <?php endforeach; ?>
                                                    </select>
                                                    <button type="submit" class="btn btn-primary btn-sm" style="padding:4px 10px; font-size:12px;">Giao việc</button>
                                                </form>
                                            <?php elseif ($o['status'] === 'delivering'): ?>
                                                <!-- Form đổi sang Hoàn tất hoặc Hủy -->
                                                <form action="orders.php" method="POST" style="display:flex; gap:6px; align-items:center;">
                                                    <input type="hidden" name="action" value="update_status">
                                                    <input type="hidden" name="order_id" value="<?= $o['id'] ?>">
                                                    <select name="status" class="select" style="padding:4px 8px; font-size:12px; height:30px;">
                                                        <option value="completed">Hoàn thành</option>
                                                        <option value="cancelled">Hủy đơn</option>
                                                    </select>
                                                    <button type="submit" class="btn btn-secondary btn-sm" style="padding:4px 10px; font-size:12px;">Lưu</button>
                                                </form>
                                            <?php else: ?>
                                                <span style="font-size:12px; color:#9aa0a6;">Đơn đã đóng</span>
                                            <?php endif; ?>
                                        </td>
                                    </tr>
                                <?php endforeach; ?>
                            <?php endif; ?>
                        </tbody>
                    </table>
                </div>
            </section>
        </main>

        <footer class="page-foot" style="padding:16px 24px; border-top:1px solid #e8eaed; display:flex; justify-content:space-between; font-size:0.85rem; color:#70757a; margin-top:32px;">
            <p style="margin:0;"><strong>FastShip Manager</strong> &bull; Hệ thống Quản trị Vận hành Trực tuyến</p>
            <p style="margin:0;">&copy; <?= date('Y') ?> FastShip Logistics Inc. &bull; <span style="color:#137333;">● Kết nối thời gian thực</span></p>
        </footer>
    </div>
</div>

</body>
</html>
