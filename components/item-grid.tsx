'use client';

import { Edit, Trash2, ImageIcon, Eye } from 'lucide-react';
import { motion } from 'framer-motion';
import { getCurrencySymbol } from '@/lib/currency';
import type { Item } from '@/types/collection';

export const CONDITIONS: Record<string, string> = {
  'Mint': 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400',
  'Near Mint': 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400',
  'Good': 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400',
  'Fair': 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400',
  'Poor': 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400',
};

interface ItemGridProps {
  items: Item[];
  loading: boolean;
  onEdit: (item: Item) => void;
  onDelete: (id: string) => void;
  onView: (item: Item) => void;
  currency?: string;
}

export function ItemGrid({ items, loading, onEdit, onDelete, onView, currency = 'USD' }: ItemGridProps) {
  if (loading) {
    return (
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
        {Array.from({ length: 10 }).map((_, i) => (
          <div key={i} className="glass-card rounded-card p-2 overflow-hidden animate-pulse">
            <div className="aspect-square rounded-[14px] bg-muted" />
            <div className="px-1 pt-2.5 pb-1 space-y-2">
              <div className="h-4 bg-muted rounded-full w-3/4" />
              <div className="h-3 bg-muted rounded-full w-1/2" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if ((items?.length ?? 0) === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-center">
        <div className="w-16 h-16 rounded-full glass-pill flex items-center justify-center mb-4">
          <ImageIcon className="w-8 h-8 text-muted-foreground" />
        </div>
        <h3 className="text-lg font-medium text-foreground">No items yet</h3>
        <p className="text-muted-foreground text-sm mt-1">Add your first collection item to get started</p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
      {(items ?? []).map((item: Item, idx: number) => (
        <ItemCard key={item?.id ?? idx} item={item} index={idx} onEdit={onEdit} onDelete={onDelete} onView={onView} currency={currency} />
      ))}
    </div>
  );
}

function ItemCard({ item, index, onEdit, onDelete, onView, currency }: { item: Item; index: number; onEdit: (item: Item) => void; onDelete: (id: string) => void; onView: (item: Item) => void; currency?: string }) {
  const photoUrl = item?.photos?.[0]?.id ? `/api/photos/${item.photos[0].id}?size=thumb` : null;
  const symbol = getCurrencySymbol(currency ?? 'USD');

  const condClass = CONDITIONS[item?.condition ?? ''] ?? 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400';

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(index * 0.03, 0.3), duration: 0.3 }}
      className="group glass-card rounded-card p-2 transition-all duration-normal hover:bg-[var(--glass)] hover:shadow-card hover:-translate-y-0.5"
    >
      {/* Photo */}
      <div className="aspect-square bg-muted relative overflow-hidden rounded-[14px]">
        <button type="button" onClick={() => onView(item)} aria-label={`View ${item?.name ?? 'item'}`} className="block w-full h-full">
          {photoUrl ? (
            <img src={photoUrl} alt={item?.name ?? 'Item'} loading="lazy" decoding="async" className="w-full h-full object-cover" />
          ) : (
            <div className="w-full h-full flex items-center justify-center">
              <ImageIcon className="w-10 h-10 text-muted-foreground/40" />
            </div>
          )}
        </button>
        {/* Hover actions */}
        <div className="absolute inset-0 bg-black/0 group-hover:bg-black/30 transition-colors hidden [@media(hover:hover)]:flex items-center justify-center gap-2 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100">
          <button onClick={() => onView(item)} aria-label={`View ${item?.name ?? 'item'}`} className="p-2 bg-white rounded-full shadow hover:bg-gray-100 transition" title="View">
            <Eye className="w-4 h-4 text-gray-700" />
          </button>
          <button onClick={() => onEdit(item)} aria-label={`Edit ${item?.name ?? 'item'}`} className="p-2 bg-white rounded-full shadow hover:bg-gray-100 transition" title="Edit">
            <Edit className="w-4 h-4 text-gray-700" />
          </button>
          <button onClick={() => onDelete(item?.id)} aria-label={`Delete ${item?.name ?? 'item'}`} className="p-2 bg-white rounded-full shadow hover:bg-red-50 transition" title="Delete">
            <Trash2 className="w-4 h-4 text-red-500" />
          </button>
        </div>
      </div>

      {/* Info */}
      <div className="px-1 pt-2.5 pb-1">
        <h3 className="font-medium text-sm text-foreground truncate">{item?.name ?? 'Untitled'}</h3>
        <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
          <span className="text-xs px-2 py-0.5 rounded-full bg-primary/10 text-primary truncate max-w-[80px]">
            {item?.category?.name ?? ''}
          </span>
          {item?.condition && (
            <span className={`text-xs px-2 py-0.5 rounded-full ${condClass}`}>
              {item.condition}
            </span>
          )}
        </div>
        {item?.price != null && (
          <div className="flex items-center gap-1 mt-1.5 text-sm font-mono font-medium text-foreground tabular-nums">
            <span className="text-muted-foreground">{symbol}</span>
            {Number(item.price).toFixed(2)}
          </div>
        )}
        <div className="flex items-center gap-1 mt-2 [@media(hover:hover)]:hidden">
          <button onClick={() => onView(item)} aria-label={`View ${item?.name ?? 'item'}`} className="p-1.5 rounded-full glass-pill hover:bg-[var(--glass)] transition">
            <Eye className="w-4 h-4 text-muted-foreground" />
          </button>
          <button onClick={() => onEdit(item)} aria-label={`Edit ${item?.name ?? 'item'}`} className="p-1.5 rounded-full glass-pill hover:bg-[var(--glass)] transition">
            <Edit className="w-4 h-4 text-muted-foreground" />
          </button>
          <button onClick={() => onDelete(item?.id)} aria-label={`Delete ${item?.name ?? 'item'}`} className="p-1.5 rounded-full glass-pill hover:bg-destructive/10 transition">
            <Trash2 className="w-4 h-4 text-destructive" />
          </button>
        </div>
      </div>
    </motion.div>
  );
}
