'use client';

import { useState, useEffect, useCallback, useId, useRef } from 'react';
import { useSession, signOut } from 'next-auth/react';
import { Sidebar } from './sidebar';
import { ItemGrid, CONDITIONS } from './item-grid';
import { ItemModal } from './item-modal';
import { ItemViewModal } from './item-view-modal';
import { DashboardWidget } from './dashboard-widget';
import { BatchUploadModal } from './batch-upload-modal';
import { ExportModal } from './export-modal';
import { ImportModal } from './import-modal';
import { CategoryManager } from './category-manager';
import {
  Package, Plus, Upload, Download, FileUp, Search, SortAsc, SortDesc, LogOut, Menu, X, LayoutGrid, BarChart3, User, Loader2
} from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { useModalA11y } from '@/hooks/use-modal-a11y';
import { isValidAvatar } from '@/lib/avatars';
import type { Category, Folder, Item } from '@/types/collection';

export function DashboardLayout() {
  const { data: session, status } = useSession() || {};
  const router = useRouter();
  const [items, setItems] = useState<Item[]>([]);
  const [total, setTotal] = useState(0);
  const [nextOffset, setNextOffset] = useState<number | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [folders, setFolders] = useState<Folder[]>([]);
  const [currency, setCurrency] = useState('USD');
  const [avatar, setAvatar] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [condition, setCondition] = useState('');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [debouncedMinPrice, setDebouncedMinPrice] = useState('');
  const [debouncedMaxPrice, setDebouncedMaxPrice] = useState('');
  const [sortBy, setSortBy] = useState('createdAt');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [showItemModal, setShowItemModal] = useState(false);
  const [editingItem, setEditingItem] = useState<Item | null>(null);
  const [viewingItem, setViewingItem] = useState<Item | null>(null);
  const [showBatchUpload, setShowBatchUpload] = useState(false);
  const [showExport, setShowExport] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [showCategories, setShowCategories] = useState(false);
  const [showDashboard, setShowDashboard] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const fetchData = useCallback(async () => {
    try {
      const [catRes, folderRes] = await Promise.all([
        fetch('/api/categories'),
        fetch('/api/folders'),
      ]);
      const cats = await catRes.json();
      const folds = await folderRes.json();
      setCategories(Array.isArray(cats) ? cats : []);
      setFolders(Array.isArray(folds) ? folds : []);
    } catch { /* silent */ }
  }, []);

  const buildParams = useCallback((nextOffsetValue: number) => {
    const params = new URLSearchParams();
    if (selectedCategoryId) params.set('categoryId', selectedCategoryId);
    if (selectedFolderId) params.set('folderId', selectedFolderId);
    if (debouncedSearch) params.set('search', debouncedSearch);
    if (condition) params.set('condition', condition);
    if (debouncedMinPrice) params.set('minPrice', debouncedMinPrice);
    if (debouncedMaxPrice) params.set('maxPrice', debouncedMaxPrice);
    params.set('sortBy', sortBy);
    params.set('sortDir', sortDir);
    params.set('offset', String(nextOffsetValue));
    params.set('limit', '48');
    return params;
  }, [selectedCategoryId, selectedFolderId, debouncedSearch, condition, debouncedMinPrice, debouncedMaxPrice, sortBy, sortDir]);

  const fetchItems = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/items?${buildParams(0).toString()}`);
      const data = await res.json();
      setItems(Array.isArray(data?.items) ? data.items : []);
      setTotal(typeof data?.total === 'number' ? data.total : 0);
      setNextOffset(data?.nextOffset ?? null);
    } catch {
      setItems([]);
      setTotal(0);
      setNextOffset(null);
    } finally {
      setLoading(false);
    }
  }, [buildParams]);

  const loadMore = async () => {
    if (nextOffset == null || loadingMore) return;
    setLoadingMore(true);
    try {
      const res = await fetch(`/api/items?${buildParams(nextOffset).toString()}`);
      const data = await res.json();
      const more = Array.isArray(data?.items) ? data.items : [];
      setItems(prev => [...(prev ?? []), ...more]);
      setTotal(typeof data?.total === 'number' ? data.total : 0);
      setNextOffset(data?.nextOffset ?? null);
    } catch {
      toast.error('Failed to load more items');
    } finally {
      setLoadingMore(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search), 300);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedMinPrice(minPrice);
      setDebouncedMaxPrice(maxPrice);
    }, 300);
    return () => clearTimeout(timer);
  }, [minPrice, maxPrice]);

  useEffect(() => { fetchData(); }, [fetchData]);
  useEffect(() => { fetchItems(); }, [fetchItems]);

  useEffect(() => {
    if (status === 'authenticated') {
      (async () => {
        try {
          const res = await fetch('/api/user');
          const user = await res.json();
          if (user?.currency) setCurrency(user.currency);
          if (isValidAvatar(user?.avatar)) setAvatar(user.avatar);
          if (user?.onboarded === false) {
            router.replace('/onboarding');
          }
        } catch { /* silent */ }
      })();
    }
  }, [status, router]);

  const handleDeleteItem = async (id: string) => {
    if (!confirm('Delete this item?')) return;
    try {
      await fetch(`/api/items/${id}`, { method: 'DELETE' });
      toast.success('Item deleted');
      fetchItems();
    } catch {
      toast.error('Failed to delete item');
    }
  };

  const handleEditItem = async (item: Item) => {
    try {
      const res = await fetch(`/api/items/${item.id}`);
      if (!res.ok) throw new Error('Failed');
      const full = await res.json();
      setEditingItem(full);
      setShowItemModal(true);
    } catch {
      toast.error('Failed to load item');
    }
  };

  const handleViewItem = async (item: Item) => {
    try {
      const res = await fetch(`/api/items/${item.id}`);
      if (!res.ok) throw new Error('Failed');
      const full = await res.json();
      setViewingItem(full);
    } catch {
      toast.error('Failed to load item');
    }
  };

  const handleSaved = () => {
    setShowItemModal(false);
    setEditingItem(null);
    fetchItems();
    fetchData();
  };

  const handleBatchDone = () => {
    setShowBatchUpload(false);
    fetchItems();
    fetchData();
  };

  const toggleSort = (field: string) => {
    if (sortBy === field) {
      setSortDir(prev => prev === 'asc' ? 'desc' : 'asc');
    } else {
      setSortBy(field);
      setSortDir('asc');
    }
  };

  const handleSelectFolder = (folderId: string | null, categoryId?: string | null) => {
    setSelectedFolderId(folderId);
    setSelectedCategoryId(categoryId ?? null);
    setSidebarOpen(false);
  };

  const currentTitle = selectedFolderId
    ? (folders ?? []).find((f) => f?.id === selectedFolderId)?.name ?? 'Folder'
    : selectedCategoryId
      ? (categories ?? []).find((c) => c?.id === selectedCategoryId)?.name ?? 'Category'
      : 'All Items';

  if (status === 'loading') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="animate-spin w-8 h-8 border-2 border-primary border-t-transparent rounded-full" />
      </div>
    );
  }

  return (
    <div className="min-h-screen mesh-bg flex gap-3 p-3">
      {/* Mobile sidebar overlay */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-40 bg-black/40 backdrop-blur-sm lg:hidden" onClick={() => setSidebarOpen(false)} />
      )}
      {/* Sidebar */}
      <div className={`fixed inset-y-0 left-0 z-50 w-64 p-3 transform transition-transform duration-200 lg:relative lg:translate-x-0 lg:p-0 ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'}`}>
        <Sidebar
          categories={categories}
          folders={folders}
          selectedCategoryId={selectedCategoryId}
          selectedFolderId={selectedFolderId}
          onSelectFolder={handleSelectFolder}
          onSelectCategory={(catId: string | null) => { setSelectedCategoryId(catId); setSelectedFolderId(null); setSidebarOpen(false); }}
          onSelectAll={() => { setSelectedCategoryId(null); setSelectedFolderId(null); setSidebarOpen(false); }}
          onCreateFolder={async (name: string) => {
            await fetch('/api/folders', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name }) });
            fetchData();
          }}
          onDeleteFolder={async (id: string) => {
            await fetch(`/api/folders/${id}`, { method: 'DELETE' });
            if (selectedFolderId === id) { setSelectedFolderId(null); }
            fetchData();
          }}
          onClose={() => setSidebarOpen(false)}
          onOpenDashboard={() => { setSidebarOpen(false); setShowDashboard(true); }}
          onOpenCategories={() => { setSidebarOpen(false); setShowCategories(true); }}
        />
      </div>

      {/* Main content */}
      <div className="flex-1 flex flex-col gap-3 min-w-0">
        {/* Header */}
        <header className="sticky top-0 z-30 glass-pill flex items-center justify-between gap-3 px-3 py-2">
          <div className="flex items-center gap-3 min-w-0">
            <button onClick={() => setSidebarOpen(true)} aria-label="Open menu" className="lg:hidden p-2 rounded-full hover:bg-[var(--glass-2)] transition">
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 min-w-0">
              <Package className="w-5 h-5 text-primary shrink-0" />
              <h1 className="text-lg font-display font-bold tracking-tight truncate hidden sm:block">Collection Manager</h1>
            </div>
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2">
            <Link href="/profile" aria-label="Profile" className="relative w-8 h-8 sm:w-9 sm:h-9 rounded-full overflow-hidden border border-[var(--glass-line)] hover:ring-2 hover:ring-primary/30 transition shrink-0" title="Profile">
              {avatar ? (
                <Image src={`/avatars/${avatar}`} alt="Profile" fill className="object-cover" />
              ) : (
                <User className="w-5 h-5 m-auto text-muted-foreground" />
              )}
            </Link>
            <button onClick={() => signOut()} aria-label="Sign out" className="p-2 rounded-full hover:bg-[var(--glass-2)] text-muted-foreground hover:text-foreground transition" title="Sign Out">
              <LogOut className="w-5 h-5" />
            </button>
          </div>
        </header>

        {/* Toolbar */}
        <div className="glass-panel px-4 py-3.5">
          <div className="w-full">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                <LayoutGrid className="w-5 h-5 text-primary shrink-0" />
                <h2 className="text-xl font-display font-semibold tracking-tight truncate">{currentTitle}</h2>
                <span className="text-sm text-muted-foreground tabular-nums shrink-0">({total} items)</span>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <button onClick={() => { setEditingItem(null); setShowItemModal(true); }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-sm font-medium text-primary-foreground border border-white/30 [background-image:linear-gradient(to_bottom,hsl(var(--primary)),hsl(var(--primary)/0.88))] [box-shadow:inset_0_1px_0_rgba(255,255,255,0.42),0_8px_18px_-10px_hsl(var(--primary)/0.9)] hover:-translate-y-px transition">
                  <Plus className="w-4 h-4" /> Add Item
                </button>
                <button onClick={() => setShowBatchUpload(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 glass-pill text-sm font-medium text-foreground hover:bg-[var(--glass)] hover:-translate-y-px transition">
                  <Upload className="w-4 h-4" /> Batch Add
                </button>
                <button onClick={() => setShowExport(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 glass-pill text-sm font-medium text-foreground hover:bg-[var(--glass)] hover:-translate-y-px transition">
                  <Download className="w-4 h-4" /> Export
                </button>
                <button onClick={() => setShowImport(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 glass-pill text-sm font-medium text-foreground hover:bg-[var(--glass)] hover:-translate-y-px transition">
                  <FileUp className="w-4 h-4" /> Import
                </button>
              </div>
            </div>

            {/* Search & Sort */}
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 mt-3">
              <div className="relative flex-1 w-full sm:max-w-sm">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <input
                  type="text" value={search} onChange={e => setSearch(e.target.value)}
                  placeholder="Search items..."
                  aria-label="Search items"
                  className="w-full pl-10 pr-4 py-2 rounded-full glass-field text-foreground text-sm focus:ring-2 focus:ring-ring/40 focus:border-ring outline-none transition"
                />
              </div>
              <div className="flex items-center gap-0.5 glass-pill p-1">
                {[{ key: 'name', label: 'Name' }, { key: 'price', label: 'Price' }, { key: 'createdAt', label: 'Date' }].map(s => (
                  <button key={s.key} onClick={() => toggleSort(s.key)}
                    className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-sm transition ${
                      sortBy === s.key
                        ? 'bg-[var(--glass)] text-foreground font-medium shadow-[0_1px_3px_rgba(0,0,0,0.12),inset_0_1px_0_var(--glass-inner)]'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}>
                    {s.label}
                    {sortBy === s.key && (sortDir === 'asc' ? <SortAsc className="w-3 h-3" /> : <SortDesc className="w-3 h-3" />)}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-1.5 flex-wrap">
                <select value={condition} onChange={e => setCondition(e.target.value)} aria-label="Filter by condition"
                  className="px-3 py-1.5 rounded-full glass-field text-foreground text-sm focus:ring-2 focus:ring-ring/40 focus:border-ring outline-none transition">
                  <option value="">All conditions</option>
                  {Object.keys(CONDITIONS).map(c => <option key={c} value={c}>{c}</option>)}
                </select>
                <input type="number" step="0.01" value={minPrice} onChange={e => setMinPrice(e.target.value)} placeholder="Min" aria-label="Minimum price"
                  className="w-20 px-3 py-1.5 rounded-full glass-field text-foreground text-sm focus:ring-2 focus:ring-ring/40 focus:border-ring outline-none transition" />
                <input type="number" step="0.01" value={maxPrice} onChange={e => setMaxPrice(e.target.value)} placeholder="Max" aria-label="Maximum price"
                  className="w-20 px-3 py-1.5 rounded-full glass-field text-foreground text-sm focus:ring-2 focus:ring-ring/40 focus:border-ring outline-none transition" />
                {(condition || minPrice || maxPrice) && (
                  <button onClick={() => { setCondition(''); setMinPrice(''); setMaxPrice(''); }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full glass-pill text-foreground hover:bg-[var(--glass)] text-sm transition">
                    <X className="w-3 h-3" /> Clear
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Grid */}
        <div className="flex-1 glass-panel p-4">
          <div className="w-full">
            <ItemGrid items={items} loading={loading} onEdit={handleEditItem} onDelete={handleDeleteItem} onView={handleViewItem} currency={currency} />
            {nextOffset != null && (
              <div className="flex justify-center mt-4">
                <button onClick={loadMore} disabled={loadingMore}
                  className="inline-flex items-center gap-1.5 px-5 py-2 glass-pill text-foreground hover:bg-[var(--glass)] rounded-full text-sm font-medium transition disabled:opacity-50">
                  {loadingMore && <Loader2 className="w-4 h-4 animate-spin" />}
                  {loadingMore ? 'Loading...' : 'Load more'}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Floating add button */}
      <button onClick={() => { setEditingItem(null); setShowItemModal(true); }} aria-label="Add item"
        className="fixed right-6 bottom-6 z-30 w-14 h-14 rounded-full grid place-items-center text-primary-foreground border border-white/40 [background-image:linear-gradient(to_bottom,hsl(var(--primary)),hsl(var(--primary)/0.88))] [box-shadow:inset_0_1px_0_rgba(255,255,255,0.45),0_18px_34px_-14px_hsl(var(--primary)/0.95)] hover:-translate-y-0.5 transition">
        <Plus className="w-6 h-6" />
      </button>

      {/* Modals */}
      {showItemModal && (
        <ItemModal
          item={editingItem}
          categories={categories}
          folders={folders?.filter?.((f) => f?.folderType === 'CUSTOM') ?? []}
          onClose={() => { setShowItemModal(false); setEditingItem(null); }}
          onSaved={handleSaved}
          defaultCategoryId={selectedCategoryId}
          currency={currency}
        />
      )}
      {viewingItem && (
        <ItemViewModal
          item={viewingItem}
          currency={currency}
          onClose={() => setViewingItem(null)}
        />
      )}
      {showBatchUpload && (
        <BatchUploadModal
          categories={categories}
          onClose={() => setShowBatchUpload(false)}
          onDone={handleBatchDone}
        />
      )}
      {showExport && (
        <ExportModal
          categoryId={selectedCategoryId}
          folderId={selectedFolderId}
          onClose={() => setShowExport(false)}
        />
      )}
      {showImport && (
        <ImportModal
          onClose={() => setShowImport(false)}
          onDone={() => { fetchItems(); fetchData(); }}
        />
      )}
      {showCategories && (
        <CategoryManager
          categories={categories}
          onClose={() => { setShowCategories(false); fetchData(); }}
        />
      )}
      {showDashboard && (
        <DashboardPopup currency={currency} onClose={() => setShowDashboard(false)} />
      )}
    </div>
  );
}

function DashboardPopup({ currency, onClose }: { currency: string; onClose: () => void }) {
  const panelRef = useRef<HTMLDivElement>(null);
  const uid = useId();
  useModalA11y(panelRef, onClose);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-0 sm:p-4" onClick={onClose}>
      <div ref={panelRef} role="dialog" aria-modal="true" aria-labelledby={`${uid}-title`} className="glass-panel bg-[var(--glass)] w-full h-full sm:h-auto sm:max-h-[90vh] sm:max-w-3xl overflow-y-auto" onClick={e => e.stopPropagation()}>
        <div className="sticky top-0 z-10 bg-[var(--glass)] backdrop-blur-xl border-b border-[var(--glass-line)] flex items-center justify-between px-4 py-3">
          <h2 id={`${uid}-title`} className="text-lg font-display font-semibold text-foreground flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-primary" /> Dashboard
          </h2>
          <button onClick={onClose} aria-label="Close" className="p-1.5 rounded-full hover:bg-[var(--glass-2)] transition"><X className="w-5 h-5" /></button>
        </div>
        <div className="p-4">
          <DashboardWidget currency={currency} />
        </div>
      </div>
    </div>
  );
}
