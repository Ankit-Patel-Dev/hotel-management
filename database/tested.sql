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


SELECT customer_id, email, LEFT(password_hash,7) FROM customers;


show tables;

select * from customers;
SELECT room_number, status FROM rooms;
select * from rooms;

SELECT b.booking_id, SUM(p.amount) AS paid
FROM bookings b
JOIN payments p ON p.booking_id = b.booking_id
WHERE p.payment_status = 'Paid'
GROUP BY b.booking_id;

-- changing the service price  
UPDATE services SET price = 350 WHERE service_id = 1;
select * from services;
UPDATE services SET price = 250 WHERE service_id = 2;
select * from services;
UPDATE services SET price = 300 WHERE service_id = 1;
select * from services;
UPDATE services SET price = 200 WHERE service_id = 2;
select * from services;


UPDATE services SET status = 'Available' WHERE service_id = 1;


SELECT b.booking_id, s.service_name, su.quantity, su.quantity * s.price AS cost
FROM service_usage su
JOIN services s ON su.service_id = s.service_id
JOIN bookings b ON su.booking_id = b.booking_id;


-- customers name cahnges
select * from customers;

SELECT payment_status, COUNT(*) AS payments, SUM(amount) AS total
FROM payments
GROUP BY payment_status;
SELECT employee_id, name, designation, username, login_required, status FROM employees;


-- Demo data, so the charts have something to show in admin report

USE hotel_management;

INSERT INTO customers (name, email, password_hash, phone)
VALUES ('Demo Guest', 'demo.guest@example.com', 'not-a-real-hash', '9000000000');
SET @cid = LAST_INSERT_ID();

-- past completed stays in different months and room types
INSERT INTO bookings (customer_id, room_id, check_in, check_out, booking_status) VALUES
(@cid, (SELECT room_id FROM rooms WHERE room_number = '101'), DATE_SUB(CURDATE(), INTERVAL 150 DAY), DATE_SUB(CURDATE(), INTERVAL 147 DAY), 'Completed'),
(@cid, (SELECT room_id FROM rooms WHERE room_number = '201'), DATE_SUB(CURDATE(), INTERVAL 120 DAY), DATE_SUB(CURDATE(), INTERVAL 117 DAY), 'Completed'),
(@cid, (SELECT room_id FROM rooms WHERE room_number = '301'), DATE_SUB(CURDATE(), INTERVAL 90 DAY),  DATE_SUB(CURDATE(), INTERVAL 86 DAY),  'Completed'),
(@cid, (SELECT room_id FROM rooms WHERE room_number = '401'), DATE_SUB(CURDATE(), INTERVAL 60 DAY),  DATE_SUB(CURDATE(), INTERVAL 58 DAY),  'Completed'),
(@cid, (SELECT room_id FROM rooms WHERE room_number = '102'), DATE_SUB(CURDATE(), INTERVAL 35 DAY),  DATE_SUB(CURDATE(), INTERVAL 32 DAY),  'Completed'),
(@cid, (SELECT room_id FROM rooms WHERE room_number = '302'), DATE_SUB(CURDATE(), INTERVAL 12 DAY),  DATE_SUB(CURDATE(), INTERVAL 9 DAY),   'Completed'),
(@cid, (SELECT room_id FROM rooms WHERE room_number = '201'), DATE_SUB(CURDATE(), INTERVAL 6 DAY),   DATE_SUB(CURDATE(), INTERVAL 3 DAY),   'Completed');

-- each completed stay is paid in full on its check-out day, by Cash, UPI or Card in turn
INSERT INTO payments (booking_id, amount, payment_date, payment_method, payment_status)
SELECT b.booking_id,
       DATEDIFF(b.check_out, b.check_in) * rt.price_per_night,
       b.check_out,
       ELT(1 + MOD(b.booking_id, 3), 'Cash', 'UPI', 'Card'),
       'Paid'
FROM bookings b
JOIN rooms r ON b.room_id = r.room_id
JOIN room_types rt ON r.room_type_id = rt.room_type_id
WHERE b.customer_id = @cid AND b.booking_status = 'Completed';

-- one upcoming confirmed booking, part paid, with services (shows in Outstanding Balances)
INSERT INTO bookings (customer_id, room_id, check_in, check_out, booking_status)
VALUES (@cid, (SELECT room_id FROM rooms WHERE room_number = '402'),
        DATE_ADD(CURDATE(), INTERVAL 10 DAY), DATE_ADD(CURDATE(), INTERVAL 13 DAY), 'Confirmed');
SET @bid = LAST_INSERT_ID();

INSERT INTO payments (booking_id, amount, payment_method, payment_status)
VALUES (@bid, 30000, 'UPI', 'Paid');

INSERT INTO service_usage (booking_id, service_id, quantity) VALUES
(@bid, (SELECT service_id FROM services WHERE service_name = 'Spa'), 1),
(@bid, (SELECT service_id FROM services WHERE service_name = 'Laundry'), 2);


--  delete inserted data 

SET SQL_SAFE_UPDATES = 0;
USE hotel_management;

DELETE FROM service_usage WHERE booking_id IN (
    SELECT booking_id FROM bookings WHERE customer_id = (SELECT customer_id FROM customers WHERE email = 'demo.guest@example.com'));
DELETE FROM payments WHERE booking_id IN (
    SELECT booking_id FROM bookings WHERE customer_id = (SELECT customer_id FROM customers WHERE email = 'demo.guest@example.com'));
DELETE FROM bookings WHERE customer_id = (SELECT customer_id FROM customers WHERE email = 'demo.guest@example.com');
DELETE FROM customers WHERE email = 'demo.guest@example.com';
SET SQL_SAFE_UPDATES = 1;


SELECT SUM(amount) FROM payments WHERE payment_status = 'Paid';