-- ==============================================================
-- CSDL: quanly_giaohang (Hệ thống quản lý người vận chuyển)
-- Bảng mã: utf8mb4_unicode_ci
-- ==============================================================

CREATE DATABASE IF NOT EXISTS `quanly_giaohang` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE `quanly_giaohang`;

-- 1. Bảng tài khoản (Users: Admin & Khách hàng)
CREATE TABLE IF NOT EXISTS `users` (
    `id` INT AUTO_INCREMENT PRIMARY KEY,
    `username` VARCHAR(50) NOT NULL UNIQUE,
    `password` VARCHAR(255) NOT NULL,
    `fullname` VARCHAR(100) NOT NULL,
    `email` VARCHAR(100) NOT NULL,
    `phone` VARCHAR(20) NOT NULL,
    `role` ENUM('admin', 'customer') NOT NULL DEFAULT 'customer',
    `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Bảng Người vận chuyển (Shippers) - Module trọng tâm
CREATE TABLE IF NOT EXISTS `shippers` (
    `id` INT AUTO_INCREMENT PRIMARY KEY,
    `fullname` VARCHAR(100) NOT NULL,
    `phone` VARCHAR(20) NOT NULL UNIQUE,
    `email` VARCHAR(100) DEFAULT NULL,
    `identity_card` VARCHAR(20) NOT NULL, -- CMND/CCCD
    `vehicle_type` VARCHAR(50) NOT NULL,  -- Xe máy, Xe bán tải, Xe tải nhỏ, Xe điện
    `license_plate` VARCHAR(30) NOT NULL, -- Biển số xe (VD: 29A-123.45)
    `operating_area` VARCHAR(100) NOT NULL, -- Khu vực hoạt động (Quận 1, Cầu Giấy, Hải Châu, ...)
    `status` ENUM('available', 'delivering', 'inactive') NOT NULL DEFAULT 'available', 
    -- available: Đang rảnh (sẵn sàng nhận đơn)
    -- delivering: Đang giao hàng
    -- inactive: Tạm ngưng hoạt động / Nghỉ
    `rating` DECIMAL(2,1) DEFAULT 5.0, -- Điểm đánh giá (1.0 đến 5.0)
    `total_orders` INT DEFAULT 0,      -- Tổng đơn đã giao thành công
    `avatar` VARCHAR(255) DEFAULT 'default-avatar.png',
    `deleted_at` DATETIME DEFAULT NULL, -- Xoá mềm: giữ hồ sơ để không mất lịch sử đơn hàng
    `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
    `updated_at` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX `idx_shippers_status` (`status`),
    INDEX `idx_shippers_area` (`operating_area`),
    INDEX `idx_shippers_deleted` (`deleted_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Bảng Đơn vận chuyển (Orders) để gắn kết giữa Khách hàng và Shipper
CREATE TABLE IF NOT EXISTS `delivery_orders` (
    `id` INT AUTO_INCREMENT PRIMARY KEY,
    `order_code` VARCHAR(20) NOT NULL UNIQUE,
    `customer_id` INT NOT NULL,
    `shipper_id` INT DEFAULT NULL,
    `preferred_shipper_id` INT DEFAULT NULL, -- Tài xế khách mong muốn (nguyện vọng, chờ điều phối xác nhận)
    `sender_address` VARCHAR(255) NOT NULL,
    `receiver_name` VARCHAR(100) NOT NULL,
    `receiver_phone` VARCHAR(20) NOT NULL,
    `receiver_address` VARCHAR(255) NOT NULL,
    `package_desc` TEXT,
    `shipping_fee` DECIMAL(10,2) NOT NULL DEFAULT 30000.00,
    `status` ENUM('pending', 'delivering', 'completed', 'cancelled') DEFAULT 'pending',
    `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
    INDEX `idx_orders_status` (`status`),
    INDEX `idx_orders_created` (`created_at`),
    INDEX `idx_orders_preferred` (`preferred_shipper_id`),
    FOREIGN KEY (`customer_id`) REFERENCES `users`(`id`) ON DELETE CASCADE,
    FOREIGN KEY (`shipper_id`) REFERENCES `shippers`(`id`) ON DELETE SET NULL,
    FOREIGN KEY (`preferred_shipper_id`) REFERENCES `shippers`(`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ==============================================================
-- DỮ LIỆU MẪU (SEED DATA)
-- Mật khẩu của cả 3 tài khoản mẫu là: 123456
-- (băm bằng password_hash() — đăng nhập kiểm tra bằng password_verify())
-- ==============================================================

-- Tài khoản người dùng mẫu
INSERT INTO `users` (`id`, `username`, `password`, `fullname`, `email`, `phone`, `role`) VALUES
(1, 'admin', '$2y$12$20C/2qA8GOXiANy3ku/IpuuebroTYcDXTuU1Xu.jkRpvVg88RdgZi', 'Nguyễn Quản Trị (Admin)', 'admin@giaohang.vn', '0901234567', 'admin'),
(2, 'khachhang1', '$2y$12$20C/2qA8GOXiANy3ku/IpuuebroTYcDXTuU1Xu.jkRpvVg88RdgZi', 'Trần Thị Mỹ Linh', 'mylinh@gmail.com', '0988776655', 'customer'),
(3, 'khachhang2', '$2y$12$20C/2qA8GOXiANy3ku/IpuuebroTYcDXTuU1Xu.jkRpvVg88RdgZi', 'Lê Hoàng Nam', 'hoangnam@gmail.com', '0912348899', 'customer')
ON DUPLICATE KEY UPDATE `fullname`=VALUES(`fullname`);

-- Danh sách Shipper mẫu (vehicle_type khớp đúng 5 nhóm trong form thêm/sửa)
INSERT INTO `shippers` (`id`, `fullname`, `phone`, `email`, `identity_card`, `vehicle_type`, `license_plate`, `operating_area`, `status`, `rating`, `total_orders`) VALUES
(1, 'Phạm Văn Hùng', '0935123456', 'hung.pv@shipper.vn', '001201004567', 'Xe máy', '29-H1 845.23', 'Quận Cầu Giấy', 'available', 4.9, 142),
(2, 'Nguyễn Tiến Dũng', '0978654321', 'dung.nt@shipper.vn', '001201007891', 'Xe máy', '29-B2 567.89', 'Quận Đống Đa', 'delivering', 4.8, 98),
(3, 'Trương Quốc Bảo', '0905334455', 'bao.tq@shipper.vn', '001201003412', 'Xe tải nhỏ', '29C-998.11', 'Quận Nam Từ Liêm', 'available', 5.0, 215),
(4, 'Lê Văn Khải', '0918776633', 'khai.lv@shipper.vn', '001201008823', 'Xe máy điện', '29-MD1 123.44', 'Quận Thanh Xuân', 'available', 4.7, 76),
(5, 'Đỗ Mạnh Thắng', '0989223344', 'thang.dm@shipper.vn', '001201009944', 'Xe máy', '29-G1 456.78', 'Quận Hoàn Kiếm', 'inactive', 4.5, 45),
(6, 'Võ Minh Trí', '0945887711', 'tri.vm@shipper.vn', '001201001199', 'Xe bán tải', '29C-678.90', 'Quận Cầu Giấy', 'available', 4.9, 180)
ON DUPLICATE KEY UPDATE `fullname`=VALUES(`fullname`);

-- Đơn hàng mẫu phong phú phục vụ quản lý & thống kê doanh thu
INSERT INTO `delivery_orders` (`id`, `order_code`, `customer_id`, `shipper_id`, `sender_address`, `receiver_name`, `receiver_phone`, `receiver_address`, `package_desc`, `shipping_fee`, `status`, `created_at`) VALUES
(1, 'DH-20261101', 2, 1, '12 Chùa Bộc, Đống Đa, Hà Nội', 'Hoàng Minh Tuấn', '0971239999', '55 Trần Duy Hưng, Cầu Giấy, Hà Nội', 'Tài liệu hợp đồng kinh doanh', 35000.00, 'completed', '2026-11-01 08:30:00'),
(2, 'DH-20261102', 2, 2, '88 Cầu Giấy, Hà Nội', 'Bùi Thu Nga', '0988112233', '102 Xã Đàn, Đống Đa, Hà Nội', 'Áo khoác gió thời trang', 30000.00, 'delivering', '2026-11-04 14:15:00'),
(3, 'DH-20261103', 3, NULL, '234 Phạm Văn Đồng, Bắc Từ Liêm', 'Nguyễn Văn Đạt', '0904556677', '18 Mỹ Đình, Nam Từ Liêm', 'Thùng linh kiện máy tính', 60000.00, 'pending', '2026-11-04 15:40:00'),
(4, 'DH-20261104', 3, 1, '45 Hoàng Cầu, Đống Đa, Hà Nội', 'Đặng Thúy Hằng', '0912445566', '12 Xuân Thủy, Cầu Giấy, Hà Nội', 'Hộp mỹ phẩm Hàn Quốc', 40000.00, 'completed', '2026-11-02 09:20:00'),
(5, 'DH-20261105', 2, 3, '15 Đại Cồ Việt, Hai Bà Trưng', 'Vũ Quốc Anh', '0934112288', '77 Lê Đức Thọ, Nam Từ Liêm', 'Thiết bị điện gia dụng (12kg)', 95000.00, 'completed', '2026-11-02 11:00:00'),
(6, 'DH-20261106', 3, 6, '29 Liễu Giai, Ba Đình, Hà Nội', 'Trịnh Cẩm Tú', '0987332211', '100 Nguyễn Phong Sắc, Cầu Giấy', 'Kiện hàng đồ gỗ thủ công', 120000.00, 'completed', '2026-11-03 10:15:00'),
(7, 'DH-20261107', 2, 4, '68 Nguyễn Trãi, Thanh Xuân, Hà Nội', 'Phan Thanh Hải', '0909887766', '24 Thái Hà, Đống Đa, Hà Nội', 'Giày thể thao cao cấp', 35000.00, 'completed', '2026-11-03 14:30:00'),
(8, 'DH-20261108', 3, 1, '10 Duy Tân, Cầu Giấy, Hà Nội', 'Ngô Bảo Châu', '0966554433', '89 Giải Phóng, Hai Bà Trưng', 'Hồ sơ tuyển dụng nhân sự', 45000.00, 'completed', '2026-11-03 16:50:00'),
(9, 'DH-20261109', 2, 6, '150 Tây Sơn, Đống Đa, Hà Nội', 'Lý Hải Đăng', '0943221100', '60 Trung Kính, Cầu Giấy, Hà Nội', 'Bàn trà mini lắp ráp', 85000.00, 'completed', '2026-11-04 09:10:00'),
(10, 'DH-20261110', 3, 4, '90 Khuất Duy Tiến, Thanh Xuân', 'Dương Thùy Chi', '0977665544', '33 Hoàng Đạo Thúy, Cầu Giấy', 'Túi quà sinh nhật bạn', 30000.00, 'completed', '2026-11-04 10:45:00'),
(11, 'DH-20261111', 2, 3, '50 Nguyễn Hoàng, Nam Từ Liêm', 'Mai Văn Quân', '0981998877', '120 Láng Hạ, Đống Đa, Hà Nội', 'Máy in văn phòng cũ', 65000.00, 'completed', '2026-11-04 11:20:00'),
(12, 'DH-20261112', 3, 1, '72 Trần Phú, Hà Đông, Hà Nội', 'Bùi Lan Anh', '0936778899', '40 Cầu Giấy, Hà Nội', 'Bó hoa tươi chúc mừng', 50000.00, 'completed', '2026-11-04 13:00:00'),
(13, 'DH-20261113', 2, NULL, '20 Võ Chí Công, Tây Hồ, Hà Nội', 'Trần Đình Trọng', '0919334455', '56 Nguyễn Chánh, Cầu Giấy', 'Thùng thực phẩm sạch', 45000.00, 'pending', '2026-11-04 16:10:00'),
(14, 'DH-20261114', 3, NULL, '105 Lạc Long Quân, Tây Hồ', 'Phạm Quỳnh Như', '0908123456', '88 Kim Mã, Ba Đình, Hà Nội', 'Sách giáo trình đại học', 30000.00, 'pending', '2026-11-04 16:30:00'),
(15, 'DH-20261115', 2, 2, '35 Tôn Thất Tùng, Đống Đa', 'Lê Khánh Linh', '0973112244', '9 Hoàng Quốc Việt, Cầu Giấy', 'Quần áo thời trang mùa đông', 35000.00, 'cancelled', '2026-11-03 17:00:00')
ON DUPLICATE KEY UPDATE `order_code`=VALUES(`order_code`);
