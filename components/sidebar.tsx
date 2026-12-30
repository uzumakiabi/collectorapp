'use client';

import { useState } from 'react';
import { Package, FolderOpen, FolderPlus, Trash2, ChevronDown, ChevronRight, Layers, X, BarChart3, Settings } from 'lucide-react';

interface SidebarProps {
  categories: any[];
  folders: any[];
  selectedCategoryId: string | null;
  selectedFolderId: string | null;
  onSelectFolder: (folderId: string | null, categoryId?: string | null) => void;
  onSelectCategory: (catId: string | null) => void;
  onSelectAll: () => void;
  onCreateFolder: (name: string) => void;
  onDeleteFolder: (id: string) => void;
  onClose: () => void;
  onOpenDashboard: () => void;
  onOpenCategories: () => void;
}

export function Sidebar({ categories, folders, selectedCategoryId, selectedFolderId, onSelectFolder, onSelectCategory, onSelectAll, onCreateFolder, onDeleteFolder, onClose, onOpenDashboard, onOpenCategories }: SidebarProps) {
  const [showNewFolder, setShowNewFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [catOpen, setCatOpen] = useState(true);
  const [foldersOpen, setFoldersOpen] = useState(true);

  const categoryFolders = (folders ?? []).filter((f: any) => f?.folderType === 'CATEGORY');
  const customFolders = (folders ?? []).filter((f: any) => f?.folderType === 'CUSTOM');

  const handleCreateFolder = () => {
    if (newFolderName?.trim()) {
      onCreateFolder(newFolderName.trim());
      setNewFolderName('');
      setShowNewFolder(false);
    }
  };

  return (
    <div className="h-full glass-panel flex flex-col overflow-hidden">
      <div className="px-3 pt-3 pb-2">
        <button onClick={onClose} className="w-full flex items-center gap-2.5 text-left rounded-full px-2 py-1.5 hover:bg-[var(--glass-2)] transition">
          <span className="w-7 h-7 rounded-[9px] grid place-items-center text-white bg-gradient-to-br from-teal-400 to-teal-600 [box-shadow:inset_0_1px_0_rgba(255,255,255,0.5),0_4px_10px_-4px_hsl(var(--primary)/0.7)]">
            <Package className="w-4 h-4" />
          </span>
          <span className="font-display font-semibold text-foreground tracking-tight">Collections</span>
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-2 pb-3 space-y-0.5 scrollbar-none">
        {/* All Items */}
        <button onClick={onSelectAll}
          className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-full text-sm transition ${
            !selectedCategoryId && !selectedFolderId
              ? 'glass-active font-semibold'
              : 'text-foreground hover:bg-[var(--glass-2)]'
          }`}>
          <Layers className="w-4 h-4 shrink-0" />
          All Items
        </button>

        {/* Dashboard */}
        <button onClick={onOpenDashboard}
          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-full text-sm text-foreground hover:bg-[var(--glass-2)] transition">
          <BarChart3 className="w-4 h-4 shrink-0" />
          Dashboard
        </button>

        {/* Manage Categories */}
        <button onClick={onOpenCategories}
          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-full text-sm text-foreground hover:bg-[var(--glass-2)] transition">
          <Settings className="w-4 h-4 shrink-0" />
          Manage Categories
        </button>

        {/* Categories */}
        <div className="mt-4">
          <button onClick={() => setCatOpen(!catOpen)} className="w-full flex items-center gap-1 px-3 py-1.5 text-[10.5px] font-semibold uppercase tracking-[0.07em] text-muted-foreground">
            {catOpen ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
            Categories
          </button>
          {catOpen && (categories ?? []).map((cat: any) => {
            const folder = categoryFolders.find((f: any) => f?.categoryId === cat?.id);
            return (
              <button key={cat?.id} onClick={() => {
                if (folder) onSelectFolder(folder.id, cat.id);
                else onSelectCategory(cat.id);
              }}
                className={`w-full flex items-center justify-between gap-2 px-3 py-1.5 rounded-full text-sm transition ${
                  (selectedFolderId && folder?.id === selectedFolderId) || (!selectedFolderId && selectedCategoryId === cat?.id)
                    ? 'glass-active font-semibold'
                    : 'text-foreground hover:bg-[var(--glass-2)]'
                }`}>
                <span className="truncate">{cat?.name ?? ''}</span>
                <span className="text-xs opacity-70 tabular-nums">{cat?._count?.items ?? 0}</span>
              </button>
            );
          })}
        </div>

        {/* Custom Folders */}
        <div className="mt-4">
          <button onClick={() => setFoldersOpen(!foldersOpen)} className="w-full flex items-center gap-1 px-3 py-1.5 text-[10.5px] font-semibold uppercase tracking-[0.07em] text-muted-foreground">
            {foldersOpen ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
            Folders
          </button>
          {foldersOpen && (
            <>
              {(customFolders ?? []).map((folder: any) => (
                <div key={folder?.id} className="group flex items-center">
                  <button onClick={() => onSelectFolder(folder.id)}
                    className={`flex-1 flex items-center gap-2.5 px-3 py-1.5 rounded-full text-sm transition ${
                      selectedFolderId === folder?.id
                        ? 'glass-active font-semibold'
                        : 'text-foreground hover:bg-[var(--glass-2)]'
                    }`}>
                    <FolderOpen className="w-4 h-4 shrink-0" />
                    <span className="truncate">{folder?.name ?? ''}</span>
                    <span className="text-xs opacity-70 tabular-nums ml-auto">{folder?._count?.folderItems ?? 0}</span>
                  </button>
                  <button onClick={() => { if (confirm('Delete this folder?')) onDeleteFolder(folder.id); }} aria-label={`Delete folder ${folder?.name ?? ''}`}
                    className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100 p-1.5 rounded-full hover:bg-destructive/10 hover:text-destructive transition">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
              {showNewFolder ? (
                <div className="px-2 py-1 flex items-center gap-1">
                  <input value={newFolderName} onChange={e => setNewFolderName(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && handleCreateFolder()}
                    placeholder="Folder name" autoFocus
                    aria-label="New folder name"
                    className="flex-1 min-w-0 text-sm px-3 py-1.5 rounded-full glass-field outline-none focus:ring-2 focus:ring-ring/40" />
                  <button onClick={handleCreateFolder} className="text-primary hover:text-primary/80 text-xs font-medium px-1">Add</button>
                  <button onClick={() => setShowNewFolder(false)} aria-label="Cancel new folder" className="text-muted-foreground hover:text-foreground p-1">
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <button onClick={() => setShowNewFolder(true)}
                  className="w-full flex items-center gap-2.5 px-3 py-1.5 rounded-full text-sm text-muted-foreground hover:bg-[var(--glass-2)] hover:text-foreground transition">
                  <FolderPlus className="w-4 h-4 shrink-0" /> New Folder
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
