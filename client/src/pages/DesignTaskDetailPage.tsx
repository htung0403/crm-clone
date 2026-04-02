'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
    ChevronLeft,
    Loader2,
    FileIcon,
    CheckCircle,
    Clock,
    Link2,
    ExternalLink,
    Trash2,
    FileText,
    Image as ImageIcon,
    Upload,
    User,
    Phone,
    Calendar,
    StickyNote,
    Plus,
    X,
} from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/lib/supabase';

interface DesignFile {
    id: number;
    file_name: string;
    file_type?: string;
    google_drive_id?: string;
    storage_path?: string;
    thumbnail_url?: string;
    file_category?: string;
    created_at: string;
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

const statusLabels: Record<string, string> = {
    pending: 'Chờ xử lý',
    designing: 'Đang thiết kế',
    approved: 'Đã duyệt',
    printing: 'Đang in',
    completed: 'Hoàn thành',
};

const statusColors: Record<string, string> = {
    pending: 'bg-amber-100 text-amber-700 border-amber-200',
    designing: 'bg-blue-100 text-blue-700 border-blue-200',
    approved: 'bg-emerald-100 text-emerald-700 border-emerald-200',
    printing: 'bg-indigo-100 text-indigo-700 border-indigo-200',
    completed: 'bg-slate-100 text-slate-700 border-slate-200',
};

export default function DesignTaskDetailPage() {
    const { id } = useParams<{ id: string }>();
    const navigate = useNavigate();
    const [order, setOrder] = useState<Order | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [isUploading, setIsUploading] = useState(false);
    const [isSavingLink, setIsSavingLink] = useState(false);
    const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);
    
    // Form inputs
    const [linkInput, setLinkInput] = useState('');
    const [fileNameInput, setFileNameInput] = useState('');
    const fileInputRef = useRef<HTMLInputElement>(null);

    const fetchOrderDetail = useCallback(async () => {
        if (!id) return;
        try {
            setIsLoading(true);
            const { data, error } = await supabase
                .from('orders')
                .select(`
                    id,
                    order_code,
                    customer_id,
                    notes,
                    status,
                    created_at,
                    customers:customer_id(name, phone)
                `)
                .eq('id', id)
                .single();

            if (error) throw error;

            const { data: filesData, error: filesError } = await supabase
                .from('design_files')
                .select('*')
                .eq('order_id', id)
                .order('created_at', { ascending: false });

            if (filesError) throw filesError;

            setOrder({
                ...data,
                design_files: filesData || [],
            } as any);
        } catch (error) {
            console.error('Error fetching order detail:', error);
            toast.error('Lỗi khi tải thông tin đơn hàng');
        } finally {
            setIsLoading(false);
        }
    }, [id]);

    useEffect(() => {
        fetchOrderDetail();
    }, [fetchOrderDetail]);

    const handleUpdateStatus = async (nextStatus: string) => {
        if (!order) return;
        setIsUpdatingStatus(true);
        try {
            const { error } = await supabase
                .from('orders')
                .update({ status: nextStatus })
                .eq('id', order.id);

            if (error) throw error;
            toast.success(`Đã chuyển trạng thái sang: ${statusLabels[nextStatus]}`);
            setOrder({ ...order, status: nextStatus });
        } catch (error) {
            console.error('Error updating status:', error);
            toast.error('Lỗi khi cập nhật trạng thái');
        } finally {
            setIsUpdatingStatus(false);
        }
    };

