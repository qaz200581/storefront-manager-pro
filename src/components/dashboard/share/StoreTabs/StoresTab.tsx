import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Plus } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';

import StoresList from './StoreForm/StoresList';
import StoreForm from './StoreForm/StoreForm';
import StoreUsersList from './StoreUserForm/StoreUsersList';
import StoreUserForm from './StoreUserForm/StoreUserForm';
import { Store, StoreUser, StoreFormData, StoreUserFormData, StoreRole } from './types';
import { useUserRole } from '@/hooks/useUserRole';
import type { StoreWithRole } from './types';

type ViewMode = 'list' | 'add-store' | 'edit-store' | 'users' | 'add-user' | 'edit-user';

export default function StoresTab() {
    const { user } = useAuth();
    const { isAdmin, isSystemManager, isStoreManager, getStoreRole } = useUserRole();

    const [stores, setStores] = useState<StoreWithRole[]>([]);
    const [storeUsers, setStoreUsers] = useState<StoreUser[]>([]);
    const [selectedStore, setSelectedStore] = useState<StoreWithRole | null>(null);
    const [selectedUser, setSelectedUser] = useState<StoreUser | null>(null);
    const [viewMode, setViewMode] = useState<ViewMode>('list');
    const [isLoading, setIsLoading] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);

    useEffect(() => {
        fetchStores();
    }, []);

    const fetchStores = async () => {
        setIsLoading(true);
        if (!user) return;

        try {
            let storesData: StoreWithRole[] = [];

            if (isAdmin || isSystemManager) {
                // --- A. 管理員路徑 (上帝視角) ---
                // 直接抓取所有店家，不再受 RPC 的 JOIN 限制
                const { data, error } = await supabase
                    .from('stores')
                    .select('*')
                    .order('created_at', { ascending: false });

                if (error) throw error;

                // 將資料包裝成一致的格式 (因為 Admin 在店家層級沒有特定角色，我們賦予虛擬的 'admin' 角色)
                storesData = (data || []).map(s => ({
                    ...s,
                    user_role: 'store_manager' // 管理員在 UI 上應具備最高權限
                })) as unknown as StoreWithRole[];

            } else {
                // --- B. 一般用戶路徑 (關聯視角) ---
                const { data, error } = await supabase.rpc('get_user_stores_with_roles', {
                    p_user_id: user.id,
                });

                if (error) throw error;
                storesData = data || [];
            }

            // 統一排序並更新 State
            storesData.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
            setStores(storesData);

        } catch (error) {
            console.error('Error fetching stores:', error);
            toast.error('無法載入店家資料');
        } finally {
            setIsLoading(false);
        }
    };
    const fetchStoreUsers = async (storeId: string) => {
        setIsLoading(true);
        try {
            // 1. 獲取該店的所有關聯用戶
            const { data: storeUsers, error: suError } = await supabase
                .from('store_users')
                .select('*')
                .eq('store_id', storeId)
                .order('created_at', { ascending: false });

            if (suError) throw suError;

            const userIds = storeUsers?.map(u => u.user_id) || [];
            if (userIds.length > 0) {
                // 2. 聯表查詢：同時取得 Profile 和他在 user_roles 表的系統角色
                // 注意：這裡假設你已經有 user_roles 表了
                const { data: userDetails, error: pError } = await supabase
                    .from('profiles')
                    .select(`
                    id, 
                    email, 
                    user_name,
                    user_roles ( role )
                `)
                    .in('id', userIds);

                if (pError) throw pError;

                // 3. 組合數據
                const detailsMap = new Map(userDetails?.map(u => [u.id, u]) || []);
                // 修正後的組合數據邏輯
                const finalUsers = storeUsers?.map(u => {
                    const detail = detailsMap.get(u.user_id);

                    // 關鍵修正：從陣列中取出第一個角色的值
                    // 使用 optional chaining 確保安全
                    const appRole = Array.isArray(detail?.user_roles)
                        ? detail?.user_roles[0]?.role
                        : null;

                    return {
                        ...u,
                        profile: detail,
                        app_role: appRole // 這裡拿到的就會是 "admin" | "system_manager" 等
                    };
                }) || [];

                setStoreUsers(finalUsers);
            } else {
                setStoreUsers([]);
            }
        } catch (error) {
            console.error('Error fetching store users:', error);
            toast.error('無法載入用戶資料');
        } finally {
            setIsLoading(false);
        }
    };

    const handleAddStore = () => {
        setSelectedStore(null);
        setViewMode('add-store');
    };

    const handleEditStore = (store: StoreWithRole) => {
        setSelectedStore(store);
        setViewMode('edit-store');
    };

    const handleManageUsers = (store: StoreWithRole) => {
        setSelectedStore(store);
        fetchStoreUsers(store.id);
        setViewMode('users');
    };

    const handleSubmitStore = async (data: StoreFormData) => {
        setIsSubmitting(true);
        try {
            const storeData = {
                name: data.name,
                parent_store_id: data.parent_store_id || null,
                address: data.address || null,
                phone: data.phone || null,
                status: data.status,
            };
            console.log('提交資料 store data:', storeData);
            if (selectedStore) {
                const { error } = await supabase
                    .from('stores')
                    .update(storeData)
                    .eq('id', selectedStore.id);

                if (error) throw error;
                toast.success('店家已更新');
            } else {
                const { error } = await supabase
                    .from('stores')
                    .insert(storeData);

                if (error) throw error;
                toast.success('店家已新增');
            }

            fetchStores();
            setViewMode('list');
        } catch (error: any) {
            console.error('Error saving store:', error);
            toast.error(error.message || '儲存店家失敗');
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleAddUser = () => {
        setSelectedUser(null);
        setViewMode('add-user');
    };

    const handleEditUser = (user: StoreUser) => {
        setSelectedUser(user);
        setViewMode('edit-user');
    };

    const handleSubmitUser = async (data: StoreUserFormData) => {
        if (!selectedStore) return;
        setIsSubmitting(true);

        try {
            if (selectedUser) {
                // --- 1. 更新現有用戶 ---

                // A. 更新 store_users 表 (角色與狀態)
                const { error: userError } = await supabase
                    .from('store_users')
                    .update({
                        role: data.role,
                        status: data.status,
                    })
                    .eq('id', selectedUser.id);

                if (userError) throw userError;

                // B. 更新 profiles 表 (員工名稱)
                // 注意：這取決於你的 RLS 政策是否允許管理者修改他人的 profile
                const { error: profileError } = await supabase
                    .from('profiles')
                    .update({
                        user_name: data.user_name, // 這裡同步更新 user_name
                    })
                    .eq('id', selectedUser.user_id);

                if (profileError) {
                    console.warn('Profile 名稱更新失敗，可能是權限不足:', profileError);
                    // 這裡可以選擇報錯或僅給予警告
                }

                toast.success('用戶資料已更新');
            } else {
                // --- 2. 新增用戶 ---

                // A. 先透過 Email 尋找用戶 Profile
                const { data: profile, error: profileError } = await supabase
                    .from('profiles')
                    .select('id')
                    .ilike('email', data.email.trim())
                    .maybeSingle();

                if (profileError) throw profileError;
                if (!profile) {
                    toast.error('找不到此 Email 的用戶，請確認用戶已註冊');
                    setIsSubmitting(false);
                    return;
                }

                // B. 檢查用戶是否已在該店
                const { data: existing } = await supabase
                    .from('store_users')
                    .select('id')
                    .eq('store_id', selectedStore.id)
                    .eq('user_id', profile.id)
                    .maybeSingle();

                if (existing) {
                    toast.error('此用戶已在店家中');
                    setIsSubmitting(false);
                    return;
                }

                // C. 加入 store_users 關聯
                const { error: insertError } = await supabase
                    .from('store_users')
                    .insert({
                        store_id: selectedStore.id,
                        user_id: profile.id,
                        role: data.role,
                        status: data.status,
                    });

                if (insertError) throw insertError;

                // D. (選填) 新增時是否也要同步更新他的 user_name?
                if (data.user_name) {
                    await supabase
                        .from('profiles')
                        .update({ user_name: data.user_name })
                        .eq('id', profile.id);
                }

                toast.success('用戶已新增至店家');
            }

            fetchStoreUsers(selectedStore.id);
            setViewMode('users');
        } catch (error: any) {
            console.error('Error saving user:', error);
            toast.error(error.message || '儲存用戶失敗');
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleBackToList = () => {
        setSelectedStore(null);
        setSelectedUser(null);
        setViewMode('list');
    };

    const handleBackToUsers = () => {
        setSelectedUser(null);
        setViewMode('users');
    };

    // 權限檢查：只有 admin 和 manager 可以新增店家
    const canAddStore = isAdmin || isSystemManager;

    // 權限檢查：根據店家角色決定是否可以編輯
    const canEditStore = (store: StoreWithRole) => {
        if (isAdmin) return true;
        if (isSystemManager && store.user_role) return true;
        if (store.user_role === 'store_manager') return true;
        return false;
    };

    // 權限檢查：根據店家角色決定是否可以管理用戶
    const canManageUsers = (store: StoreWithRole) => {
        if (isAdmin) return true;
        if (isSystemManager && store.user_role) return true;
        if (store.user_role === 'store_manager') return true;
        return false;
    };

    return (
        <div className="space-y-4">
            {viewMode === 'list' && (
                <>
                    <div className="flex justify-between items-center">
                        <h2 className="text-lg font-semibold">店家管理</h2>
                        {canAddStore && (
                            <Button onClick={handleAddStore}>
                                <Plus className="w-4 h-4 mr-2" />
                                新增店家
                            </Button>
                        )}
                    </div>
                    <StoresList
                        isAdmin={isAdmin}
                        stores={stores}
                        onEdit={handleEditStore}
                        onManageUsers={handleManageUsers}
                        isLoading={isLoading}
                    />
                </>
            )}

            {(viewMode === 'add-store' || viewMode === 'edit-store') && (
                <StoreForm store={selectedStore} stores={stores} onSubmit={handleSubmitStore} onCancel={handleBackToList} isLoading={isSubmitting} />
            )}

            {viewMode === 'users' && selectedStore && (
                <StoreUsersList store={selectedStore} users={storeUsers} onBack={handleBackToList} onAddUser={handleAddUser} onEditUser={handleEditUser} isLoading={isLoading} />
            )}

            {(viewMode === 'add-user' || viewMode === 'edit-user') && selectedStore && (
                <StoreUserForm
                    storeUser={selectedUser}
                    storeName={selectedStore.name}
                    onSubmit={handleSubmitUser}
                    onCancel={handleBackToUsers}
                    isLoading={isSubmitting}
                />
            )}
        </div>
    );
}
