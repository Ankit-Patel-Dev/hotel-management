USE hotel_management;

START TRANSACTION;

-- children first, because of the foreign keys
DELETE FROM payments;
DELETE FROM service_usage;
DELETE FROM bookings;
DELETE FROM customers;

-- rooms go back to normal: anything Occupied becomes Available.
-- Rooms in Maintenance are left as they are.
UPDATE rooms SET status = 'Available' WHERE status = 'Occupied';

COMMIT;

-- check: all of these should be 0
SELECT (SELECT COUNT(*) FROM customers)     AS customers,
       (SELECT COUNT(*) FROM bookings)      AS bookings,
       (SELECT COUNT(*) FROM payments)      AS payments,
       (SELECT COUNT(*) FROM service_usage) AS service_usage;
       
       DELETE FROM attendance;
ALTER TABLE payments AUTO_INCREMENT = 1;
ALTER TABLE service_usage AUTO_INCREMENT = 1;
ALTER TABLE bookings AUTO_INCREMENT = 1;
ALTER TABLE customers AUTO_INCREMENT = 1;