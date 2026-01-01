import { useAuth } from './useAuth';
import type { Database } from '@/integrations/supabase/types';

type AppRole = Database['public']['Enums']['app_role'];
type StoreRole = Database['public']['Enums']['store_role'];
type StoreRow = Database['public']['Tables']['stores']['Row'];

export function useUserRole() {
  const { user } = useAuth();
  console.log("useUserRole user:", user);
  /* =====================
   * A. 系統層（app_role）
   * ===================== */
  const appRole: AppRole | null = user?.appRole ?? null;

  const isAdmin = appRole === 'admin';
  const isSystemManager = appRole === 'system_manager';
  const isStoreAccount =
    appRole === 'store' || appRole === 'store_manager';

  /* =====================
   * B. 店家層（store_role）
   * ===================== */
  const accessibleStores =
    user?.accessibleStores ?? ([] as {
      store: StoreRow;
      role: StoreRole;
    }[]);
  // 如果是 Admin 或 SystemManager，在 UI 邏輯上我們視為「具有所有店家的管理權限」
  const isStoreManager = isAdmin || isSystemManager || accessibleStores.some(
    s => s.role === 'store_manager'
  );

  const isStoreStaff = isAdmin || isSystemManager || accessibleStores.some(
    s => s.role === 'store_manager' || s.role === 'manager'
  );

  const isEmployee = accessibleStores.some(
    s => s.role === 'employee'
  );

  /* =====================
   * C. 工具方法（嚴格型別）
   * ===================== */

  /** 取得某家店的角色 */
  const getStoreRole = (storeId: string): StoreRole | null => {
    return (
      accessibleStores.find(s => s.store.id === storeId)?.role ??
      null
    );
  };

  /** 是否在某家店有指定角色 */
  const hasStoreRole = (
    storeId: string,
    role: StoreRole
  ): boolean => {
    return getStoreRole(storeId) === role;
  };

  /** 是否能管理某家店（manager 以上） */
  const canManageStore = (storeId: string): boolean => {
    // 如果是系統層級管理員，不需要檢查 storeId，直接過
    if (isAdmin || isSystemManager) return true;

    const role = getStoreRole(storeId);
    return role === 'store_manager' || role === 'manager';
  };

  return {
    /* 系統層 */
    appRole,
    isAdmin,
    isSystemManager,
    isStoreAccount,

    /* 店家層 */
    isStoreManager,
    isStoreStaff,
    isEmployee,

    /* 原始資料 */
    accessibleStores,

    /* 工具 */
    getStoreRole,
    hasStoreRole,
    canManageStore,
  };
}
