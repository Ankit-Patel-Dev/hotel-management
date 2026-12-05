-- TiDB Cloud version: run once on a NEW database (no DROP, so it never wipes data).
-- If hotel_management already exists, DROP it first so the collation applies.
CREATE DATABASE IF NOT EXISTS hotel_management CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci;  -- case-insensitive text (TiDB default is case-sensitive)
USE hotel_management;

-- ---------- Tables ----------

CREATE TABLE admins (
    admin_id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    username VARCHAR(50) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    email VARCHAR(100) UNIQUE
);

CREATE TABLE employees (
    employee_id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    phone VARCHAR(20),
    email VARCHAR(100) UNIQUE,
    department VARCHAR(50),
    designation VARCHAR(50) NOT NULL,
    username VARCHAR(50) UNIQUE,
    password_hash VARCHAR(255),
    login_required BOOLEAN DEFAULT FALSE,
    joining_date DATE,
    salary DECIMAL(10,2),
    status ENUM('Active', 'Terminated') DEFAULT 'Active'
);

CREATE TABLE customers (
    customer_id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(100) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    phone VARCHAR(20),
    address TEXT,
    id_proof_type VARCHAR(50),
    id_proof_number VARCHAR(100)
);

CREATE TABLE room_types (
    room_type_id INT AUTO_INCREMENT PRIMARY KEY,
    type_name VARCHAR(50) NOT NULL UNIQUE,
    price_per_night DECIMAL(10,2) NOT NULL,
    capacity INT NOT NULL,
    description TEXT
);

CREATE TABLE rooms (
    room_id INT AUTO_INCREMENT PRIMARY KEY,
    room_number VARCHAR(10) NOT NULL UNIQUE,
    room_type_id INT NOT NULL,
    floor INT NOT NULL,
    status ENUM('Available', 'Occupied', 'Maintenance') DEFAULT 'Available',
    FOREIGN KEY (room_type_id) REFERENCES room_types(room_type_id)
);

CREATE TABLE bookings (
    booking_id INT AUTO_INCREMENT PRIMARY KEY,
    customer_id INT NOT NULL,
    room_id INT NOT NULL,
    check_in DATE NOT NULL,
    check_out DATE NOT NULL,
    booking_date DATETIME DEFAULT CURRENT_TIMESTAMP,
    booking_status ENUM('Pending', 'Confirmed', 'Cancelled', 'Completed') DEFAULT 'Pending',
    -- when staff actually pressed Check-in / Check-out, and who did it
    checked_in_at DATETIME NULL,
    checked_in_by VARCHAR(100) NULL,
    checked_out_at DATETIME NULL,
    checked_out_by VARCHAR(100) NULL,
    FOREIGN KEY (customer_id) REFERENCES customers(customer_id),
    FOREIGN KEY (room_id) REFERENCES rooms(room_id),
    CHECK (check_out > check_in)
);

CREATE TABLE payments (
    payment_id INT AUTO_INCREMENT PRIMARY KEY,
    booking_id INT NOT NULL,
    amount DECIMAL(10,2) NOT NULL,
    payment_date DATETIME DEFAULT CURRENT_TIMESTAMP,
    payment_method ENUM('Cash', 'UPI', 'Card', 'Razorpay') NOT NULL,
    payment_status ENUM('Pending', 'Paid', 'Refunded') DEFAULT 'Pending',
    -- filled only for online (Razorpay) payments; UNIQUE stops the same payment being saved twice
    razorpay_order_id VARCHAR(50) NULL UNIQUE,
    razorpay_payment_id VARCHAR(50) NULL UNIQUE,
    razorpay_signature VARCHAR(255) NULL,
    FOREIGN KEY (booking_id) REFERENCES bookings(booking_id)
);

CREATE TABLE services (
    service_id INT AUTO_INCREMENT PRIMARY KEY,
    service_name VARCHAR(100) NOT NULL UNIQUE,
    price DECIMAL(10,2) NOT NULL,
    description TEXT,
    status ENUM('Available', 'Unavailable') DEFAULT 'Available'
);

CREATE TABLE service_usage (
    usage_id INT AUTO_INCREMENT PRIMARY KEY,
    booking_id INT NOT NULL,
    service_id INT NOT NULL,
    quantity INT NOT NULL DEFAULT 1,
    usage_date DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (booking_id) REFERENCES bookings(booking_id),
    FOREIGN KEY (service_id) REFERENCES services(service_id)
);

-- ---------- Sample data ----------

INSERT INTO room_types (type_name, price_per_night, capacity, description) VALUES
('Standard', 6000.00, 2, 'Comfortable room with AC, TV and free Wi-Fi.'),
('Deluxe', 9500.00, 2, 'Spacious room with a balcony and city view.'),
('Executive Suite', 15000.00, 4, 'Premium suite with a living area and modern amenities.'),
('Presidential Suite', 25000.00, 6, 'Our finest suite with a living area, private dining and workspace.');

INSERT INTO rooms (room_number, room_type_id, floor, status) VALUES
('101', 1, 1, 'Available'),
('102', 1, 1, 'Available'),
('201', 2, 2, 'Available'),
('202', 2, 2, 'Maintenance'),
('301', 3, 3, 'Available'),
('302', 3, 3, 'Available'),
('401', 4, 4, 'Available'),
('402', 4, 4, 'Available');

INSERT INTO services (service_name, price, description) VALUES
('Room Service', 300.00, 'Food and drinks delivered to your room.'),
('Laundry', 200.00, 'Same-day laundry service.'),
('Airport Pickup', 800.00, 'Pickup from the airport by hotel car.'),
('Spa', 1500.00, 'Relaxing spa session.');