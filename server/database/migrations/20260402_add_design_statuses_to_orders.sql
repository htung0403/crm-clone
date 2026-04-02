-- Drop the existing check constraint
ALTER TABLE orders DROP CONSTRAINT IF EXISTS orders_status_check;

-- Add the new check constraint with design and production statuses
ALTER TABLE orders ADD CONSTRAINT orders_status_check 
    CHECK (status IN (
        'before_sale', 
        'in_progress', 
        'done', 
        'after_sale', 
        'cancelled',
        'pending',     -- Chờ thiết kế
        'designing',   // Đang thiết kế
        'approved',    // Đã duyệt thiết kế
        'printing',     // Đang in/sản xuất
        'completed'    // Hoàn thành thiết kế
    ));
