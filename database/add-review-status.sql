ALTER TABLE reviews
    ADD COLUMN status ENUM('Visible', 'Hidden') NOT NULL DEFAULT 'Visible';
