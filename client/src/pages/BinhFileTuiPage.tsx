'use client';

import PaperBagCalculator from '@/components/print-layout/PaperBagCalculator';

export default function BinhFileTuiPage() {
    return (
        <div className="space-y-6 animate-fade-in">
            <div>
                <h1 className="text-2xl font-bold text-foreground">Bình File Túi - Tính giá túi giấy</h1>
                <p className="text-muted-foreground">
                    Tính toán diện tích bế và chi phí sản xuất túi giấy kraft
                </p>
            </div>

            <PaperBagCalculator />
        </div>
    );
}
