import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import type { QueryDocumentSnapshot } from 'firebase/firestore';
import {
  Building2,
  CheckCircle2,
  Download,
  FileUp,
  LogOut,
  Menu,
  Package,
  Plus,
  Search,
  Users,
  X,
} from 'lucide-react';
import { AnimatedCounter } from './components/AnimatedCounter';
import { BrandMark } from './components/BrandMark';
import { CompaniesView } from './components/CompaniesView';
import { ContactDrawer } from './components/ContactDrawer';
import {
  DirectoryTable,
  type SortDirection,
  type SortField,
} from './components/DirectoryTable';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ProductDistributionChart } from './components/ProductDistributionChart';
import { ProductsView } from './components/ProductsView';
import { SignInScreen } from './components/SignInScreen';
import { ThemeToggle } from './components/ThemeToggle';
import { UploadView } from './components/UploadView';
import {
  bulkCreateOemContacts,
  createOemContact,
  deleteOemContact,
  fetchOemContactsCount,
  fetchOemContactsPage,
  updateOemContact,
} from './lib/contactsService';
import {
  buildContactsCsv,
  guessColumnMapping,
  parseDelimitedText,
  triggerFileDownload,
} from './lib/csv';
import { auth, googleProvider } from './lib/firebase';
import { buildProductGroups } from './lib/products';
import {
  buildSearchIndex,
  getSearchSuggestions,
  searchIndexedContacts,
  type SearchScope,
} from './lib/search';
import {
  applyThemeMode,
  readStoredTheme,
  saveThemeMode,
  type ThemeMode,
} from './lib/theme';
import {
  getFriendlyErrorMessage,
  makeContactDuplicateKey,
  validateOemInput,
  type OemContact,
  type OemContactInput,
} from './lib/validation';

const ATTACHED_CSV_PATH = '/assets/aistudio/oem-roster-2027-01-01_5ba10311.csv';
const ATTACHED_CSV_NAME = 'oem-roster-2027-01-01_5ba10311.csv';
const ATTACHED_CSV_FLAG_PREFIX = 'oem_roster_imported_5ba10311_';

type WorkspaceView = 'directory' | 'products' | 'companies' | 'upload';

