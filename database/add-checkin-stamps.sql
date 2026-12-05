-- Run ONCE on an existing database (local MySQL and TiDB). Adds the four
-- columns that record when (and by whom) staff actually checked a guest
-- in or out. It does not touch any other table or data.
--
-- TiDB checks every AFTER clause against the original table, so the columns
-- are added one statement at a time and without AFTER.
USE hotel_management;

ALTER TABLE bookings ADD COLUMN checked_in_at DATETIME NULL;
ALTER TABLE bookings ADD COLUMN checked_in_by VARCHAR(100) NULL;
ALTER TABLE bookings ADD COLUMN checked_out_at DATETIME NULL;
ALTER TABLE bookings ADD COLUMN checked_out_by VARCHAR(100) NULL;

-- Existing history: stamp it from the planned dates so the report keeps its
-- rows. The staff name stays NULL for these, and the report shows a dash.
UPDATE bookings
   SET checked_in_at = check_in
 WHERE checked_in_at IS NULL
   AND booking_status IN ('Confirmed', 'Completed')
   AND check_in <= CURDATE();

UPDATE bookings
   SET checked_out_at = check_out
 WHERE checked_out_at IS NULL
   AND booking_status = 'Completed';

-- check
SELECT booking_id, booking_status, check_in, check_out,
       checked_in_at, checked_in_by, checked_out_at, checked_out_by
  FROM bookings;
