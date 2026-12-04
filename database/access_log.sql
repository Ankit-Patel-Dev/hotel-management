-- Run ONCE on an existing database (local MySQL and TiDB). Adds the 10th table.
-- It does not touch any existing table or data.
USE hotel_management;

-- one row for every time a guest or a staff member goes IN or OUT of the hotel.
-- rows are only ever added, never edited or deleted (this is the legal record)
CREATE TABLE access_log (
    log_id INT AUTO_INCREMENT PRIMARY KEY,
    customer_id INT NULL,          -- set for a guest
    employee_id INT NULL,          -- set for a manager or receptionist
    admin_id INT NULL,             -- set for the admin
    booking_id INT NULL,           -- the stay a guest movement belongs to
    direction ENUM('In', 'Out') NOT NULL,
    logged_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    recorded_by VARCHAR(100) NOT NULL,   -- who pressed the button
    FOREIGN KEY (customer_id) REFERENCES customers(customer_id),
    FOREIGN KEY (employee_id) REFERENCES employees(employee_id),
    FOREIGN KEY (admin_id) REFERENCES admins(admin_id),
    FOREIGN KEY (booking_id) REFERENCES bookings(booking_id),
    -- exactly one person column must be filled
    CHECK ((customer_id IS NOT NULL) + (employee_id IS NOT NULL) + (admin_id IS NOT NULL) = 1),
    INDEX idx_access_time (logged_at)
);