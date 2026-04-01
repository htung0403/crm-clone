
import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.join(__dirname, '../server/.env') });

const supabaseUrl = process.env.VITE_SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseKey) {
    console.error('Missing env vars');
    process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

async function checkData() {
    const { data: trans, error } = await supabase
        .from('transactions')
        .select('code, order_id, order_code')
        .order('created_at', { ascending: false })
        .limit(5);

    if (error) {
        console.error('Error:', error);
        return;
    }

    console.log('Last 5 transactions from table "transactions":');
    console.log(JSON.stringify(trans, null, 2));

    const orderIds = trans.filter(t => t.order_id).map(t => t.order_id);
    if (orderIds.length > 0) {
        const { data: orders } = await supabase
            .from('orders')
            .select('id, order_code, customer_id')
            .in('id', orderIds);
        
        console.log('Associated orders details:');
        console.log(JSON.stringify(orders, null, 2));
    }
}

checkData();
