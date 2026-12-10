CREATE TABLE IF NOT EXISTS reviews (
    review_id INT AUTO_INCREMENT PRIMARY KEY,
    booking_id INT NOT NULL UNIQUE,   -- one review per stay
    customer_id INT NOT NULL,
    rating TINYINT NOT NULL,          -- 1 to 5 stars
    comment VARCHAR(500) NULL,
    status ENUM('Visible', 'Hidden') NOT NULL DEFAULT 'Visible',  -- Hidden reviews are not shown on the website
    review_date DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (booking_id) REFERENCES bookings(booking_id),
    FOREIGN KEY (customer_id) REFERENCES customers(customer_id),
    CHECK (rating BETWEEN 1 AND 5)
) /*T![auto_id_cache] AUTO_ID_CACHE=1 */;
