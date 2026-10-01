SELECT admin_id, username, LEFT(password_hash, 10) AS hash_start FROM admins;

UPDATE room_types SET price_per_night = 6500 WHERE room_type_id = 1;

USE hotel_management;

INSERT INTO customers (name, email, password_hash, phone)
VALUES ('Test Guest', 'test@example.com', 'not-a-real-hash', '9999999999');

INSERT INTO bookings (customer_id, room_id, check_in, check_out, booking_status)
SELECT customer_id, 7, '2026-11-10', '2026-11-15', 'Confirmed'
FROM customers WHERE email = 'test@example.com';

INSERT INTO bookings (customer_id, room_id, check_in, check_out, booking_status)
SELECT customer_id, 8, '2026-11-10', '2026-11-15', 'Confirmed'
FROM customers WHERE email = 'test@example.com';

DELETE FROM bookings WHERE customer_id = (SELECT customer_id FROM customers WHERE email = 'test@example.com');
DELETE FROM customers WHERE email = 'test@example.com';