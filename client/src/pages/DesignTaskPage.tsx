'use client';

import { useState, useEffect, useCallback } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import {
    Search,
    Loader2,
    FileIcon,
    Eye,
    X,
    CheckCircle,
    Clock,
    Link2,
    ExternalLink,
    Trash2,
    FileText,
    Image as ImageIcon,
    PlusCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/lib/supabase';

function extractGoogleDriveFileId(input: string): string | null {
    const trimmed = input.trim();
    if (!trimmed) return null;
    const byQuery = trimmed.match(/[?&]id=([a-zA-Z0-9_-]+)/);
    if (byQuery?.[1]) return byQuery[1];
    const byPath = trimmed.match(/\/d\/([a-zA-Z0-9_-]+)/);
    if (byPath?.[1]) return byPath[1];
    if (/^[a-zA-Z0-9_-]{10,}$/.test(trimmed)) return trimmed;
    return null;
}

interface Order {
    id: number;
    order_code: string;
    customer_id?: number;
    notes?: string;
    status: string;
    created_at: string;
    customers: {
        name: string;
        phone: string;
    };
    design_files: DesignFile[];
}

interface OrderDetail extends Order {
    request_files: DesignFile[];
    result_files: DesignFile[];
}

interface DesignFile {
    id: number;
    file_name: string;
    file_type?: string;
    google_drive_id?: string;
    thumbnail_url?: string;
    file_category?: string;
    created_at: string;
}

const statusLabels: Record<string, string> = {
    pending: 'Chờ xử lý',
    designing: 'Đang thiết kế',
    approved: 'Đã duyệt',
    printing: 'Đang in',
    completed: 'Hoàn thành',
};

export default function DesignTasksPage() {
    const [orders, setOrders] = useState<Order[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState('');
    const [selectedOrder, setSelectedOrder] = useState<OrderDetail | null>(null);
    const [linkInput, setLinkInput] = useState('');
    const [fileNameInput, setFileNameInput] = useState('');
    const [thumbnailLinkInput, setThumbnailLinkInput] = useState('');
    const [activeTab, setActiveTab] = useState<'pending' | 'designing' | 'completed' | 'all'>('pending');
    const [isParsing, setIsParsing] = useState(false);
    const [isAdding, setIsAdding] = useState(false);
    const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);
    const navigate = useNavigate();

    const fetchOrders = useCallback(async () => {
        try {
            setIsLoading(true);

            let query = supabase
                .from('orders')
                .select(
                    `
                    id,
                    order_code,
                    customer_id,
                    notes,
                    status,
                    created_at,
                    customers:customer_id(name, phone)
                    `
                );

            if (activeTab === 'pending') {
                query = query.eq('status', 'pending');
            } else if (activeTab === 'designing') {
                query = query.eq('status', 'designing');
            } else if (activeTab === 'completed') {
                query = query.in('status', ['approved', 'printing', 'completed']);
            } else {
                query = query.in('status', ['pending', 'designing', 'approved', 'printing', 'completed']);
            }

            const { data: ordersData, error } = await query.order('created_at', { ascending: false });

            if (error) throw error;
            
            // Fetch design files for these orders
            const orderIds = (ordersData as any[])?.map(o => o.id) || [];
            if (orderIds.length > 0) {
                const { data: filesData, error: filesError } = await supabase
                    .from('design_files')
                    .select('*')
                    .in('order_id', orderIds);
                
                if (!filesError && filesData) {
                    const ordersWithFiles = (ordersData as any[]).map(order => ({
                        ...order,
                        design_files: filesData.filter(f => f.order_id === order.id)
                    }));
                    setOrders(ordersWithFiles);
                } else {
                    setOrders((ordersData as any) || []);
                }
            } else {
                setOrders((ordersData as any) || []);
            }
        } catch (error) {
            console.error('Error fetching orders:', error);
            toast.error('Lỗi tải danh sách đơn hàng');
        } finally {
            setIsLoading(false);
        }
    }, [activeTab]);

    useEffect(() => {
        fetchOrders();
    }, [fetchOrders]);

    const filteredOrders = orders.filter(
        (order) =>
            order.order_code.toLowerCase().includes(searchQuery.toLowerCase()) ||
            order.customers?.name.toLowerCase().includes(searchQuery.toLowerCase())
    );

    const handleUpdateStatus = async (orderId: number, nextStatus: string) => {
        setIsUpdatingStatus(true);
        try {
            const { error } = await supabase
                .from('orders')
                .update({ status: nextStatus })
                .eq('id', orderId);

            if (error) throw error;
            toast.success(`Đã cập nhật trạng thái đơn hàng`);

            if (selectedOrder && selectedOrder.id === orderId) {
                setSelectedOrder({ ...selectedOrder, status: nextStatus });
            }

            fetchOrders();
        } catch (error) {
            console.error('Error updating status:', error);
            toast.error('Lỗi khi cập nhật trạng thái');
        } finally {
            setIsUpdatingStatus(false);
        }
    };

    const handleAddDesignResult = async (orderId: number) => {
        if (!linkInput.trim()) return;

        setIsParsing(true);
        try {
            const fileId = extractGoogleDriveFileId(linkInput);
            if (!fileId) {
                toast.error('Link không hợp lệ');
                return;
            }

            setIsAdding(true);

            const { data: orderRow, error: orderErr } = await supabase
                .from('orders')
                .select('id, customer_id')
                .eq('id', orderId)
                .single();
            if (orderErr) throw orderErr;

            let thumbnailUrl = `https://drive.google.com/thumbnail?id=${fileId}&sz=w2000`;
            if (thumbnailLinkInput.trim()) {
                const thumbnailId = extractGoogleDriveFileId(thumbnailLinkInput);
                if (thumbnailId) {
                    thumbnailUrl = `https://drive.google.com/thumbnail?id=${thumbnailId}&sz=w2000`;
                } else if (thumbnailLinkInput.startsWith('http')) {
                    thumbnailUrl = thumbnailLinkInput.trim();
                }
            }

            const { error: insertErr } = await supabase.from('design_files').insert([
                {
                    customer_id: orderRow.customer_id,
                    order_id: orderId,
                    file_name: fileNameInput.trim() || `result-${fileId.slice(0, 8)}`,
                    storage_path: `gdrive://${fileId}`,
                    google_drive_id: fileId,
                    thumbnail_url: thumbnailUrl,
                    file_category: 'result',
                },
            ]);
            if (insertErr) throw insertErr;

            toast.success('Đã thêm kết quả thiết kế');
            setLinkInput('');
            setFileNameInput('');
            setThumbnailLinkInput('');

            handleViewOrder(orderId);
            fetchOrders();
        } catch (error) {
            console.error('Error adding result:', error);
            toast.error('Lỗi khi thêm kết quả');
        } finally {
            setIsParsing(false);
            setIsAdding(false);
        }
    };

    const handleViewOrder = (orderId: number) => {
        console.log('Navigating to:', `/thiet-ke/${orderId}`);
        navigate(`/thiet-ke/${orderId}`);
    };

    const handleDeleteFile = async (orderId: number, fileId: number) => {
        try {
            const { error } = await supabase.from('design_files').delete().eq('id', fileId).eq('order_id', orderId);
            if (error) throw error;
            toast.success('Đã xóa file');
            handleViewOrder(orderId);
            fetchOrders();
        } catch (error) {
            console.error('Error deleting file:', error);
            toast.error('Lỗi khi xóa file');
        }
    };

    return (
        <div className="w-full space-y-6 animate-fade-in py-6 px-4">
            <div className="flex items-start justify-between">
                <div>
                    <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight">Khu Vực Thiết Kế</h1>
                    <p className="text-slate-500 mt-1">Quản lý các yêu cầu thiết kế và cập nhật kết quả cho đơn hàng.</p>
                </div>
                <div className="hidden sm:block">
                    <div className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 border border-blue-100 text-blue-700 rounded-full text-xs font-bold">
                        <Clock className="w-4 h-4" />
                        Đồng bộ thời gian thực
                    </div>
                </div>
            </div>

            {/* Tabs & Search */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 py-2 border-b">
                <div className="flex p-1 bg-slate-100 rounded-lg w-fit">
                    {[
                        { id: 'pending', label: 'Chờ xử lý' },
                        { id: 'designing', label: 'Đang thiết kế' },
                        { id: 'completed', label: 'Hoàn thành' },
                        { id: 'all', label: 'Tất cả' },
                    ].map((tab) => (
                        <button
                            key={tab.id}
                            onClick={() => setActiveTab(tab.id as any)}
                            className={`px-4 py-1.5 text-xs font-semibold rounded-md transition-all ${activeTab === tab.id
                                    ? 'bg-white text-blue-600 shadow-sm'
                                    : 'text-slate-500 hover:text-slate-800'
                                }`}
                        >
                            {tab.label}
                        </button>
                    ))}
                </div>

                <div className="relative w-full md:max-w-xs">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                    <input
                        type="text"
                        placeholder="Tìm mã đơn, khách..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="w-full pl-9 pr-4 py-2 text-sm border rounded-lg focus:ring-2 focus:ring-blue-500 bg-white"
                    />
                </div>
            </div>

            {/* Orders List */}
            {isLoading ? (
                <div className="flex items-center justify-center py-20 flex-col gap-4">
                    <Loader2 className="w-10 h-10 animate-spin text-blue-600" />
                    <p className="text-sm font-medium text-slate-400">Đang tải đơn hàng...</p>
                </div>
            ) : filteredOrders.length === 0 ? (
                <div className="bg-slate-50 border-2 border-dashed border-slate-200 rounded-2xl py-20 text-center">
                    <div className="w-16 h-16 bg-slate-100 rounded-full flex items-center justify-center mx-auto mb-4">
                        <FileText className="w-8 h-8 text-slate-300" />
                    </div>
                    <p className="text-slate-500 font-medium italic">Không tìm thấy đơn hàng nào</p>
                </div>
            ) : (
                <div className="grid grid-cols-1 gap-4">
                    {filteredOrders.map((order) => {
                        const requestFiles = order.design_files?.filter((f) => f.file_category === 'request') || [];
                        const resultFiles = order.design_files?.filter((f) => f.file_category === 'result') || [];

                        return (
                            <div
                                key={order.id}
                                className="bg-white rounded-xl border border-slate-200 p-5 hover:border-blue-400 hover:shadow-lg transition-all group relative overflow-hidden"
                            >
                                <div className="flex flex-col md:flex-row justify-between items-start gap-4">
                                    <div className="flex-1 min-w-0">
                                        <div className="flex items-center gap-2.5 mb-2">
                                            <span className="font-extrabold text-blue-600 text-lg">{order.order_code}</span>
                                            <span className={`px-2 py-0.5 text-[10px] font-bold rounded-full uppercase tracking-tight ${order.status === 'pending' ? 'bg-amber-100 text-amber-700' :
                                                    order.status === 'designing' ? 'bg-blue-100 text-blue-700' :
                                                        'bg-green-100 text-green-700'
                                                }`}>
                                                {statusLabels[order.status] || order.status}
                                            </span>
                                            <span className="text-[10px] text-slate-400 ml-auto md:hidden">
                                                {new Date(order.created_at).toLocaleDateString('vi-VN')}
                                            </span>
                                        </div>
                                        <h3 className="text-base font-bold text-slate-800 line-clamp-1">{order.customers?.name}</h3>
                                        {order.notes && (
                                            <p className="text-sm text-slate-500 mt-1 line-clamp-2 max-w-2xl">{order.notes}</p>
                                        )}

                                        <div className="flex flex-wrap items-center gap-4 mt-4">
                                            <div className="flex items-center gap-1.5 text-xs text-slate-500 border-r pr-4 border-slate-200 last:border-0">
                                                <FileIcon className="w-4 h-4 text-slate-400" />
                                                <span className="font-semibold">{requestFiles.length}</span> file yêu cầu
                                            </div>
                                            <div className="flex items-center gap-1.5 text-xs text-slate-500 last:border-0">
                                                {resultFiles.length > 0 ? (
                                                    <CheckCircle className="w-4 h-4 text-green-500" />
                                                ) : (
                                                    <Clock className="w-4 h-4 text-amber-500" />
                                                )}
                                                <span className="font-semibold">{resultFiles.length}</span> kết quả
                                            </div>
                                        </div>

                                        {/* Quick Links Display on Card */}
                                        {resultFiles.length > 0 && (
                                            <div className="mt-4 pt-3 border-t border-dashed border-slate-100 flex flex-col gap-2">
                                                {resultFiles.map((file) => (
                                                    <div key={file.id} className="flex flex-col gap-1 text-[11px]">
                                                        <div className="flex items-center gap-2">
                                                            <Link2 className="w-3 h-3 text-blue-500 shrink-0" />
                                                            <a href={`https://drive.google.com/file/d/${file.google_drive_id}/view`} target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline truncate">
                                                                File: {file.file_name}
                                                            </a>
                                                        </div>
                                                        {file.thumbnail_url && (
                                                            <div className="flex items-center gap-2">
                                                                <ImageIcon className="w-3 h-3 text-purple-500 shrink-0" />
                                                                <a href={file.thumbnail_url} target="_blank" rel="noopener noreferrer" className="text-purple-600 hover:underline truncate">
                                                                    Ảnh xem trước
                                                                </a>
                                                            </div>
                                                        )}
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </div>

                                    <div className="flex md:flex-col gap-2 w-full md:w-auto items-center md:items-end shrink-0">
                                        <div className="flex items-center gap-2 w-full md:w-auto">
                                            {order.status === 'pending' ? (
                                                <button
                                                    onClick={() => handleUpdateStatus(order.id, 'designing')}
                                                    disabled={isUpdatingStatus}
                                                    className="flex-1 md:flex-none px-6 py-2.5 bg-blue-600 text-white rounded-lg text-sm font-bold hover:bg-blue-700 shadow-md hover:shadow-lg transition-all flex items-center justify-center gap-2"
                                                >
                                                    {isUpdatingStatus && <Loader2 className="w-3 h-3 animate-spin" />}
                                                    Nhận thiết kế
                                                </button>
                                            ) : (
                                                <Link
                                                    to={`/thiet-ke/${order.id}`}
                                                    className="flex-1 md:flex-none px-6 py-2.5 bg-slate-100 text-slate-700 rounded-lg text-sm font-bold hover:bg-slate-200 transition-all border border-slate-200 flex items-center justify-center gap-2"
                                                >
                                                    <Eye className="w-4 h-4" />
                                                    Chi tiết
                                                </Link>
                                            )}
                                        </div>
                                        <span className="hidden md:block text-[10px] text-slate-400 font-medium">
                                            {new Date(order.created_at).toLocaleDateString('vi-VN')}
                                        </span>
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}

        </div>
    );
}

// Minimal Input component since we don't have local imports for UI components in this file logic
function Input({ className, ...props }: any) {
    return (
        <input
            {...props}
            className={`w-full px-3 py-2 border border-slate-200 rounded-md focus:ring-2 focus:ring-blue-500 focus:outline-none bg-white transition-all ${className}`}
        />
    );
}
