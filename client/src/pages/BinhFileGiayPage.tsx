'use client';

import PrintLayoutCalculator from '@/components/print-layout/PrintLayoutCalculator';

export default function BinhFileGiayPage() {
    return (
        <div className="space-y-6 animate-fade-in">
            <div>
                <h1 className="text-2xl font-bold text-foreground">Bình File - Tính toán bố trí in</h1>
                <p className="text-muted-foreground">
                    Công cụ tính toán tối ưu số lượng sản phẩm bố trí trên khổ giấy in
                </p>
            </div>

            <PrintLayoutCalculator />
        </div>
    );
}
