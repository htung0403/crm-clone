'use client';

import BoxCalculator from "@/components/print-layout/BoxCalculator";

export default function BinhFileHopPage() {
    return (
        <div className="space-y-6 animate-fade-in">
            <div>
                <h1 className="text-2xl font-bold text-foreground">Bình File Hộp - Tính giá hộp giấy</h1>
                <p className="text-muted-foreground">
                    Tính toán diện tích bế và chi phí sản xuất hộp carton
                </p>
            </div>

            <BoxCalculator />
        </div>
    );
}
