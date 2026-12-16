<?php
// ==============================================================
// TRANG QUẢN LÝ NGƯỜI VẬN CHUYỂN (FASTSHIP SHIPPER MANAGER)
// Kiến trúc: PHP Core & MySQL PDO Thuần 100% (Không dùng Framework)
// ==============================================================

require_once __DIR__ . '/connect.php';
$pdo = getDB();

// --------------------------------------------------------------
// 1. XỬ LÝ THÊM MỚI HOẶC SỬA (KHI SUBMIT FORM POST)
// --------------------------------------------------------------
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $action         = $_POST['action'] ?? '';
    $id             = intval($_POST['id'] ?? 0);
    $fullname       = trim($_POST['fullname'] ?? '');
    $phone          = trim($_POST['phone'] ?? '');
    $email          = trim($_POST['email'] ?? '');
    $identity_card  = trim($_POST['identity_card'] ?? '');
    $vehicle_type   = trim($_POST['vehicle_type'] ?? 'Xe máy');
    $license_plate  = trim($_POST['license_plate'] ?? '');
    $operating_area = trim($_POST['operating_area'] ?? '');
    $status         = trim($_POST['status'] ?? 'available');

    // Kiểm tra thông tin bắt buộc
    if (empty($fullname) || empty($phone) || empty($license_plate) || empty($operating_area) || empty($identity_card)) {
        $_SESSION['msg'] = 'Vui lòng điền đầy đủ các trường thông tin bắt buộc (*)!';
        $_SESSION['msg_type'] = 'danger';
    } elseif (!preg_match('/^0\d{9,10}$/', $phone)) {
        $_SESSION['msg'] = 'Số điện thoại phải từ 10 - 11 chữ số và bắt đầu bằng số 0!';
        $_SESSION['msg_type'] = 'danger';
    } else {
        try {
            if ($action === 'create') {
                // Kiểm tra trùng SĐT
                $check = $pdo->prepare("SELECT id FROM shippers WHERE phone = :phone AND deleted_at IS NULL");
                $check->execute([':phone' => $phone]);
                if ($check->fetch()) {
                    throw new Exception("Số điện thoại {$phone} đã được đăng ký trước đó!");
                }

                $stmt = $pdo->prepare("INSERT INTO shippers 
                    (fullname, phone, email, identity_card, vehicle_type, license_plate, operating_area, status, created_at)
                    VALUES (:fn, :ph, :em, :ic, :vt, :lp, :oa, :st, NOW())");

                $stmt->execute([
                    ':fn' => $fullname, ':ph' => $phone, ':em' => $email, ':ic' => $identity_card,
                    ':vt' => $vehicle_type, ':lp' => $license_plate, ':oa' => $operating_area,
                    ':st' => $status
                ]);

                $_SESSION['msg'] = "Đã thêm người vận chuyển <b>{$fullname}</b> thành công!";
                $_SESSION['msg_type'] = 'success';

            } elseif ($action === 'update') {
                // Kiểm tra trùng SĐT với tài xế khác
                $check = $pdo->prepare("SELECT id FROM shippers WHERE phone = :phone AND id != :id AND deleted_at IS NULL");
                $check->execute([':phone' => $phone, ':id' => $id]);
                if ($check->fetch()) {
                    throw new Exception("Số điện thoại {$phone} đã trùng với tài xế khác!");
                }

                $stmt = $pdo->prepare("UPDATE shippers SET 
                    fullname = :fn, phone = :ph, email = :em, identity_card = :ic,
                    vehicle_type = :vt, license_plate = :lp, operating_area = :oa,
                    status = :st, updated_at = NOW()
                    WHERE id = :id");

                $stmt->execute([
                    ':fn' => $fullname, ':ph' => $phone, ':em' => $email, ':ic' => $identity_card,
                    ':vt' => $vehicle_type, ':lp' => $license_plate, ':oa' => $operating_area,
                    ':st' => $status, ':id' => $id
                ]);

                $_SESSION['msg'] = "Đã cập nhật hồ sơ <b>{$fullname}</b> thành công!";
                $_SESSION['msg_type'] = 'success';
            }
        } catch (Exception $e) {
            $_SESSION['msg'] = $e->getMessage();
            $_SESSION['msg_type'] = 'danger';
        }
    }
    header("Location: index.php");
    exit;
}

// --------------------------------------------------------------
// 2. XỬ LÝ XÓA HOẶC ĐỔI TRẠNG THÁI (KHI TRUY CẬP BẰNG GET)
// --------------------------------------------------------------
if (isset($_GET['action'])) {
    $action = $_GET['action'];
    $id = intval($_GET['id'] ?? 0);

    if ($id > 0) {
        if ($action === 'delete') {
            $chk = $pdo->prepare("SELECT status, fullname FROM shippers WHERE id = :id");
            $chk->execute([':id' => $id]);
            $shipper = $chk->fetch();

            if ($shipper && $shipper['status'] === 'delivering') {
                $_SESSION['msg'] = "Không thể xóa tài xế <b>{$shipper['fullname']}</b> vì đang giao đơn hàng!";
                $_SESSION['msg_type'] = 'danger';
            } else {
                $stmt = $pdo->prepare("UPDATE shippers SET deleted_at = NOW() WHERE id = :id");
                $stmt->execute([':id' => $id]);
                $_SESSION['msg'] = "Đã xóa hồ sơ tài xế thành công!";
                $_SESSION['msg_type'] = 'success';
            }
        } elseif ($action === 'toggle_status') {
            $chk = $pdo->prepare("SELECT status FROM shippers WHERE id = :id AND deleted_at IS NULL");
            $chk->execute([':id' => $id]);
            $cur = $chk->fetchColumn();

            if ($cur === 'delivering') {
                $_SESSION['msg'] = "Tài xế đang giao đơn hàng, không thể đổi trạng thái lúc này!";
                $_SESSION['msg_type'] = 'danger';
            } else {
                $newStatus = ($cur === 'available') ? 'inactive' : 'available';
                $pdo->prepare("UPDATE shippers SET status = :st WHERE id = :id")->execute([':st' => $newStatus, ':id' => $id]);
                $_SESSION['msg'] = "Đã đổi trạng thái tài xế!";
                $_SESSION['msg_type'] = 'success';
            }
        }
    }
    header("Location: index.php");
    exit;
}

// --------------------------------------------------------------
// 3. TÌM KIẾM, LỌC & LẤY DANH SÁCH SHIPPER
// --------------------------------------------------------------
$keyword = trim($_GET['keyword'] ?? '');
$statusFilter = trim($_GET['status'] ?? '');
$areaFilter = trim($_GET['area'] ?? '');

$where = ["deleted_at IS NULL"];
$params = [];

if ($keyword !== '') {
    $where[] = "(fullname LIKE :kw1 OR phone LIKE :kw2 OR license_plate LIKE :kw3)";
    $params[':kw1'] = "%{$keyword}%";
    $params[':kw2'] = "%{$keyword}%";
    $params[':kw3'] = "%{$keyword}%";
}
if ($statusFilter !== '') {
    $where[] = "status = :st";
    $params[':st'] = $statusFilter;
}
if ($areaFilter !== '') {
    $where[] = "operating_area = :ar";
    $params[':ar'] = $areaFilter;
}

$sql = "SELECT * FROM shippers WHERE " . implode(' AND ', $where) . " ORDER BY id DESC";
$stmt = $pdo->prepare($sql);
$stmt->execute($params);
$shippers = $stmt->fetchAll();

// Thống kê 4 thẻ KPI
$stats = $pdo->query("SELECT 
    COUNT(*) AS total,
    COALESCE(SUM(status = 'available'), 0)  AS available_count,
    COALESCE(SUM(status = 'delivering'), 0) AS delivering_count,
    COALESCE(SUM(status = 'inactive'), 0)   AS inactive_count
    FROM shippers WHERE deleted_at IS NULL")->fetch();

// Danh sách các khu vực
$areas = $pdo->query("SELECT DISTINCT operating_area FROM shippers WHERE deleted_at IS NULL AND operating_area != '' ORDER BY operating_area ASC")->fetchAll(PDO::FETCH_COLUMN);
?>
<!doctype html>
<html lang="vi">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Người vận chuyển · <?= APP_NAME ?></title>
    <meta name="color-scheme" content="light">

    <!-- Font chữ Sans-serif: Be Vietnam Pro -->
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@400;500;600;700&display=swap">

    <!-- Toàn bộ CSS gốc nguyên bản 100% -->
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
            <a class="nav-link is-active" href="index.php">
                <?= icon('truck') ?>
                <span>Người vận chuyển</span>
            </a>
            <a class="nav-link" href="orders.php">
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

    <!-- NỘI DUNG CHÍNH (MAIN WRAPPER GỐC) -->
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
                    <h1 class="page-title">Người vận chuyển</h1>
                </div>
                <div class="page-actions">
                    <button type="button" class="btn btn-primary" onclick="openAddModal()">
                        <?= icon('plus') ?> Thêm người vận chuyển
                    </button>
                </div>
            </div>

            <!-- 4 THẺ THỐNG KÊ KPI NGUYÊN BẢN GỐC -->
            <section class="stats" aria-label="Thống kê người vận chuyển">
                <article class="stat">
                    <div class="stat-top">
                        <span class="stat-label">Tổng shipper</span>
                        <span class="stat-dot"></span>
                    </div>
                    <p class="stat-value"><?= (int)$stats['total'] ?></p>
                    <p class="stat-foot">Đã đăng ký trong hệ thống</p>
                </article>

                <article class="stat">
                    <div class="stat-top">
                        <span class="stat-label">Đang rảnh</span>
                        <span class="stat-dot is-ok"></span>
                    </div>
                    <p class="stat-value"><?= (int)$stats['available_count'] ?></p>
                    <p class="stat-foot">Sẵn sàng nhận đơn mới</p>
                </article>

                <article class="stat">
                    <div class="stat-top">
                        <span class="stat-label">Đang giao</span>
                        <span class="stat-dot is-warn"></span>
                    </div>
                    <p class="stat-value"><?= (int)$stats['delivering_count'] ?></p>
                    <p class="stat-foot">Đang chạy đơn ngoài đường</p>
                </article>

                <article class="stat">
                    <div class="stat-top">
                        <span class="stat-label">Tạm nghỉ</span>
                        <span class="stat-dot is-mute"></span>
                    </div>
                    <p class="stat-value"><?= (int)$stats['inactive_count'] ?></p>
                    <p class="stat-foot">Đã tạm khoá hoạt động</p>
                </article>
            </section>

            <!-- BẢNG DANH SÁCH & BỘ LỌC TÌM KIẾM -->
            <section class="panel">
                <div class="panel-head">
                    <div class="panel-title-wrap">
                        <h2 class="panel-title">Danh sách tài xế</h2>
                        <span class="panel-count"><?= count($shippers) ?> người</span>
                    </div>

                    <?php /* Tạm ẩn form tìm kiếm & lọc tài xế
                    <form action="index.php" method="GET" class="toolbar">
                        <div class="search">
                            <span class="search-icon"><?= icon('search') ?></span>
                            <input type="search" name="keyword" class="input" autocomplete="off"
                                   placeholder="Tìm tên, SĐT hoặc biển số…" value="<?= e($keyword) ?>">
                        </div>

                        <select name="status" class="select">
                            <option value="">Mọi trạng thái</option>
                            <option value="available" <?= ($statusFilter === 'available') ? 'selected' : '' ?>>Đang rảnh</option>
                            <option value="delivering" <?= ($statusFilter === 'delivering') ? 'selected' : '' ?>>Đang giao</option>
                            <option value="inactive" <?= ($statusFilter === 'inactive') ? 'selected' : '' ?>>Tạm nghỉ</option>
                        </select>

                        <select name="area" class="select">
                            <option value="">Mọi khu vực</option>
                            <?php foreach ($areas as $a): ?>
                                <option value="<?= e($a) ?>" <?= ($areaFilter === $a) ? 'selected' : '' ?>><?= e($a) ?></option>
                            <?php endforeach; ?>
                        </select>

                        <button type="submit" class="btn btn-primary btn-sm">Lọc</button>
                        <?php if ($keyword !== '' || $statusFilter !== '' || $areaFilter !== ''): ?>
                            <a href="index.php" class="btn btn-secondary btn-sm">Xóa lọc</a>
                        <?php endif; ?>
                    </form>
                    */ ?>
                </div>

                <div class="table-wrap">
                    <table class="table">
                        <thead>
                            <tr>
                                <th class="col-id">#</th>
                                <th>Người vận chuyển</th>
                                <th class="col-contact">Liên hệ</th>
                                <th class="col-vehicle">Phương tiện</th>
                                <th class="col-area">Khu vực</th>
                                <th class="col-reputation">Uy tín</th>
                                <th>Trạng thái</th>
                                <th class="col-actions">Hành động</th>
                            </tr>
                        </thead>
                        <tbody>
                            <?php if (empty($shippers)): ?>
                                <tr>
                                    <td colspan="8" style="text-align: center; color: #9aa0a6; padding: 40px;">
                                        Không tìm thấy người vận chuyển nào phù hợp!
                                    </td>
                                </tr>
                            <?php else: ?>
                                <?php foreach ($shippers as $s): ?>
                                    <tr>
                                        <td><strong>#<?= $s['id'] ?></strong></td>
                                        <td>
                                            <div style="font-weight: 600; font-size: 13.5px;"><?= e($s['fullname']) ?></div>
                                            <div style="font-size: 11.5px; color: #70757a;">CCCD: <?= e($s['identity_card']) ?></div>
                                        </td>
                                        <td>
                                            <div style="font-weight: 500;"><?= e($s['phone']) ?></div>
                                            <div style="font-size: 11.5px; color: #70757a;"><?= e($s['email'] ?: 'Chưa có email') ?></div>
                                        </td>
                                        <td>
                                            <div><?= e($s['vehicle_type']) ?></div>
                                            <span style="font-size: 11.5px; color: #5f6368; font-weight: 600; text-transform: uppercase;"><?= e($s['license_plate']) ?></span>
                                        </td>
                                        <td><?= e($s['operating_area']) ?></td>
                                        <td>
                                            <div style="display: flex; align-items: center; gap: 4px; color: #b06000; font-weight: 600; font-size: 12.5px;">
                                                <?= icon('star', '', 14) ?> <?= number_format($s['rating'], 1) ?>
                                            </div>
                                            <div style="font-size: 11.5px; color: #70757a;"><?= $s['total_orders'] ?> đơn đã giao</div>
                                        </td>
                                        <td>
                                            <?php if ($s['status'] === 'available'): ?>
                                                <a href="index.php?action=toggle_status&id=<?= $s['id'] ?>" class="status-chip is-ok" title="Bấm để chuyển sang Tạm nghỉ" style="text-decoration:none;">
                                                    Đang rảnh
                                                </a>
                                            <?php elseif ($s['status'] === 'delivering'): ?>
                                                <span class="status-chip is-warn chip-static">Đang giao</span>
                                            <?php else: ?>
                                                <a href="index.php?action=toggle_status&id=<?= $s['id'] ?>" class="status-chip is-mute" title="Bấm để kích hoạt Rảnh" style="text-decoration:none;">
                                                    Tạm nghỉ
                                                </a>
                                            <?php endif; ?>
                                        </td>
                                        <td>
                                            <div style="display: flex; gap: 6px; align-items: center;">
                                        
                                                <button type="button" class="btn btn-secondary btn-icon" 
                                                        onclick='openEditModal(<?= json_encode($s, JSON_HEX_TAG | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_HEX_AMP | JSON_UNESCAPED_UNICODE) ?>)' 
                                                        title="Chỉnh sửa thông tin">
                                                    <?= icon('edit') ?>
                                                </button>

                                                <!-- NÚT XÓA: Xác nhận và xóa -->
                                                <a href="index.php?action=delete&id=<?= $s['id'] ?>" 
                                                   class="btn btn-secondary btn-icon" 
                                                   onclick="return confirm('Bạn có chắc chắn muốn xóa hồ sơ tài xế <?= addslashes(e($s['fullname'])) ?> (#<?= $s['id'] ?>)?');"
                                                   title="Xóa tài xế" style="color: #c5221f;">
                                                    <?= icon('trash') ?>
                                                </a>
                                            </div>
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

<!-- MODAL POPUP THÊM / SỬA SHIPPER  -->
<dialog class="modal" id="shipperDialog" aria-labelledby="shipperDialogTitle">
    <form class="modal-card" id="shipperForm" action="index.php" method="POST">
        <input type="hidden" name="action" id="formAction" value="create">
        <input type="hidden" name="id" id="shipperId" value="">

        <div class="modal-head">
            <div>
                <h2 class="modal-title" id="shipperDialogTitle">Thêm người vận chuyển</h2>
            </div>
            <button type="button" class="icon-btn" onclick="closeDialog()" aria-label="Đóng hộp thoại">
                <?= icon('x') ?>
            </button>
        </div>

        <div class="modal-body">
            <div class="form-grid">
                <div class="field">
                    <label class="label" for="fullname">Họ và tên <span class="req">*</span></label>
                    <input class="input" type="text" id="fullname" name="fullname" required maxlength="100" placeholder="Nguyễn Văn An">
                </div>

                <div class="field">
                    <label class="label" for="phone">Số điện thoại <span class="req">*</span></label>
                    <input class="input" type="tel" id="phone" name="phone" required maxlength="15" placeholder="0912345678">
                </div>

                <div class="field">
                    <label class="label" for="identity_card">Số CCCD / CMND <span class="req">*</span></label>
                    <input class="input" type="text" id="identity_card" name="identity_card" required maxlength="12" placeholder="001201001234">
                </div>

                <div class="field">
                    <label class="label" for="email">Email</label>
                    <input class="input" type="email" id="email" name="email" maxlength="100" placeholder="taixe@fastship.vn">
                </div>

                <div class="field">
                    <label class="label" for="vehicle_type">Loại phương tiện <span class="req">*</span></label>
                    <select class="select" id="vehicle_type" name="vehicle_type">
                        <?php foreach (vehicle_types() as $type): ?>
                            <option value="<?= e($type) ?>"><?= e($type) ?></option>
                        <?php endforeach; ?>
                    </select>
                </div>

                <div class="field">
                    <label class="label" for="license_plate">Biển số xe <span class="req">*</span></label>
                    <input class="input" type="text" id="license_plate" name="license_plate" required maxlength="20" placeholder="29-H1 845.23" style="text-transform:uppercase">
                </div>

                <div class="field">
                    <label class="label" for="operating_area">Khu vực hoạt động <span class="req">*</span></label>
                    <input class="input" type="text" id="operating_area" name="operating_area" required maxlength="100" placeholder="Quận Cầu Giấy">
                </div>

                <div class="field">
                    <label class="label" for="status">Trạng thái làm việc</label>
                    <select class="select" id="status" name="status">
                        <option value="available">Đang rảnh — sẵn sàng nhận đơn</option>
                        <option value="inactive">Tạm nghỉ — không nhận đơn</option>
                        <option value="delivering">Đang giao hàng</option>
                    </select>
                </div>
            </div>
        </div>

        <div class="modal-foot">
            <button type="button" class="btn btn-secondary" onclick="closeDialog()">Huỷ</button>
            <button type="submit" class="btn btn-primary" id="btnSave">Lưu hồ sơ</button>
        </div>
    </form>
</dialog>

<script>
function openAddModal() {
    document.getElementById('formAction').value = 'create';
    document.getElementById('shipperId').value = '';
    document.getElementById('shipperDialogTitle').textContent = 'Thêm người vận chuyển';
    document.getElementById('shipperForm').reset();
    document.getElementById('btnSave').textContent = 'Lưu hồ sơ';
    document.getElementById('shipperDialog').showModal();
}

function openEditModal(s) {
    document.getElementById('formAction').value = 'update';
    document.getElementById('shipperId').value = s.id;
    document.getElementById('shipperDialogTitle').textContent = 'Chỉnh sửa: ' + s.fullname;
    document.getElementById('fullname').value = s.fullname || '';
    document.getElementById('phone').value = s.phone || '';
    document.getElementById('identity_card').value = s.identity_card || '';
    document.getElementById('email').value = s.email || '';
    document.getElementById('vehicle_type').value = s.vehicle_type || 'Xe máy';
    document.getElementById('license_plate').value = s.license_plate || '';
    document.getElementById('operating_area').value = s.operating_area || '';
    document.getElementById('status').value = s.status || 'available';
    document.getElementById('btnSave').textContent = 'Cập nhật thay đổi';
    document.getElementById('shipperDialog').showModal();
}

function closeDialog() {
    document.getElementById('shipperDialog').close();
}
</script>

</body>
</html>
