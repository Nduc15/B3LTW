<?php
// ==============================================================
// CONNECT.PHP - KẾT NỐI CƠ SỞ DỮ LIỆU MYSQL & HÀM TIỆN ÍCH
// ==============================================================

define('DB_HOST', 'localhost');
define('DB_USER', 'root');
define('DB_PASS', '');
define('DB_NAME', 'quanly_giaohang');
define('APP_NAME', 'FastShip');

if (session_status() === PHP_SESSION_NONE) {
    session_start();
}

function getDB(): PDO {
    static $pdo = null;
    if ($pdo === null) {
        $ports = [3306, 3307];
        $lastError = '';

        foreach ($ports as $port) {
            try {
                $dsn = "mysql:host=" . DB_HOST . ";port=" . $port . ";dbname=" . DB_NAME . ";charset=utf8mb4";
                $options = [
                    PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
                    PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
                    PDO::ATTR_EMULATE_PREPARES   => false,
                ];
                $pdo = new PDO($dsn, DB_USER, DB_PASS, $options);
                break;
            } catch (PDOException $e) {
                $lastError = $e->getMessage();
            }
        }

        if ($pdo === null) {
            die("<div style='color:red;padding:20px;font-family:sans-serif;'>
                <h3>Lỗi kết nối MySQL!</h3>
                <p>{$lastError}</p>
                <p>Vui lòng bật MySQL trong XAMPP và import file <b>database.sql</b>.</p>
            </div>");
        }
    }
    return $pdo;
}

function e(?string $str): string {
    return htmlspecialchars((string)$str, ENT_QUOTES, 'UTF-8');
}

function vehicle_types(): array {
    return ['Xe máy', 'Xe máy điện', 'Xe bán tải', 'Xe tải nhỏ', 'Xe ba gác'];
}

// Bộ icon SVG nội tuyến của FastShip
function icon(string $name, string $class = '', int $size = 16): string {
    static $paths = [
        'truck'        => '<path d="M14 17V7a1 1 0 0 0-1-1H2a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h1"/><path d="M14 9h3.6a1 1 0 0 1 .8.4L21 13v4a1 1 0 0 1-1 1h-1"/><circle cx="7" cy="18" r="2"/><circle cx="17" cy="18" r="2"/>',
        'package'      => '<path d="M12 2.5 21 7v10l-9 4.5L3 17V7l9-4.5Z"/><path d="m3 7 9 4.5L21 7"/><path d="M12 21.5V11.5"/>',
        'search'       => '<circle cx="11" cy="11" r="7"/><path d="m20.5 20.5-4.2-4.2"/>',
        'plus'         => '<path d="M12 5v14M5 12h14"/>',
        'refresh'      => '<path d="M21 4v6h-6"/><path d="M3 20v-6h6"/><path d="M3.6 9a9 9 0 0 1 14.7-3.4L21 8"/><path d="M20.4 15a9 9 0 0 1-14.7 3.4L3 16"/>',
        'edit'         => '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
        'trash'        => '<path d="M3 6h18"/><path d="M19 6v13a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2"/><path d="M10 11v6M14 11v6"/>',
        'x'            => '<path d="M18 6 6 18M6 6l12 12"/>',
        'info'         => '<circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><path d="M12 8h.01"/>',
        'check'        => '<path d="M20 6 9 17l-5-5"/>',
        'star'         => '<path d="m12 2.8 2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.6l-5.8 3.1 1.1-6.5L2.6 9.6l6.5-.9Z"/>',
    ];
    $svg = $paths[$name] ?? '';
    return '<svg class="i ' . $class . '" width="' . $size . '" height="' . $size . '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">' . $svg . '</svg>';
}
