// src/components/dashboard/share/useProductFetcher.ts
import { useState, useEffect, useMemo, useCallback } from 'react';
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Product } from "@/components/dashboard/share/types";

const LOCAL_CACHE_KEY = 'all_products_cache';
const VERSION_CACHE_KEY = 'products_version_ts';
const METADATA_KEY = 'products';

export function useProductFetcher(isOpen: boolean) {
  const [isLoading, setLoading] = useState(false);
  const [allProducts, setAllProducts] = useState<Product[]>([]);
  const [search, setSearch] = useState('');

  const fetchAllProductsWithCacheValidation = useCallback(async () => {
    setLoading(true);
    const cachedProducts = localStorage.getItem(LOCAL_CACHE_KEY);
    const cachedVersion = localStorage.getItem(VERSION_CACHE_KEY);

    try {
      // 1. 取得遠端版本資訊
      const { data: metadata, error: metaError } = await supabase
        .from('app_metadata')
        .select('last_updated_at')
        .eq('key', METADATA_KEY)
        .maybeSingle(); // 使用 maybeSingle 避免找不到資料時報錯

      const serverTimestamp = metadata?.last_updated_at ? new Date(metadata.last_updated_at).getTime() : null;
      const cachedTs = cachedVersion ? parseInt(cachedVersion) : null;

      // 2. 比對快取：若版本一致且有快取資料，直接解析
      if (cachedProducts && serverTimestamp && cachedTs && serverTimestamp <= cachedTs) {
        try {
          const parsed = JSON.parse(cachedProducts);
          if (Array.isArray(parsed)) {
            setAllProducts(parsed);
            setLoading(false);
            return;
          }
        } catch (e) {
          console.error("快取解析失敗", e);
        }
      }

      // 3. 抓取新資料
      const { data, error } = await supabase
        .from('products')
        .select('*')
        .neq('status', '停產')
        .order('name');

      if (error) throw error;

      const products = data as Product[];
      setAllProducts(products);

      // 4. 同步到本地儲存
      localStorage.setItem(LOCAL_CACHE_KEY, JSON.stringify(products));
      // 存入最新的 serverTimestamp，若無則存現在時間
      localStorage.setItem(VERSION_CACHE_KEY, String(serverTimestamp || Date.now()));

    } catch (err) {
      console.error('Fetch 發生錯誤:', err);
      toast.error('資料載入失敗，顯示舊有快取');

      // 發生錯誤時的備援：嘗試讀取舊快取
      if (cachedProducts) {
        setAllProducts(JSON.parse(cachedProducts));
      }
    } finally {
      setLoading(false);
    }
  }, []);

  // 當視窗打開且還沒有資料時才觸發
  useEffect(() => {
    if (isOpen && allProducts.length === 0) {
      fetchAllProductsWithCacheValidation();
    }
  }, [isOpen, allProducts.length, fetchAllProductsWithCacheValidation]);

  const filteredProducts = useMemo(() => {
    if (!search) return allProducts;
    const s = search.toLowerCase();
    return allProducts.filter(p =>
      p.name.toLowerCase().includes(s) ||
      p.brand?.toLowerCase().includes(s) ||
      p.model?.toLowerCase().includes(s)
    );
  }, [allProducts, search]);

  return {
    isLoading,
    products: filteredProducts,
    allProducts,
    search,
    setSearch,
  };
}