    const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file || !order) return;

        setIsUploading(true);
        try {
            const fileExt = file.name.split('.').pop();
            const fileName = `${Date.now()}-${Math.random().toString(36).substring(7)}.${fileExt}`;
            const filePath = `design-results/${order.order_code}/${fileName}`;

            const { error: uploadError } = await supabase.storage
                .from('design-tasks')
                .upload(filePath, file);

            if (uploadError) {
                // If bucket doesn't exist, this might fail. We should tell the user to create it.
                if (uploadError.message.includes('bucket not found')) {
                    throw new Error('Bucket "design-tasks" chưa được tạo trên Supabase. Vui lòng tạo bucket này trước.');
                }
                throw uploadError;
            }

            const { data: { publicUrl } } = supabase.storage
                .from('design-tasks')
                .getPublicUrl(filePath);

            const { error: insertErr } = await supabase.from('design_files').insert([
                {
                    customer_id: order.customer_id,
                    order_id: order.id,
                    file_name: file.name,
                    storage_path: filePath,
                    thumbnail_url: publicUrl,
                    file_category: 'result',
                },
            ]);

            if (insertErr) throw insertErr;

            toast.success('Đã tải lên kết quả thiết kế');
            fetchOrderDetail();
        } catch (error: any) {
            console.error('Error uploading file:', error);
            toast.error(error.message || 'Lỗi khi tải file lên');
        } finally {
            setIsUploading(false);
            if (fileInputRef.current) fileInputRef.current.value = '';
        }
    };

    const handleSaveLink = async () => {
        if (!linkInput.trim() || !order) return;

        setIsSavingLink(true);
        try {
            const { error: insertErr } = await supabase.from('design_files').insert([
                {
                    customer_id: order.customer_id,
                    order_id: order.id,
                    file_name: fileNameInput.trim() || 'Link kết quả',
                    storage_path: linkInput.trim(), // Storing direct URL in storage_path for links
                    file_category: 'result',
                },
            ]);

            if (insertErr) throw insertErr;

            toast.success('Đã lưu link kết quả');
            setLinkInput('');
            setFileNameInput('');
            fetchOrderDetail();
        } catch (error) {
            console.error('Error saving link:', error);
            toast.error('Lỗi khi lưu link');
        } finally {
            setIsSavingLink(false);
        }
    };

    const handleDeleteFile = async (file: DesignFile) => {
        if (!order) return;
        
        const confirmDelete = window.confirm('Bạn có chắc chắn muốn xóa file này?');
        if (!confirmDelete) return;

        try {
            // Delete from storage if it's a storage path
            if (file.storage_path && !file.storage_path.startsWith('http') && !file.storage_path.startsWith('gdrive://')) {
                await supabase.storage.from('design-tasks').remove([file.storage_path]);
            }

            const { error } = await supabase.from('design_files').delete().eq('id', file.id);
            if (error) throw error;

            toast.success('Đã xóa file');
            fetchOrderDetail();
        } catch (error) {
            console.error('Error deleting file:', error);
            toast.error('Lỗi khi xóa file');
        }
    };

    if (isLoading) {
        return (
            <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4">
                <Loader2 className="w-10 h-10 animate-spin text-blue-600" />
                <p className="text-slate-500 font-medium animate-pulse">Đang tải chi tiết đơn hàng...</p>
            </div>
        );
    }

    if (!order) {
        return (
            <div className="text-center py-20 bg-white rounded-2xl border-2 border-dashed border-slate-200">
                <FileText className="w-16 h-16 text-slate-300 mx-auto mb-4" />
                <h2 className="text-xl font-bold text-slate-800">Không tìm thấy đơn hàng</h2>
                <button onClick={() => navigate('/thiet-ke')} className="mt-4 text-blue-600 hover:underline inline-flex items-center gap-1">
                    <ChevronLeft className="w-4 h-4" /> Quay lại danh sách
                </button>
            </div>
        );
    }

    const requestFiles = order.design_files.filter(f => (f.file_category || 'request') === 'request');
    const resultFiles = order.design_files.filter(f => f.file_category === 'result');

    return (
        <div className="max-w-7xl mx-auto space-y-6 pb-20 animate-in fade-in duration-500">
            {/* Header / Navigation */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                    <button
                        onClick={() => navigate('/thiet-ke')}
                        className="p-2 hover:bg-slate-100 rounded-xl transition-all border border-transparent hover:border-slate-200 group"
                    >
                        <ChevronLeft className="w-6 h-6 text-slate-600 group-hover:-translate-x-1 transition-transform" />
                    </button>
                    <div>
                        <div className="flex items-center gap-2">
                            <h1 className="text-2xl font-black text-slate-900 tracking-tight">{order.order_code}</h1>
                            <span className={`px-3 py-0.5 text-[10px] font-black rounded-full border shadow-sm uppercase tracking-wider ${statusColors[order.status]}`}>
                                {statusLabels[order.status] || order.status}
                            </span>
                        </div>
                        <p className="text-sm text-slate-500 font-medium">Chi tiết yêu cầu thiết kế</p>
                    </div>
                </div>

                <div className="flex items-center gap-2">
                    {order.status === 'pending' && (
                        <button
                            onClick={() => handleUpdateStatus('designing')}
                            disabled={isUpdatingStatus}
                            className="bg-blue-600 hover:bg-blue-700 text-white px-6 py-2.5 rounded-xl font-black text-sm shadow-lg shadow-blue-200 transition-all flex items-center gap-2"
                        >
                            {isUpdatingStatus ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                            Nhận thiết kế
                        </button>
                    )}
                    {order.status === 'designing' && (
                        <button
                            onClick={() => handleUpdateStatus('approved')}
                            disabled={isUpdatingStatus || resultFiles.length === 0}
                            className="bg-emerald-600 hover:bg-emerald-700 text-white px-6 py-2.5 rounded-xl font-black text-sm shadow-lg shadow-emerald-200 transition-all flex items-center gap-2 disabled:opacity-50 disabled:shadow-none"
                        >
                            {isUpdatingStatus ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle className="w-4 h-4" />}
                            Gửi duyệt kết quả
                        </button>
                    )}
                </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Left Column: Info */}
                <div className="lg:col-span-1 space-y-6">
                    {/* Customer Info Card */}
                    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                        <div className="px-5 py-4 border-b border-slate-100 bg-slate-50/50">
                            <h3 className="text-sm font-black text-slate-800 flex items-center gap-2">
                                <User className="w-4 h-4 text-blue-500" />
                                Thông tin Khách hàng
                            </h3>
                        </div>
                        <div className="p-5 space-y-4">
                            <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-full bg-blue-50 flex items-center justify-center border border-blue-100">
                                    <User className="w-5 h-5 text-blue-600" />
                                </div>
                                <div>
                                    <p className="text-xs text-slate-400 font-bold uppercase tracking-tighter">Họ tên</p>
                                    <p className="text-base font-black text-slate-800">{order.customers?.name || 'N/A'}</p>
                                </div>
                            </div>
                            <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-full bg-slate-50 flex items-center justify-center border border-slate-100">
                                    <Phone className="w-5 h-5 text-slate-600" />
                                </div>
                                <div>
                                    <p className="text-xs text-slate-400 font-bold uppercase tracking-tighter">Số điện thoại</p>
                                    <p className="text-base font-black text-slate-800">{order.customers?.phone || 'N/A'}</p>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Order Details Card */}
                    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                        <div className="px-5 py-4 border-b border-slate-100 bg-slate-50/50">
                            <h3 className="text-sm font-black text-slate-800 flex items-center gap-2">
                                <FileText className="w-4 h-4 text-amber-500" />
                                Chi tiết Đơn hàng
                            </h3>
                        </div>
                        <div className="p-5 space-y-4">
                            <div className="flex items-center gap-3">
                                <Calendar className="w-4 h-4 text-slate-400" />
                                <div className="text-sm text-slate-600">
                                    Ngày tạo: <span className="font-bold text-slate-900">{new Date(order.created_at).toLocaleString('vi-VN')}</span>
                                </div>
                            </div>
                            {order.notes && (
                                <div className="mt-4 p-4 bg-amber-50/50 rounded-xl border border-amber-100">
                                    <div className="flex items-center gap-2 mb-2">
                                        <StickyNote className="w-4 h-4 text-amber-600" />
                                        <span className="text-xs font-black text-amber-800 uppercase">Ghi chú yêu cầu</span>
                                    </div>
                                    <p className="text-sm text-amber-900 leading-relaxed font-medium">
                                        {order.notes}
                                    </p>
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                {/* Center Column: Request Files & Results */}
                <div className="lg:col-span-2 space-y-6">
                    {/* Request Files Section */}
                    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 overflow-hidden">
                        <div className="flex items-center justify-between mb-6">
                            <h3 className="text-lg font-black text-slate-900">File yêu cầu ({requestFiles.length})</h3>
                        </div>
                        {requestFiles.length > 0 ? (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                {requestFiles.map((file) => (
                                    <a
                                        key={file.id}
                                        href={file.google_drive_id ? `https://drive.google.com/file/d/${file.google_drive_id}/view` : file.storage_path}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="group p-4 bg-slate-50 border border-slate-200 rounded-xl hover:bg-white hover:border-blue-400 hover:shadow-md transition-all duration-300"
                                    >
                                        <div className="flex items-center gap-4">
                                            <div className="w-12 h-12 bg-white rounded-lg border border-slate-100 flex items-center justify-center shrink-0 shadow-sm">
                                                {file.thumbnail_url ? (
                                                    <img src={file.thumbnail_url} alt="" className="w-full h-full object-cover rounded-lg" />
                                                ) : (
                                                    <FileIcon className="w-6 h-6 text-slate-400 group-hover:text-blue-500 transition-colors" />
                                                )}
                                            </div>
                                            <div className="min-w-0">
                                                <p className="text-sm font-bold text-slate-800 truncate" title={file.file_name}>{file.file_name}</p>
                                                <p className="text-[10px] text-slate-400 mt-0.5">Yêu cầu từ khách hàng</p>
                                            </div>
                                            <ExternalLink className="w-4 h-4 ml-auto text-slate-300 group-hover:text-blue-500" />
                                        </div>
                                    </a>
                                ))}
                            </div>
                        ) : (
                            <div className="py-12 text-center bg-slate-50 rounded-2xl border border-dashed border-slate-200">
                                <FileIcon className="w-12 h-12 text-slate-200 mx-auto mb-2" />
                                <p className="text-sm text-slate-400 italic">Không có file yêu cầu đi kèm</p>
                            </div>
                        )}
                    </div>

                    {/* Result Upload Section */}
                    <div className="bg-gradient-to-br from-blue-600 to-indigo-700 rounded-2xl p-6 shadow-xl shadow-blue-200 overflow-hidden relative group">
                        {/* Decorative background elements */}
                        <div className="absolute -right-10 -top-10 w-40 h-40 bg-white/10 rounded-full blur-3xl" />
                        <div className="absolute -left-10 -bottom-10 w-40 h-40 bg-blue-400/20 rounded-full blur-3xl" />
                        
                        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
                            <div>
                                <h3 className="text-xl font-black text-white">Kết quả Thiết kế</h3>
                                <p className="text-blue-100 text-sm mt-1 font-medium">Tải lên file ảnh hoặc dán link kết quả để lưu vào hệ thống.</p>
                            </div>
                            <div className="flex flex-wrap gap-3">
                                <input
                                    type="file"
                                    ref={fileInputRef}
                                    onChange={handleFileUpload}
                                    className="hidden"
                                    accept="image/*, application/pdf"
                                />
                                <button
                                    onClick={() => fileInputRef.current?.click()}
                                    disabled={isUploading}
                                    className="bg-white text-blue-700 px-6 py-3 rounded-xl font-black text-sm hover:bg-blue-50 transition-all flex items-center gap-2 group/btn"
                                >
                                    {isUploading ? (
                                        <Loader2 className="w-4 h-4 animate-spin" />
                                    ) : (
                                        <Upload className="w-4 h-4 group-hover/btn:-translate-y-1 transition-transform" />
                                    )}
                                    Tải ảnh lên
                                </button>
                            </div>
                        </div>

                        {/* Link Input Section */}
                        <div className="mt-6 pt-6 border-t border-white/20 grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div className="space-y-1.5">
                                <label className="text-[10px] font-black text-blue-100 uppercase tracking-widest pl-1">Link file (Drive, URL, ...)</label>
                                <div className="relative">
                                    <Link2 className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-blue-300" />
                                    <input
                                        type="text"
                                        value={linkInput}
                                        onChange={(e) => setLinkInput(e.target.value)}
                                        placeholder="Dán link tại đây..."
                                        className="w-full pl-10 pr-4 py-2.5 bg-white/10 border border-white/20 rounded-xl text-white placeholder:text-blue-200/50 backdrop-blur-sm focus:bg-white/20 focus:outline-none transition-all"
                                    />
                                </div>
                            </div>
                            <div className="space-y-1.5 flex gap-2 items-end">
                                <div className="flex-1">
                                    <label className="text-[10px] font-black text-blue-100 uppercase tracking-widest pl-1">Tên file (Tùy chọn)</label>
                                    <input
                                        type="text"
                                        value={fileNameInput}
                                        onChange={(e) => setFileNameInput(e.target.value)}
                                        placeholder="Nhập tên file..."
                                        className="w-full px-4 py-2.5 bg-white/10 border border-white/20 rounded-xl text-white placeholder:text-blue-200/50 backdrop-blur-sm focus:bg-white/20 focus:outline-none transition-all"
                                    />
                                </div>
                                <button
                                    onClick={handleSaveLink}
                                    disabled={isSavingLink || !linkInput.trim()}
                                    className="bg-emerald-500 hover:bg-emerald-400 text-white p-2.5 rounded-xl font-black transition-all flex items-center justify-center disabled:opacity-50 disabled:bg-slate-400"
                                >
                                    {isSavingLink ? <Loader2 className="w-5 h-5 animate-spin" /> : <Plus className="w-5 h-5" />}
                                </button>
                            </div>
                        </div>
                    </div>

                    {/* Results List */}
                    <div className="space-y-4 pt-2">
                        <h4 className="text-sm font-black text-slate-500 uppercase tracking-widest pl-1 border-l-4 border-blue-600">Danh sách kết quả ({resultFiles.length})</h4>
                        {resultFiles.length > 0 ? (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                {resultFiles.map((file) => (
                                    <div
                                        key={file.id}
                                        className="group relative bg-white border border-slate-200 rounded-2xl p-4 hover:border-emerald-400 transition-all duration-300 shadow-sm"
                                    >
                                        <div className="flex items-start gap-4">
                                            {/* Preview/Icon */}
                                            <div className="w-16 h-16 rounded-xl overflow-hidden bg-slate-100 border border-slate-100 shrink-0">
                                                {file.thumbnail_url ? (
                                                    <a href={file.thumbnail_url} target="_blank" rel="noopener noreferrer">
                                                        <img src={file.thumbnail_url} alt="" className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500" />
                                                    </a>
                                                ) : (
                                                    <div className="w-full h-full flex items-center justify-center">
                                                        <Link2 className="w-6 h-6 text-slate-400" />
                                                    </div>
                                                )}
                                            </div>
                                            
                                            {/* Details */}
                                            <div className="flex-1 min-w-0">
                                                <p className="text-sm font-black text-slate-800 line-clamp-1 mb-1" title={file.file_name}>{file.file_name}</p>
                                                <div className="flex flex-wrap gap-2 items-center">
                                                    <a
                                                        href={file.storage_path?.startsWith('http') ? file.storage_path : (file.google_drive_id ? `https://drive.google.com/file/d/${file.google_drive_id}/view` : file.thumbnail_url)}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        className="text-[10px] font-black text-blue-600 hover:text-blue-700 underline flex items-center gap-1"
                                                    >
                                                        Xem đầy đủ <ExternalLink className="w-2 h-2" />
                                                    </a>
                                                    <span className="text-[10px] text-slate-300 font-medium whitespace-nowrap">
                                                        {new Date(file.created_at).toLocaleDateString('vi-VN')}
                                                    </span>
                                                </div>
                                            </div>

                                            {/* Delete Button */}
                                            <button
                                                onClick={() => handleDeleteFile(file)}
                                                className="opacity-0 group-hover:opacity-100 absolute -top-2 -right-2 p-2 bg-red-50 text-red-500 rounded-full border border-red-100 hover:bg-red-500 hover:text-white transition-all shadow-lg duration-300 z-10"
                                            >
                                                <X className="w-3.5 h-3.5" />
                                            </button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <div className="py-20 text-center bg-white rounded-2xl border border-dashed border-slate-200">
                                <ImageIcon className="w-16 h-16 text-slate-100 mx-auto mb-4" />
                                <p className="text-slate-400 font-medium italic italic">Chưa có kết quả thiết kế nào được tải lên</p>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}
