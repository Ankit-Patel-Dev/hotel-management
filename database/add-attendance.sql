-- Run ONCE on local MySQL and on TiDB

CREATE TABLE IF NOT EXISTS shifts (
  shift_id INT AUTO_INCREMENT PRIMARY KEY,
  shift_name VARCHAR(30) NOT NULL UNIQUE,
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  grace_minutes INT NOT NULL DEFAULT 15
) /*T![auto_id_cache] AUTO_ID_CACHE=1 */;

CREATE TABLE IF NOT EXISTS attendance (
  attendance_id INT AUTO_INCREMENT PRIMARY KEY,
  employee_id INT NOT NULL,
  shift_id INT NOT NULL,              -- copied at marking time, so old rows never change
  attendance_date DATE NOT NULL,      -- the day the shift STARTED
  check_in DATETIME NULL,
  check_out DATETIME NULL,
  late_minutes INT NOT NULL DEFAULT 0,
  status ENUM('Present','Late','Half Day','Absent','On Leave') NOT NULL,
  marked_by VARCHAR(100) NOT NULL,
  edited_by VARCHAR(100) NULL,
  edited_at DATETIME NULL,
  note VARCHAR(200) NULL,
  FOREIGN KEY (employee_id) REFERENCES employees(employee_id),
  FOREIGN KEY (shift_id) REFERENCES shifts(shift_id),
  UNIQUE (employee_id, attendance_date)
) /*T![auto_id_cache] AUTO_ID_CACHE=1 */;

-- TiDB checks every clause against the original table: one statement each.
-- Note: if employees.shift_id already exists, these two ALTER statements fail
-- with "duplicate column" / duplicate constraint — skip them in that case.
ALTER TABLE employees ADD COLUMN shift_id INT NULL;
ALTER TABLE employees ADD FOREIGN KEY (shift_id) REFERENCES shifts(shift_id);

-- seed data (INSERT IGNORE so running twice is harmless)
INSERT IGNORE INTO shifts (shift_name, start_time, end_time, grace_minutes) VALUES
  ('Morning', '06:00:00', '14:00:00', 15),
  ('Evening', '14:00:00', '22:00:00', 15),
  ('Night',   '22:00:00', '06:00:00', 15);

-- everyone who has no shift yet starts on Morning, so nobody is locked out
UPDATE employees
   SET shift_id = (SELECT shift_id FROM shifts WHERE shift_name = 'Morning')
 WHERE shift_id IS NULL;

-- check
SELECT employee_id, name, designation, status, shift_id FROM employees;