function WorkspaceApp() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [view, setView] = useState<WorkspaceView>('directory');
  const [uploadInitialTab, setUploadInitialTab] = useState<'single' | 'bulk'>('single');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [contacts, setContacts] = useState<OemContact[]>([]);
  const [totalCount, setTotalCount] = useState<number>(0);
  const [lastDoc, setLastDoc] = useState<QueryDocumentSnapshot | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const deferredQuery = useDeferredValue(searchQuery);
  const [searchScope, setSearchScope] = useState<SearchScope>('all');
  const [searchFocused, setSearchFocused] = useState(false);
  const [companyFilter, setCompanyFilter] = useState('');
  const [productFilter, setProductFilter] = useState('');
  const [sortField, setSortField] = useState<SortField>('relevance');
  const [sortDirection, setSortDirection] = useState<SortDirection>('desc');

  const [themeMode, setThemeMode] = useState<ThemeMode>(() => readStoredTheme());

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingContact, setEditingContact] = useState<OemContact | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [showAttachedImport, setShowAttachedImport] = useState(false);
  const [importingAttached, setImportingAttached] = useState(false);

  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const handleThemeChange = useCallback((mode: ThemeMode) => {
    setThemeMode(mode);
    saveThemeMode(mode);
    applyThemeMode(mode);
  }, []);

  useEffect(() => {
    applyThemeMode(themeMode);
    if (themeMode !== 'auto' || typeof window.matchMedia !== 'function') {
      return;
    }
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => applyThemeMode('auto');
    if (typeof media.addEventListener === 'function') {
      media.addEventListener('change', onChange);
      return () => media.removeEventListener('change', onChange);
    }
    media.addListener(onChange);
    return () => media.removeListener(onChange);
  }, [themeMode]);

  const showNotice = useCallback((message: string) => {
    setNotice(message);
    window.setTimeout(() => {
      setNotice((curr) => (curr === message ? null : curr));
    }, 3200);
  }, []);

  // Global "/" shortcut to focus the home search bar instantly
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (view === 'directory' || view === 'products' || view === 'companies') {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [view]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
      if (!currentUser) {
        setContacts([]);
        setTotalCount(0);
        setLastDoc(null);
        setHasMore(false);
        setDataError(null);
      }
    });
    return unsubscribe;
  }, []);

  const uid = user?.uid ?? null;

  const refreshContacts = useCallback(async (ownerId: string) => {
    setLoading(true);
    setDataError(null);
    try {
      const [page, count] = await Promise.all([
        fetchOemContactsPage(ownerId),
        fetchOemContactsCount(ownerId),
      ]);
      setContacts(page.contacts);
      setLastDoc(page.lastDoc);
      setHasMore(page.hasMore);
      setTotalCount(count);
    } catch (err) {
      setDataError(getFriendlyErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!authReady || !uid) return;
    void refreshContacts(uid);
    try {
      const done = window.localStorage.getItem(`${ATTACHED_CSV_FLAG_PREFIX}${uid}`) === '1';
      setShowAttachedImport(!done);
    } catch {
      setShowAttachedImport(true);
    }
  }, [authReady, uid, refreshContacts]);

  const handleImportAttachedCsv = async () => {
    if (!uid || importingAttached) return;
    setImportingAttached(true);
    setDataError(null);
    try {
      const response = await fetch(ATTACHED_CSV_PATH);
      if (!response.ok) {
        throw new Error('Could not load the attached CSV file.');
      }
      const csvText = await response.text();
      const parsed = parseDelimitedText(csvText);
      const map = guessColumnMapping(parsed.headers);

      const seenPhones = new Set<string>();
      const seenIdentities = new Set<string>();
      for (const existing of contacts) {
        const keys = makeContactDuplicateKey(
          existing.name,
          existing.company,
          existing.phone,
          existing.product,
        );
        if (keys.phoneKey) seenPhones.add(keys.phoneKey);
        seenIdentities.add(keys.identityKey);
      }

      const toInsert: OemContactInput[] = [];
      let skippedDuplicates = 0;

      for (const row of parsed.rows) {
        const raw: OemContactInput = {
          name: map.name >= 0 ? (row[map.name] ?? '') : '',
          phone: map.phone >= 0 ? (row[map.phone] ?? '') : '',
          company: map.company >= 0 ? (row[map.company] ?? '') : '',
          product: map.product >= 0 ? (row[map.product] ?? '') : '',
          notes: map.notes >= 0 ? (row[map.notes] ?? '') : '',
        };
        const check = validateOemInput(raw);
        if (!check.valid) continue;

        const keys = makeContactDuplicateKey(
          check.sanitized.name,
          check.sanitized.company,
          check.sanitized.phone,
          check.sanitized.product,
        );
        if (
          (keys.phoneKey && seenPhones.has(keys.phoneKey)) ||
          seenIdentities.has(keys.identityKey)
        ) {
          skippedDuplicates++;
          continue;
        }
        if (keys.phoneKey) seenPhones.add(keys.phoneKey);
        seenIdentities.add(keys.identityKey);
        toInsert.push(check.sanitized);
      }

      if (toInsert.length > 0) {
        const result = await bulkCreateOemContacts(uid, toInsert);
        await refreshContacts(uid);
        showNotice(
          skippedDuplicates > 0
            ? `Added ${result.inserted} contacts (${skippedDuplicates} already present).`
            : `Added ${result.inserted} contacts from your uploaded CSV.`,
        );
      } else {
        showNotice('All rows from your uploaded CSV are already in your directory.');
      }

      try {
        window.localStorage.setItem(`${ATTACHED_CSV_FLAG_PREFIX}${uid}`, '1');
      } catch {
        // ignore storage errors
      }
      setShowAttachedImport(false);
    } catch (err) {
      setDataError(getFriendlyErrorMessage(err));
    } finally {
      setImportingAttached(false);
    }
  };

  const handleDismissAttachedImport = () => {
    if (uid) {
      try {
        window.localStorage.setItem(`${ATTACHED_CSV_FLAG_PREFIX}${uid}`, '1');
      } catch {
        // ignore storage errors
      }
    }
    setShowAttachedImport(false);
  };

  const handleLoadMore = async () => {
    if (!uid || !lastDoc || loadingMore) return;
    setLoadingMore(true);
    setDataError(null);
    try {
      const page = await fetchOemContactsPage(uid, lastDoc);
      setContacts((prev) => {
        const seen = new Set(prev.map((c) => c.id));
        const next = [...prev];
        for (const item of page.contacts) {
          if (!seen.has(item.id)) next.push(item);
        }
        return next;
      });
      setLastDoc(page.lastDoc);
      setHasMore(page.hasMore);
    } catch (err) {
      setDataError(getFriendlyErrorMessage(err));
    } finally {
      setLoadingMore(false);
    }
  };

  const handleSignIn = async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to sign in with Google.';
      if (!msg.includes('popup-closed-by-user') && !msg.includes('cancelled-popup-request')) {
        setAuthError(msg);
      }
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setView('directory');
    setSearchQuery('');
    setSearchScope('all');
    setCompanyFilter('');
    setProductFilter('');
  };

  const uniqueCompanies = useMemo(
    () => Array.from(new Set(contacts.map((c) => c.company.trim()).filter(Boolean))).sort(),
    [contacts],
  );

  const productGroups = useMemo(() => buildProductGroups(contacts), [contacts]);
  const uniqueProducts = useMemo(
    () => productGroups.map((g) => g.name),
    [productGroups],
  );

  // Precomputed lowercase/token search index updated only when contacts change
  const searchIndex = useMemo(() => buildSearchIndex(contacts), [contacts]);

  const hasSearchOrFilter = Boolean(
    deferredQuery.trim() || companyFilter || productFilter,
  );
  const hasActiveInput = Boolean(searchQuery.trim() || companyFilter || productFilter);

  const searchMatches = useMemo(() => {
    if (!hasSearchOrFilter) return [];
    const matches = searchIndexedContacts(
      searchIndex,
      deferredQuery,
      searchScope,
      companyFilter,
      productFilter,
    );

    const dir = sortDirection === 'asc' ? 1 : -1;
    return [...matches].sort((a, b) => {
      if (sortField === 'relevance') {
        if (deferredQuery.trim() && b.score !== a.score) {
          return b.score - a.score;
        }
        return a.contact.name.localeCompare(b.contact.name);
      }
      if (sortField === 'createdAt') {
        const aTime = a.contact.createdAt?.toMillis() ?? 0;
        const bTime = b.contact.createdAt?.toMillis() ?? 0;
        return (aTime - bTime) * dir;
      }
      return a.contact[sortField].localeCompare(b.contact[sortField]) * dir;
    });
  }, [
    hasSearchOrFilter,
    searchIndex,
    deferredQuery,
    searchScope,
    companyFilter,
    productFilter,
    sortField,
    sortDirection,
  ]);

  const filteredContacts = useMemo(
    () => searchMatches.map((m) => m.contact),
    [searchMatches],
  );

  const suggestions = useMemo(() => {
    if (!searchFocused || !searchQuery.trim()) return [];
    return getSearchSuggestions(contacts, searchQuery, searchScope, 6);
  }, [contacts, searchFocused, searchQuery, searchScope]);

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDirection(field === 'createdAt' || field === 'relevance' ? 'desc' : 'asc');
    }
  };

  const resetFilters = () => {
    setSearchQuery('');
    setSearchScope('all');
    setCompanyFilter('');
    setProductFilter('');
    setSortField('relevance');
  };

  const handleCreateSingle = async (input: OemContactInput) => {
    if (!uid) return;
    await createOemContact(uid, input);
    await refreshContacts(uid);
    showNotice('OEM contact saved.');
  };

  const handleSaveFromDrawer = async (
    input: OemContactInput,
    editing: OemContact | null,
  ) => {
    if (!uid) return;
    if (editing) {
      const result = await updateOemContact(editing, input);
      if (result.updated) {
        await refreshContacts(uid);
        showNotice(`Updated ${result.sanitized.name}.`);
      }
    } else {
      await createOemContact(uid, input);
      await refreshContacts(uid);
      showNotice('OEM contact saved.');
    }
  };

  const handleBulkUpload = async (
    rows: OemContactInput[],
    onProgress: (completed: number, total: number) => void,
  ) => {
    if (!uid) return { inserted: 0, skippedInvalid: 0 };
    const result = await bulkCreateOemContacts(uid, rows, onProgress);
    await refreshContacts(uid);
    return result;
  };

  const handleDeleteContact = async (contact: OemContact) => {
    setDeletingId(contact.id);
    setDataError(null);
    try {
      await deleteOemContact(contact.id);
      setContacts((prev) => prev.filter((item) => item.id !== contact.id));
      setTotalCount((prev) => Math.max(0, prev - 1));
      showNotice(`Deleted ${contact.name}.`);
    } catch (err) {
      setDataError(getFriendlyErrorMessage(err));
    } finally {
      setDeletingId(null);
    }
  };

  const handleExportCsv = () => {
    const target = hasSearchOrFilter ? filteredContacts : contacts;
    if (target.length === 0) return;
    const csv = buildContactsCsv(target);
    const stamp = new Date().toISOString().slice(0, 10);
    triggerFileDownload(csv, `oembook-${stamp}.csv`);
    showNotice(`Exported ${target.length} ${target.length === 1 ? 'contact' : 'contacts'} to CSV.`);
  };

  const openUploadTab = (tab: 'single' | 'bulk') => {
    setUploadInitialTab(tab);
    setView('upload');
    setMobileMenuOpen(false);
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F8F9FA] dark:bg-[#0B1120] bg-arch-grid ambient-aura flex flex-col items-center justify-center gap-4 p-6 transition-colors duration-200">
        <BrandMark size="lg" animated />
        <div className="text-center space-y-2">
          <p className="font-display text-lg font-bold tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
            OEMBook
          </p>
          <div className="w-40 h-1 bg-[#E2E8F0] dark:bg-[#1E293B] rounded-full overflow-hidden mx-auto">
            <div className="w-1/2 h-full bg-[#1E3A5F] dark:bg-[#3B82F6] rounded-full animate-progress-slide" />
          </div>
          <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">Opening your contact book...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <SignInScreen
        onSignIn={handleSignIn}
        signingIn={signingIn}
        error={authError}
        themeMode={themeMode}
        onThemeChange={handleThemeChange}
      />
    );
  }

  const navItems: { id: WorkspaceView; label: string; icon: typeof Users }[] = [
    { id: 'directory', label: 'Search', icon: Search },
    { id: 'products', label: 'Products', icon: Package },
    { id: 'companies', label: 'Companies', icon: Building2 },
    { id: 'upload', label: 'Upload', icon: FileUp },
  ];

  const viewTitle =
    view === 'directory'
      ? 'Search'
      : view === 'products'
        ? 'Products'
        : view === 'upload'
          ? 'Upload'
          : 'Companies';

  const searchPlaceholder =
    searchScope === 'company'
      ? 'Search by company name...'
      : searchScope === 'product'
        ? 'Search by product...'
        : searchScope === 'name'
          ? 'Search by OEM name...'
          : 'Search by company name, product, or OEM name...';

  const sidebarContent = (
    <div className="h-full flex flex-col bg-white dark:bg-[#111827] border-r border-[#E2E8F0] dark:border-[#1E293B] transition-colors duration-200">
      <div className="h-16 px-6 border-b border-[#E2E8F0] dark:border-[#1E293B] flex items-center justify-between">
        <button
          type="button"
          onClick={() => {
            setView('directory');
            setMobileMenuOpen(false);
          }}
          className="group inline-flex items-center gap-2.5 font-display text-lg font-bold tracking-tight text-[#0F172A] dark:text-[#F8FAFC] whitespace-nowrap shrink-0 cursor-pointer"
        >
          <BrandMark size="md" />
          <span>OEMBook</span>
        </button>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="Close navigation"
          className="lg:hidden p-1.5 text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] rounded-lg cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 px-3 py-5 space-y-1" aria-label="Workspace navigation">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = view === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setView(item.id);
                setMobileMenuOpen(false);
              }}
              className={`w-full flex items-center justify-between px-3 py-2.5 text-sm font-medium rounded-lg transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'bg-[#EEF2F7] dark:bg-[#1E293B] text-[#1E3A5F] dark:text-[#60A5FA]'
                  : 'text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9] hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]/60'
              }`}
            >
              <span className="inline-flex items-center gap-2.5">
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </span>
              {item.id === 'directory' && totalCount > 0 && (
                <span className="text-xs font-mono tabular-nums text-[#64748B] dark:text-[#94A3B8]">
                  {totalCount}
                </span>
              )}
              {item.id === 'products' && productGroups.length > 0 && (
                <span className="text-xs font-mono tabular-nums text-[#64748B] dark:text-[#94A3B8]">
                  {productGroups.length}
                </span>
              )}
              {item.id === 'companies' && uniqueCompanies.length > 0 && (
                <span className="text-xs font-mono tabular-nums text-[#64748B] dark:text-[#94A3B8]">
                  {uniqueCompanies.length}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="p-4 border-t border-[#E2E8F0] dark:border-[#1E293B] space-y-3">
        <div className="flex items-center gap-3 min-w-0">
          {user.photoURL ? (
            <img
              src={user.photoURL}
              alt={user.displayName ?? 'User avatar'}
              referrerPolicy="no-referrer"
              className="w-8 h-8 rounded-full border border-[#E2E8F0] dark:border-[#334155] object-cover shrink-0"
            />
          ) : (
            <div className="w-8 h-8 rounded-full bg-[#EEF2F7] dark:bg-[#1E293B] text-[#1E3A5F] dark:text-[#60A5FA] text-xs font-semibold flex items-center justify-center shrink-0">
              {(user.displayName ?? user.email ?? 'U').slice(0, 1).toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <p className="text-sm font-medium text-[#0F172A] dark:text-[#F8FAFC] truncate">
              {user.displayName || 'Account'}
            </p>
            <p className="text-xs text-[#64748B] dark:text-[#94A3B8] truncate">{user.email}</p>
          </div>
        </div>
        <ThemeToggle mode={themeMode} onChange={handleThemeChange} compact />
        <button
          type="button"
          onClick={handleSignOut}
          className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-sm font-medium text-[#475569] dark:text-[#CBD5E1] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] border border-[#E2E8F0] dark:border-[#334155] hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Sign out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F8F9FA] dark:bg-[#0B1120] text-[#0F172A] dark:text-[#F1F5F9] flex transition-colors duration-200">
      {/* Desktop sidebar */}
      <aside className="hidden lg:block w-[248px] shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile sidebar drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#0F172A]/45 dark:bg-black/60 backdrop-blur-[1px] animate-fade-in"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-[264px] max-w-[85vw] h-full animate-fade-in">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main workspace */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-20 h-16 px-4 sm:px-6 lg:px-8 bg-white/95 dark:bg-[#111827]/95 backdrop-blur-xs border-b border-[#E2E8F0] dark:border-[#1E293B] flex items-center justify-between gap-4 transition-colors duration-200">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden p-2 text-[#475569] dark:text-[#CBD5E1] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] rounded-lg shrink-0 cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-sm text-[#64748B] dark:text-[#94A3B8] truncate whitespace-nowrap">
              <span className="hidden sm:inline">OEMBook</span>
              <span className="hidden sm:inline mx-2 text-[#CBD5E1] dark:text-[#334155]" aria-hidden="true">
                /
              </span>
              <span className="font-medium text-[#0F172A] dark:text-[#F8FAFC]">{viewTitle}</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {view !== 'upload' && (
              <button
                type="button"
                onClick={() => openUploadTab('bulk')}
                className="hidden sm:inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-[#334155] dark:text-[#E2E8F0] bg-white dark:bg-[#1E293B] border border-[#CBD5E1] dark:border-[#334155] hover:bg-[#F8FAFC] dark:hover:bg-[#334155]/70 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FileUp className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Upload CSV</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setEditingContact(null);
                setDrawerOpen(true);
              }}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-white bg-[#1E3A5F] hover:bg-[#162B47] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] rounded-lg transition-all duration-150 active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Add contact</span>
            </button>
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 lg:py-8">
          <div className="w-full max-w-[1200px] mx-auto space-y-6">
            {notice && (
              <div
                role="status"
                className="px-4 py-3 bg-[#F0FDF4] dark:bg-[#052E16]/70 border border-[#BBF7D0] dark:border-[#166534] rounded-lg flex items-center justify-between gap-3 text-sm text-[#14532D] dark:text-[#BBF7D0] animate-fade-up"
              >
                <span className="inline-flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#15803D] dark:text-[#4ADE80] shrink-0" aria-hidden="true" />
                  <span>{notice}</span>
                </span>
                <button
                  type="button"
                  onClick={() => setNotice(null)}
                  aria-label="Dismiss notification"
                  className="p-1 text-[#166534] dark:text-[#86EFAC] hover:bg-[#DCFCE7] dark:hover:bg-[#166534]/40 rounded cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {dataError && (
              <div
                role="alert"
                className="px-4 py-3 bg-[#FEF2F2] dark:bg-[#450A0A]/50 border border-[#FECACA] dark:border-[#7F1D1D] rounded-lg flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-sm text-[#991B1B] dark:text-[#FCA5A5] animate-fade-in"
              >
                <span>{dataError}</span>
                {uid && (
                  <button
                    type="button"
                    onClick={() => void refreshContacts(uid)}
                    className="font-medium underline whitespace-nowrap shrink-0 self-start sm:self-auto cursor-pointer"
                  >
                    Retry
                  </button>
                )}
              </div>
            )}

            {showAttachedImport && !loading && (
              <div className="px-5 py-4 bg-white dark:bg-[#111827] border border-[#1E3A5F]/30 dark:border-[#3B82F6]/40 rounded-xl flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 animate-fade-up">
                <div className="min-w-0">
                  <p className="font-display text-sm font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                    Your uploaded CSV is ready to add
                  </p>
                  <p className="mt-0.5 text-xs text-[#64748B] dark:text-[#94A3B8] truncate">
                    {ATTACHED_CSV_NAME} · 96 OEM entries (phone formatting and NA values cleaned automatically)
                  </p>
                </div>
                <div className="flex items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    disabled={importingAttached}
                    onClick={handleDismissAttachedImport}
                    className="px-3 py-2 text-sm font-medium text-[#475569] dark:text-[#CBD5E1] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Dismiss
                  </button>
                  <button
                    type="button"
                    disabled={importingAttached}
                    onClick={() => void handleImportAttachedCsv()}
                    className="px-4 py-2 text-sm font-medium text-white bg-[#1E3A5F] hover:bg-[#162B47] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] disabled:opacity-60 rounded-lg transition-all duration-150 active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {importingAttached ? 'Adding contacts...' : 'Add 96 contacts'}
                  </button>
                </div>
              </div>
            )}

            {view === 'upload' ? (
              <UploadView
                key={uploadInitialTab}
                existingContacts={contacts}
                companySuggestions={uniqueCompanies}
                productSuggestions={uniqueProducts}
                initialTab={uploadInitialTab}
                onCreateSingle={handleCreateSingle}
                onBulkUpload={handleBulkUpload}
                onGoToDirectory={() => setView('directory')}
              />
            ) : (
              <>
                <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
                  <div>
                    <h1 className="font-display text-2xl font-bold tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
                      {view === 'directory'
                        ? 'Find an OEM'
                        : view === 'products'
                          ? 'All Products'
                          : 'Companies'}
                    </h1>
                    <p className="mt-1 text-sm text-[#64748B] dark:text-[#94A3B8]">
                      {view === 'directory'
                        ? 'Results appear as soon as you search by name, product, company, or phone.'
                        : view === 'products'
                          ? 'Same product names are gathered together across all OEM contacts.'
                          : 'Contacts and products grouped by OEM company name.'}
                    </p>
                  </div>

                  {view === 'directory' && contacts.length > 0 && (
                    <button
                      type="button"
                      onClick={handleExportCsv}
                      className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-[#334155] dark:text-[#E2E8F0] bg-white dark:bg-[#1E293B] border border-[#CBD5E1] dark:border-[#334155] hover:bg-[#F8FAFC] dark:hover:bg-[#334155]/70 rounded-lg transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto cursor-pointer"
                    >
                      <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>{hasSearchOrFilter ? 'Export matches' : 'Export all CSV'}</span>
                    </button>
                  )}
                </div>

                {/* Search-first command bar with instant typeahead suggestions */}
                <div className="bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl p-3 sm:p-4 space-y-3 transition-colors duration-200">
                  <div className="flex flex-col md:flex-row gap-3">
                    <div className="relative flex-1 min-w-0">
                      <Search
                        className="w-4 h-4 text-[#64748B] dark:text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                        aria-hidden="true"
                      />
                      <input
                        ref={searchInputRef}
                        type="search"
                        value={searchQuery}
                        onFocus={() => setSearchFocused(true)}
                        onBlur={() => {
                          window.setTimeout(() => setSearchFocused(false), 120);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Escape') {
                            if (searchQuery) {
                              setSearchQuery('');
                            } else {
                              searchInputRef.current?.blur();
                            }
                            setSearchFocused(false);
                          }
                        }}
                        onChange={(e) => {
                          setSearchQuery(e.target.value);
                          setSortField('relevance');
                        }}
                        placeholder={searchPlaceholder}
                        aria-label="Search OEM contacts by name or product"
                        className="w-full pl-10 pr-20 py-2.5 text-sm text-[#0F172A] dark:text-[#F8FAFC] bg-[#F8FAFC] dark:bg-[#0F172A] border border-[#CBD5E1] dark:border-[#334155] rounded-lg placeholder:text-[#94A3B8] dark:placeholder:text-[#64748B] focus:bg-white dark:focus:bg-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]/20 dark:focus:ring-[#60A5FA]/30 focus:border-[#1E3A5F] dark:focus:border-[#60A5FA] transition-colors"
                      />
                      {searchQuery ? (
                        <button
                          type="button"
                          onClick={() => {
                            setSearchQuery('');
                            setSortField('relevance');
                            searchInputRef.current?.focus();
                          }}
                          aria-label="Clear search"
                          className="p-1 text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] rounded absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      ) : (
                        <kbd className="hidden sm:inline-block absolute right-3 top-1/2 -translate-y-1/2 px-1.5 py-0.5 text-[11px] font-mono text-[#64748B] dark:text-[#94A3B8] bg-white dark:bg-[#1E293B] border border-[#E2E8F0] dark:border-[#334155] rounded pointer-events-none">
                          /
                        </kbd>
                      )}

                      {suggestions.length > 0 && (
                        <ul
                          role="listbox"
                          aria-label="Search suggestions"
                          className="absolute left-0 right-0 top-full mt-1.5 z-30 bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#334155] rounded-lg shadow-md dark:shadow-black/40 divide-y divide-[#F1F5F9] dark:divide-[#1E293B] overflow-hidden animate-pop-in"
                        >
                          {suggestions.map((suggestion) => (
                            <li key={`${suggestion.kind}-${suggestion.value}`}>
                              <button
                                type="button"
                                onMouseDown={(e) => {
                                  e.preventDefault();
                                  setSearchQuery(suggestion.value);
                                  setSearchScope('all');
                                  setSortField('relevance');
                                  setSearchFocused(false);
                                }}
                                className="w-full px-3.5 py-2.5 text-left text-sm flex items-center justify-between gap-3 hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B] transition-colors cursor-pointer"
                              >
                                <span className="text-[#0F172A] dark:text-[#F8FAFC] truncate">{suggestion.value}</span>
                                <span className="text-xs text-[#64748B] dark:text-[#94A3B8] shrink-0">
                                  {suggestion.kind === 'company'
                                    ? 'Company'
                                    : suggestion.kind === 'name'
                                      ? 'OEM Name'
                                      : 'Product'}
                                </span>
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    <div
                      className="inline-flex items-center gap-1 p-1 bg-[#F1F5F9] dark:bg-[#1E293B] rounded-lg self-start md:self-auto shrink-0 overflow-x-auto max-w-full"
                      role="group"
                      aria-label="Search field scope"
                    >
                      {(
                        [
                          { id: 'all', label: 'All' },
                          { id: 'company', label: 'Company' },
                          { id: 'product', label: 'Product' },
                          { id: 'name', label: 'Name' },
                        ] as { id: SearchScope; label: string }[]
                      ).map((option) => (
                        <button
                          key={option.id}
                          type="button"
                          onClick={() => {
                            setSearchScope(option.id);
                            setSortField('relevance');
                          }}
                          className={`px-3 py-1.5 text-xs font-medium rounded-md transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                            searchScope === option.id
                              ? 'bg-white dark:bg-[#0F172A] text-[#0F172A] dark:text-[#F8FAFC] shadow-xs'
                              : 'text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9]'
                          }`}
                        >
                          {option.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {view === 'directory' &&
                    (uniqueCompanies.length > 0 || uniqueProducts.length > 0 || hasActiveInput) && (
                      <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-[#E2E8F0] dark:border-[#1E293B]">
                        {uniqueCompanies.length > 0 && (
                          <select
                            aria-label="Filter by company"
                            value={companyFilter}
                            onChange={(e) => setCompanyFilter(e.target.value)}
                            className="min-w-[160px] flex-1 sm:flex-none px-3 py-2 text-sm text-[#0F172A] dark:text-[#F1F5F9] bg-white dark:bg-[#0F172A] border border-[#CBD5E1] dark:border-[#334155] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]/20 dark:focus:ring-[#60A5FA]/30 focus:border-[#1E3A5F] dark:focus:border-[#60A5FA] transition-colors"
                          >
                            <option value="">All companies</option>
                            {uniqueCompanies.map((company) => (
                              <option key={company} value={company}>
                                {company}
                              </option>
                            ))}
                          </select>
                        )}

                        {productGroups.length > 0 && (
                          <select
                            aria-label="Filter by product"
                            value={productFilter}
                            onChange={(e) => setProductFilter(e.target.value)}
                            className="min-w-[180px] flex-1 sm:flex-none px-3 py-2 text-sm text-[#0F172A] dark:text-[#F1F5F9] bg-white dark:bg-[#0F172A] border border-[#CBD5E1] dark:border-[#334155] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]/20 dark:focus:ring-[#60A5FA]/30 focus:border-[#1E3A5F] dark:focus:border-[#60A5FA] transition-colors"
                          >
                            <option value="">All products ({productGroups.length})</option>
                            {productGroups.map((group) => (
                              <option key={group.name} value={group.name}>
                                {group.name} ({group.contacts.length})
                              </option>
                            ))}
                          </select>
                        )}

                        {hasActiveInput && (
                          <button
                            type="button"
                            onClick={resetFilters}
                            className="px-3 py-2 text-sm font-medium text-[#475569] dark:text-[#CBD5E1] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            Reset
                          </button>
                        )}
                      </div>
                    )}
                </div>

                {/* Directory home view */}
                {view === 'directory' ? (
                  loading ? (
                    <div className="bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl px-6 py-12 flex flex-col items-center gap-3 text-sm text-[#64748B] dark:text-[#94A3B8] animate-fade-in">
                      <BrandMark size="md" animated />
                      <div className="w-36 h-1 bg-[#E2E8F0] dark:bg-[#1E293B] rounded-full overflow-hidden">
                        <div className="w-1/2 h-full bg-[#1E3A5F] dark:bg-[#3B82F6] rounded-full animate-progress-slide" />
                      </div>
                      <span>Loading your search index...</span>
                    </div>
                  ) : contacts.length === 0 ? (
                    <div className="bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl px-6 py-16 text-center bg-arch-grid ambient-aura animate-view-in">
                      <Users className="w-9 h-9 mx-auto text-[#94A3B8] dark:text-[#64748B]" aria-hidden="true" />
                      <h2 className="mt-4 font-display text-lg font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                        Your OEM directory is empty
                      </h2>
                      <p className="mt-2 text-sm text-[#64748B] dark:text-[#94A3B8] max-w-md mx-auto">
                        Add your first OEM contact manually or upload a CSV file with name, phone
                        number, company name, and product sold.
                      </p>
                      <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-3">
                        <button
                          type="button"
                          onClick={() => openUploadTab('bulk')}
                          className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#1E3A5F] hover:bg-[#162B47] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] rounded-lg transition-all duration-150 active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <FileUp className="w-4 h-4 shrink-0" aria-hidden="true" />
                          <span>Upload CSV file</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingContact(null);
                            setDrawerOpen(true);
                          }}
                          className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-[#334155] dark:text-[#E2E8F0] bg-white dark:bg-[#1E293B] border border-[#CBD5E1] dark:border-[#334155] hover:bg-[#F8FAFC] dark:hover:bg-[#334155]/70 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
                          <span>Add first contact</span>
                        </button>
                      </div>
                    </div>
                  ) : !hasSearchOrFilter ? (
                    <div className="space-y-6 animate-view-in">
                      {/* Flat summary counts (no rows dumped) */}
                      <div className="bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl grid grid-cols-3 divide-x divide-[#E2E8F0] dark:divide-[#1E293B] transition-colors duration-200">
                        <div className="px-4 sm:px-6 py-4">
                          <p className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">Indexed contacts</p>
                          <p className="mt-1 font-display text-xl sm:text-2xl font-bold font-mono tabular-nums text-[#0F172A] dark:text-[#F8FAFC]">
                            <AnimatedCounter value={totalCount} />
                          </p>
                        </div>
                        <div className="px-4 sm:px-6 py-4">
                          <p className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">Companies</p>
                          <p className="mt-1 font-display text-xl sm:text-2xl font-bold font-mono tabular-nums text-[#0F172A] dark:text-[#F8FAFC]">
                            <AnimatedCounter value={uniqueCompanies.length} />
                          </p>
                        </div>
                        <div className="px-4 sm:px-6 py-4">
                          <p className="text-xs font-medium text-[#64748B] dark:text-[#94A3B8]">Products</p>
                          <p className="mt-1 font-display text-xl sm:text-2xl font-bold font-mono tabular-nums text-[#0F172A] dark:text-[#F8FAFC]">
                            <AnimatedCounter value={uniqueProducts.length} />
                          </p>
                        </div>
                      </div>

                      <ProductDistributionChart
                        groups={productGroups}
                        onSelectProduct={(name) => {
                          setProductFilter(name);
                          setCompanyFilter('');
                        }}
                        onBrowseAll={() => setView('products')}
                      />

                      <div className="bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl px-6 py-12 bg-arch-grid ambient-aura animate-fade-up transition-colors duration-200">
                        <div className="max-w-xl mx-auto text-center">
                          <Search className="w-7 h-7 mx-auto text-[#94A3B8] dark:text-[#64748B]" aria-hidden="true" />
                          <h2 className="mt-3 font-display text-base font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                            Ready to search
                          </h2>
                          <p className="mt-1.5 text-sm text-[#64748B] dark:text-[#94A3B8]">
                            Type an OEM name, a product they sell, a company, or a phone number
                            above. Multi-word queries and minor typos are handled automatically.
                          </p>
                          {hasMore && (
                            <div className="mt-5">
                              <button
                                type="button"
                                onClick={() => void handleLoadMore()}
                                disabled={loadingMore}
                                className="px-4 py-2 text-sm font-medium text-[#1E3A5F] dark:text-[#60A5FA] bg-white dark:bg-[#1E293B] border border-[#CBD5E1] dark:border-[#334155] hover:bg-[#F8FAFC] dark:hover:bg-[#334155]/70 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                {loadingMore
                                  ? 'Loading more contacts...'
                                  : `Load more contacts (${contacts.length} of ${totalCount} indexed)`}
                              </button>
                            </div>
                          )}
                        </div>

                        {(productGroups.length > 0 || uniqueCompanies.length > 0) && (
                          <div className="mt-8 pt-6 border-t border-[#E2E8F0] dark:border-[#1E293B] grid grid-cols-1 md:grid-cols-2 gap-6 max-w-3xl mx-auto">
                            {productGroups.length > 0 && (
                              <div>
                                <div className="flex items-center justify-between gap-2">
                                  <p className="text-xs font-semibold text-[#475569] dark:text-[#CBD5E1]">
                                    All products
                                  </p>
                                  <button
                                    type="button"
                                    onClick={() => setView('products')}
                                    className="text-xs font-medium text-[#1E3A5F] dark:text-[#60A5FA] hover:underline cursor-pointer"
                                  >
                                    Browse grouped
                                  </button>
                                </div>
                                <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-2 text-sm">
                                  {productGroups.slice(0, 10).map((group) => (
                                    <button
                                      key={group.name}
                                      type="button"
                                      onClick={() => {
                                        setProductFilter(group.name);
                                        setCompanyFilter('');
                                      }}
                                      className="text-[#1E3A5F] dark:text-[#60A5FA] hover:underline cursor-pointer text-left"
                                    >
                                      {group.name}{' '}
                                      <span className="text-xs font-mono tabular-nums text-[#64748B] dark:text-[#94A3B8]">
                                        ({group.contacts.length})
                                      </span>
                                    </button>
                                  ))}
                                </div>
                              </div>
                            )}

                            {uniqueCompanies.length > 0 && (
                              <div>
                                <p className="text-xs font-semibold text-[#475569] dark:text-[#CBD5E1]">
                                  Quick company filter
                                </p>
                                <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-2 text-sm">
                                  {uniqueCompanies.slice(0, 8).map((company) => (
                                    <button
                                      key={company}
                                      type="button"
                                      onClick={() => {
                                        setCompanyFilter(company);
                                        setProductFilter('');
                                      }}
                                      className="text-[#1E3A5F] dark:text-[#60A5FA] hover:underline cursor-pointer text-left"
                                    >
                                      {company}
                                    </button>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  ) : filteredContacts.length === 0 ? (
                    <div className="bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl px-6 py-12 text-center animate-fade-up">
                      <p className="font-display text-base font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                        No matching contacts found
                      </p>
                      <p className="mt-1.5 text-sm text-[#64748B] dark:text-[#94A3B8]">
                        Try another OEM name or product, switch search scope to All fields, or reset
                        your filters.
                      </p>
                      <div className="mt-4 flex items-center justify-center gap-3">
                        {searchScope !== 'all' && (
                          <button
                            type="button"
                            onClick={() => setSearchScope('all')}
                            className="px-4 py-2 text-sm font-medium text-white bg-[#1E3A5F] hover:bg-[#162B47] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] rounded-lg transition-all duration-150 active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            Search all fields
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={resetFilters}
                          className="px-4 py-2 text-sm font-medium text-[#334155] dark:text-[#E2E8F0] border border-[#CBD5E1] dark:border-[#334155] hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          Clear search
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs text-[#64748B] dark:text-[#94A3B8]">
                        <span>
                          Found{' '}
                          <span className="font-mono tabular-nums text-[#0F172A] dark:text-[#F8FAFC]">
                            {filteredContacts.length}
                          </span>{' '}
                          {filteredContacts.length === 1 ? 'match' : 'matches'}
                          {deferredQuery.trim() && (
                            <>
                              {' '}
                              for <span className="font-medium text-[#0F172A] dark:text-[#F8FAFC]">“{deferredQuery.trim()}”</span>
                            </>
                          )}
                          {sortField === 'relevance' && deferredQuery.trim() && (
                            <> · Sorted by best match</>
                          )}
                        </span>
                        {sortField !== 'relevance' && deferredQuery.trim() && (
                          <button
                            type="button"
                            onClick={() => setSortField('relevance')}
                            className="text-[#1E3A5F] dark:text-[#60A5FA] hover:underline self-start sm:self-auto cursor-pointer"
                          >
                            Sort by best match
                          </button>
                        )}
                      </div>

                      <DirectoryTable
                        contacts={filteredContacts}
                        highlightQuery={deferredQuery}
                        sortField={sortField}
                        sortDirection={sortDirection}
                        onSort={handleSort}
                        onEdit={(contact) => {
                          setEditingContact(contact);
                          setDrawerOpen(true);
                        }}
                        onDelete={handleDeleteContact}
                        deletingId={deletingId}
                      />

                      {hasMore && (
                        <div className="flex items-center justify-between gap-3 text-xs text-[#64748B] dark:text-[#94A3B8]">
                          <span>
                            Searched{' '}
                            <span className="font-mono tabular-nums text-[#0F172A] dark:text-[#F8FAFC]">
                              {contacts.length}
                            </span>{' '}
                            of{' '}
                            <span className="font-mono tabular-nums text-[#0F172A] dark:text-[#F8FAFC]">
                              {totalCount}
                            </span>{' '}
                            loaded contacts.
                          </span>
                          <button
                            type="button"
                            onClick={() => void handleLoadMore()}
                            disabled={loadingMore}
                            className="px-4 py-2 text-sm font-medium text-[#1E3A5F] dark:text-[#60A5FA] bg-white dark:bg-[#1E293B] border border-[#CBD5E1] dark:border-[#334155] hover:bg-[#F8FAFC] dark:hover:bg-[#334155]/70 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            {loadingMore ? 'Loading more...' : 'Search more contacts'}
                          </button>
                        </div>
                      )}
                    </>
                  )
                ) : view === 'products' ? (
                  <ProductsView
                    contacts={contacts}
                    searchQuery={deferredQuery}
                    searchScope={searchScope}
                    onEdit={(contact) => {
                      setEditingContact(contact);
                      setDrawerOpen(true);
                    }}
                    onFilterByProduct={(productName) => {
                      setProductFilter(productName);
                      setCompanyFilter('');
                      setSearchQuery('');
                      setSearchScope('all');
                      setView('directory');
                    }}
                  />
                ) : (
                  <CompaniesView
                    contacts={contacts}
                    searchQuery={deferredQuery}
                    searchScope={searchScope}
                    onEdit={(contact) => {
                      setEditingContact(contact);
                      setDrawerOpen(true);
                    }}
                    onFilterByCompany={(company) => {
                      setCompanyFilter(company);
                      setProductFilter('');
                      setSearchQuery('');
                      setSearchScope('all');
                      setView('directory');
                    }}
                  />
                )}
              </>
            )}
          </div>
        </main>
      </div>

      <ContactDrawer
        open={drawerOpen}
        editingContact={editingContact}
        companySuggestions={uniqueCompanies}
        productSuggestions={uniqueProducts}
        onClose={() => setDrawerOpen(false)}
        onSave={handleSaveFromDrawer}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <WorkspaceApp />
    </ErrorBoundary>
  );
}
