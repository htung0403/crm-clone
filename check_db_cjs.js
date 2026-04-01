
const { createClient } = require('@supabase/supabase-js');
const dotenv = require('dotenv');
const path = require('path');

dotenv.config({ path: path.join(__dirname, 'server/.env') });

const supabaseUrl = process.env.VITE_SUPABASE_URL || 'https://xxx.supabase.co';
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseKey) {
    console.error('Missing SUPABASE_SERVICE_ROLE_KEY');
    process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

async function checkData() {
    try {
        const { data: trans, error } = await supabase
            .from('transactions')
            .select('code, order_id, order_code, category, amount')
            .order('created_at', { ascending: false })
            .limit(10);

        if (error) {
            console.error('Error fetching transactions:', error);
            return;
        }

        console.log('Last 10 transactions:');
        console.table(trans);

        const orderIds = trans.filter(t => t.order_id).map(t => t.order_id);
        if (orderIds.length > 0) {
            const { data: orders, error: oError } = await supabase
                .from('orders')
                .select('id, order_code, customer_id')
                .in('id', orderIds);
            
            if (oError) {
                console.error('Error fetching orders:', oError);
                return;
            }

            console.log('Linked orders:');
            console.table(orders);

            const customerIds = orders.filter(o => o.customer_id).map(o => o.customer_id);
            if (customerIds.length > 0) {
                const { data: customers } = await supabase
                    .from('customers')
                    .select('id, name, phone')
                    .in('id', customerIds);
                
                console.log('Customers:');
                console.table(customers);
            }
        }
    } catch (err) {
        console.error('Unexpected error:', err);
    }
}

checkData();
