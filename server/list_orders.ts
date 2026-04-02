import { supabaseAdmin } from './src/config/supabase.js';

async function listLatestOrders() {
    console.log('--- Listing Latest 10 Orders ---');
    const { data: orders, error } = await supabaseAdmin
        .from('orders')
        .select('id, order_code, status, created_at')
        .order('created_at', { ascending: false })
        .limit(10);

    if (error) {
        console.error('Error fetching orders:', error);
        return;
    }

    if (!orders || orders.length === 0) {
        console.log('No orders found');
        return;
    }

    orders.forEach(o => {
        console.log(`CODE: ${o.order_code} | STATUS: ${o.status} | CREATED: ${o.created_at}`);
    });
}

listLatestOrders();
