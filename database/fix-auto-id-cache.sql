-- Run ONCE on TiDB Cloud to stop AUTO_INCREMENT IDs from jumping by 30,000
-- across Serverless restarts/idle periods.
-- Note: Existing rows (e.g. 30001, 60001) keep their current IDs; all new
-- inserts after running this increment by +1 without 30,000 gaps.

ALTER TABLE admins AUTO_ID_CACHE = 1;
ALTER TABLE shifts AUTO_ID_CACHE = 1;
ALTER TABLE employees AUTO_ID_CACHE = 1;
ALTER TABLE attendance AUTO_ID_CACHE = 1;
ALTER TABLE customers AUTO_ID_CACHE = 1;
ALTER TABLE room_types AUTO_ID_CACHE = 1;
ALTER TABLE rooms AUTO_ID_CACHE = 1;
ALTER TABLE bookings AUTO_ID_CACHE = 1;
ALTER TABLE payments AUTO_ID_CACHE = 1;
ALTER TABLE services AUTO_ID_CACHE = 1;
ALTER TABLE service_usage AUTO_ID_CACHE = 1;
