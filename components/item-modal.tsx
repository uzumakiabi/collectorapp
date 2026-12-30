'use client';

import { useState, useEffect, useId, useRef } from 'react';
import { X, Camera, Trash2, Plus, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { fileToBase64 } from '@/lib/image';
import { DISPLAY_CURRENCIES, convertWithRates, getCurrencySymbol } from '@/lib/currency';
import { useModalA11y } from '@/hooks/use-modal-a11y';
import { useRates } from '@/hooks/use-rates';
import type { Category, Folder, Item } from '@/types/collection';

interface ItemModalProps {
  item: Item | null;
  categories: Category[];
  folders: Folder[];
  onClose: () => void;
  onSaved: () => void;
  defaultCategoryId: string | null;
  currency?: string;
}

const CONDITIONS = ['Mint', 'Near Mint', 'Good', 'Fair', 'Poor'];

interface TempPhoto {
  id?: string;
  file?: File;
  objectUrl?: string;
  data?: string;
  contentType?: string;
}

function photoPreviewUrl(photo: TempPhoto): string {
  if (photo.objectUrl) return photo.objectUrl;
  if (photo.id) return `/api/photos/${photo.id}?size=thumb`;
  return photo.data ?? '';
}

export function ItemModal({ item, categories, folders, onClose, onSaved, defaultCategoryId, currency = 'USD' }: ItemModalProps) {
  const isEdit = !!item;
  const baseCurrency = currency ?? 'USD';
  const currencyOptions = baseCurrency === 'GBP' ? [...DISPLAY_CURRENCIES, 'GBP'] : DISPLAY_CURRENCIES;
  const rates = useRates();
  const [name, setName] = useState(item?.name ?? '');
  const [description, setDescription] = useState(item?.description ?? '');
  const [price, setPrice] = useState(item?.price != null ? String(item.price) : '');
  const [purchasePrice, setPurchasePrice] = useState(item?.purchasePrice != null ? String(item.purchasePrice) : '');
  const [inputCurrency, setInputCurrency] = useState(
    DISPLAY_CURRENCIES.includes(baseCurrency) || baseCurrency === 'GBP' ? baseCurrency : 'USD'
  );
  const [isGift, setIsGift] = useState(item?.isGift ?? false);
  const [purchaseDate, setPurchaseDate] = useState(item?.purchaseDate ? new Date(item.purchaseDate).toISOString().slice(0, 10) : '');
  const [condition, setCondition] = useState(item?.condition ?? '');
  const [categoryId, setCategoryId] = useState(item?.categoryId ?? defaultCategoryId ?? '');
  const [customValues, setCustomValues] = useState<Record<string, string>>(item?.customValues ?? {});
  const [selectedFolderIds, setSelectedFolderIds] = useState<string[]>(
    (item?.folderItems ?? []).filter((fi) => fi?.folder?.folderType === 'CUSTOM').map((fi) => fi?.folder?.id).filter(Boolean) as string[]
  );
  const [photos, setPhotos] = useState<TempPhoto[]>([]);
  const [saving, setSaving] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const uid = useId();
  useModalA11y(panelRef, onClose);

  // Load existing photos
  useEffect(() => {
    if (item?.photos?.length) {
      const loaded: TempPhoto[] = (item.photos ?? []).map((p: any) => ({
        id: p.id ?? undefined,
        data: p.data ?? undefined,
        contentType: p.contentType ?? 'image/jpeg',
      }));
      setPhotos(loaded);
    }
  }, [item]);

  // Get custom fields for selected category
  const selectedCategory = (categories ?? []).find((c) => c?.id === categoryId);
  const customFields = selectedCategory?.customFields ?? [];

  const handleAddPhotos = async (files: FileList | null) => {
    if (!files) return;
    const remaining = 3 - (photos?.length ?? 0);
    const selected = Array.from(files).slice(0, remaining);
    const newPhotos: TempPhoto[] = [];
    for (const file of selected) {
      const objectUrl = URL.createObjectURL(file);
      try {
        const data = await fileToBase64(file);
        newPhotos.push({ file, objectUrl, data, contentType: data.match(/^data:([^;,]+)/)?.[1] ?? 'image/jpeg' });
      } catch {
        newPhotos.push({ file, objectUrl, contentType: file.type || 'image/jpeg' });
      }
    }
    setPhotos(prev => [...(prev ?? []), ...newPhotos]);
  };

  const removePhoto = (idx: number) => {
    setPhotos(prev => {
      const updated = [...(prev ?? [])];
      const removed = updated.splice(idx, 1)[0];
      if (removed?.objectUrl) URL.revokeObjectURL(removed.objectUrl);
      return updated;
    });
  };

  const handleCurrencyChange = (next: string) => {
    const prev = inputCurrency;
    if (next === prev) return;
    const activeRates = rates ?? {};
    const convertValue = (value: string) => {
      if (!value.trim()) return value;
      const parsed = Number(value);
      if (!Number.isFinite(parsed)) return value;
      return convertWithRates(parsed, prev, next, activeRates).toFixed(2);
    };
    setInputCurrency(next);
    setPrice((current) => convertValue(current));
    if (!isGift) setPurchasePrice((current) => convertValue(current));
  };

  const equivalents = (value: string) => {
    if (!value.trim()) return null;
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) return null;
    const activeRates = rates ?? {};
    return DISPLAY_CURRENCIES.filter((code) => code !== inputCurrency)
      .map((code) => `${getCurrencySymbol(code)}${convertWithRates(parsed, inputCurrency, code, activeRates).toFixed(2)}`)
      .join(' · ');
  };

  const handleSave = async () => {
    if (!name?.trim()) { toast.error('Name is required'); return; }
    if (!categoryId) { toast.error('Category is required'); return; }
    setSaving(true);
    try {
      // Collect photo data (base64) for newly added photos; existing photos are kept by id
      const uploadedPhotos: any[] = [];
      const keepPhotoIds: string[] = [];
      for (const photo of (photos ?? [])) {
        if (photo.id) {
          keepPhotoIds.push(photo.id);
        } else if (photo.data) {
          uploadedPhotos.push({ data: photo.data, contentType: photo.contentType ?? 'image/jpeg' });
        }
      }

      const body: any = {
        name: name.trim(),
        description: description || null,
        price: price || null,
        purchasePrice: isGift ? 0 : (purchasePrice || null),
        isGift,
        inputCurrency,
        purchaseDate: purchaseDate || null,
        condition: condition || null,
        categoryId,
        customValues,
        photos: uploadedPhotos,
        folderIds: selectedFolderIds,
      };
      if (isEdit) body.keepPhotoIds = keepPhotoIds;

      const url = isEdit ? `/api/items/${item.id}` : '/api/items';
      const method = isEdit ? 'PUT' : 'POST';
      const res = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        toast.error(err?.error ?? 'Failed to save');
        return;
      }
      toast.success(isEdit ? 'Item updated' : 'Item added');
      onSaved();
    } catch (err: any) {
      console.error(err);
      toast.error('Failed to save item');
    } finally {
      setSaving(false);
    }
  };

  const priceEquivalents = equivalents(price);
  const purchaseEquivalents = isGift ? null : equivalents(purchasePrice);

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 sm:p-4">
      <div ref={panelRef} role="dialog" aria-modal="true" aria-labelledby={`${uid}-title`} className="bg-card w-full sm:max-w-lg sm:rounded-xl rounded-t-2xl shadow-xl max-h-[92vh] sm:max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between p-4 border-b border-border sticky top-0 bg-card z-10">
          <h2 id={`${uid}-title`} className="text-lg font-display font-semibold">{isEdit ? 'Edit Item' : 'Add New Item'}</h2>
          <button onClick={onClose} aria-label="Close" className="p-1 hover:bg-muted rounded-lg"><X className="w-5 h-5" /></button>
        </div>

        <div className="p-4 space-y-4">
          {/* Photos */}
          <div>
            <label htmlFor={`${uid}-photos`} className="text-sm font-medium text-foreground block mb-2">Photos (max 3)</label>
            <div className="flex gap-2 flex-wrap">
              {(photos ?? []).map((p: TempPhoto, idx: number) => (
                <div key={idx} className="relative w-20 h-20 rounded-lg overflow-hidden bg-muted group">
                  <img src={photoPreviewUrl(p)} alt="" className="w-full h-full object-cover" />
                  <button onClick={() => removePhoto(idx)} aria-label={`Remove photo ${idx + 1}`}
                    className="absolute top-1 right-1 p-0.5 bg-red-500 text-white rounded-full opacity-0 group-hover:opacity-100 transition">
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              ))}
              {(photos?.length ?? 0) < 3 && (
                <button onClick={() => fileRef.current?.click()} aria-label="Add photo"
                  className="w-20 h-20 rounded-lg border-2 border-dashed border-border hover:border-teal-500 flex flex-col items-center justify-center text-muted-foreground hover:text-teal-600 transition">
                  <Camera className="w-5 h-5" />
                  <span className="text-[10px] mt-0.5">Add</span>
                </button>
              )}
            </div>
            <input ref={fileRef} id={`${uid}-photos`} type="file" accept="image/*" multiple onChange={e => handleAddPhotos(e.target.files)} className="hidden" />
          </div>

          {/* Name */}
          <div>
            <label htmlFor={`${uid}-name`} className="text-sm font-medium text-foreground block mb-1">Name *</label>
            <input id={`${uid}-name`} value={name} onChange={e => setName(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm focus:ring-2 focus:ring-primary/30 outline-none" placeholder="Item name" />
          </div>

          {/* Category */}
          <div>
            <label htmlFor={`${uid}-category`} className="text-sm font-medium text-foreground block mb-1">Category *</label>
            <select id={`${uid}-category`} value={categoryId} onChange={e => { setCategoryId(e.target.value); setCustomValues({}); }}
              className="w-full px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm focus:ring-2 focus:ring-primary/30 outline-none">
              <option value="">Select category</option>
              {(categories ?? []).map((c) => <option key={c?.id} value={c?.id}>{c?.name ?? ''}</option>)}
            </select>
          </div>

          {/* Currency */}
          <div>
            <label htmlFor={`${uid}-currency`} className="text-sm font-medium text-foreground block mb-1">Currency</label>
            <select id={`${uid}-currency`} value={inputCurrency} onChange={e => handleCurrencyChange(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm focus:ring-2 focus:ring-primary/30 outline-none">
              {currencyOptions.map((code) => <option key={code} value={code}>{code} ({getCurrencySymbol(code)})</option>)}
            </select>
          </div>

          {/* Price row */}
          <div className="grid grid-cols-2 gap-3">
            <div className="min-w-0">
              <label htmlFor={`${uid}-price`} className="text-sm font-medium text-foreground block mb-1">Current Value ({getCurrencySymbol(inputCurrency)})</label>
              <input id={`${uid}-price`} type="number" step="0.01" value={price} onChange={e => setPrice(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm focus:ring-2 focus:ring-primary/30 outline-none" placeholder="0.00" />
            </div>
            <div className="min-w-0">
              <label htmlFor={`${uid}-purchase-price`} className="text-sm font-medium text-foreground block mb-1">Purchase Price ({getCurrencySymbol(inputCurrency)})</label>
              <input id={`${uid}-purchase-price`} type="number" step="0.01" value={isGift ? '0' : purchasePrice} onChange={e => setPurchasePrice(e.target.value)}
                disabled={isGift}
                className="w-full px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm focus:ring-2 focus:ring-primary/30 outline-none disabled:opacity-60" placeholder="0.00" />
              <label className="mt-1.5 inline-flex items-center gap-2 text-xs text-muted-foreground cursor-pointer">
                <input type="checkbox" checked={isGift} onChange={e => setIsGift(e.target.checked)}
                  className="rounded border-input accent-teal-600" />
                This was a gift
              </label>
            </div>
          </div>

          {/* Purchase Date & Condition: stacked on phones, side by side from sm up */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="min-w-0">
              <label htmlFor={`${uid}-purchase-date`} className="text-sm font-medium text-foreground block mb-1">Purchase Date</label>
              <input id={`${uid}-purchase-date`} type="date" value={purchaseDate} onChange={e => setPurchaseDate(e.target.value)}
                className="block w-full min-w-0 h-10 appearance-none text-left [&::-webkit-date-and-time-value]:text-left [&::-webkit-date-and-time-value]:min-h-[1.25rem] px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm focus:ring-2 focus:ring-primary/30 outline-none" />
            </div>
            <div className="min-w-0">
              <label htmlFor={`${uid}-condition`} className="text-sm font-medium text-foreground block mb-1">Condition</label>
              <select id={`${uid}-condition`} value={condition} onChange={e => setCondition(e.target.value)}
                className="block w-full min-w-0 h-10 px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm focus:ring-2 focus:ring-primary/30 outline-none">
                <option value="">Select</option>
                {CONDITIONS.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
          </div>

          {priceEquivalents && (
            <p className="text-xs text-muted-foreground">Current Value ≈ {priceEquivalents}</p>
          )}
          {purchaseEquivalents && (
            <p className="text-xs text-muted-foreground">Purchase Price ≈ {purchaseEquivalents}</p>
          )}

          {/* Description */}
          <div>
            <label htmlFor={`${uid}-description`} className="text-sm font-medium text-foreground block mb-1">Description</label>
            <textarea id={`${uid}-description`} value={description} onChange={e => setDescription(e.target.value)} rows={2}
              className="w-full px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm focus:ring-2 focus:ring-primary/30 outline-none resize-none" placeholder="Optional description" />
          </div>

          {/* Custom Fields */}
          {(customFields?.length ?? 0) > 0 && (
            <div className="space-y-3">
              <p className="text-sm font-medium text-foreground block">Category Fields</p>
              {(customFields ?? []).map((field) => (
                <div key={field?.id}>
                  <label htmlFor={`${uid}-field-${field?.id}`} className="text-xs text-muted-foreground block mb-0.5">{field?.name ?? ''}</label>
                  <input id={`${uid}-field-${field?.id}`} value={customValues?.[field?.name ?? ''] ?? ''}
                    onChange={e => setCustomValues(prev => ({ ...(prev ?? {}), [field?.name ?? '']: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg border border-input bg-background text-foreground text-sm focus:ring-2 focus:ring-primary/30 outline-none"
                    placeholder={field?.name ?? ''} />
                </div>
              ))}
            </div>
          )}

          {/* Folders */}
          {(folders?.length ?? 0) > 0 && (
            <div>
              <p className="text-sm font-medium text-foreground block mb-1">Custom Folders</p>
              <div className="flex flex-wrap gap-2">
                {(folders ?? []).map((f) => (
                  <button key={f?.id} onClick={() => {
                    setSelectedFolderIds(prev => {
                      const arr = prev ?? [];
                      return arr.includes(f?.id) ? arr.filter((id: string) => id !== f?.id) : [...arr, f?.id];
                    });
                  }}
                    className={`text-xs px-2.5 py-1 rounded-full transition ${
                      (selectedFolderIds ?? []).includes(f?.id)
                        ? 'bg-teal-600 text-white'
                        : 'bg-muted text-muted-foreground hover:bg-muted/80'
                    }`}>
                    {f?.name ?? ''}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="p-4 border-t border-border flex justify-end gap-2 sticky bottom-0 bg-card">
          <button onClick={onClose} className="px-4 py-2 rounded-lg bg-secondary text-secondary-foreground text-sm font-medium hover:bg-secondary/80 transition">Cancel</button>
          <button onClick={handleSave} disabled={saving}
            className="px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-sm font-medium transition disabled:opacity-50 inline-flex items-center gap-1.5">
            {saving && <Loader2 className="w-4 h-4 animate-spin" />}
            {isEdit ? 'Update' : 'Save'}
          </button>
        </div>
      </div>
    </div>
  );
}
