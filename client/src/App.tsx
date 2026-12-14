import { useCallback, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { AuthGate } from './AuthGate';
import { ScrambleTitle } from './ScrambleTitle';
import { useAuth } from './auth';
import { useSwipe } from './useSwipe';
import {
  ALL_ITEM_IDS,
  CHAPTER_TROPHIES,
  COLLECTIBLES_BY_CHAPTER,
  MAIN_CHAPTERS,
  mainChapterOf,
  shortChapterLabel,
  subMissionsOf,
  DLCS,
  DLC_ITEM_IDS,
  CHAPTERS,
  COLLECTIBLES,
  KIND_META,
  PLATINUM,
  TROPHIES,
  type Chapter,
  type Collectible,
  type Kind,
} from './data';
import { syncAvailable } from './api';
import { useProgress, type SyncStatus } from './useProgress';

const TABS = ['chapters', 'collectibles', 'trophies', 'dlc', 'about'] as const;
type Tab = (typeof TABS)[number];

const STATUS_LABEL: Record<SyncStatus, string> = {
  local: 'Local only',
  loading: 'Syncing…',
  synced: 'Synced',
  saving: 'Saving…',
  error: 'Offline — saved locally',
};

// Icons: `.f` shapes fill when the tab is active, `.cut` details turn into cut-outs on the filled shape.
const TAB_META: Record<(typeof TABS)[number], { label: string; icon: ReactNode }> = {
  chapters: {
    label: 'Chapters',
    icon: (
      <>
        <path className="f" d="M5 4.5A1.5 1.5 0 0 1 6.5 3H19v15H6.5A1.5 1.5 0 0 0 5 19.5z" />
        <path d="M5 19.5A1.5 1.5 0 0 0 6.5 21H19v-3" />
        <path className="cut" d="M9 7.5h6M9 11h6" />
      </>
    ),
  },
  collectibles: { label: 'Items', icon: <path className="f" d="m12 3 2.9 6 6.6.9-4.8 4.6 1.2 6.5-5.9-3.2L6.1 21l1.2-6.5L2.5 9.9 9.1 9z" /> },
  trophies: {
    label: 'Trophies',
    icon: (
      <>
        <path className="f" d="M8 4h8v5a4 4 0 0 1-8 0z" />
        <path d="M8 6H4v2a3 3 0 0 0 3 3M16 6h4v2a3 3 0 0 1-3 3M12 13v4M8 20h8" />
      </>
    ),
  },
  dlc: {
    label: 'DLC',
    icon: (
      <>
        <path className="f" d="m12 3-9 4.5v9L12 21l9-4.5v-9z" />
        <path className="cut" d="M3 7.5l9 4.5 9-4.5M12 12v9" />
      </>
    ),
  },
  about: {
    label: 'About',
    icon: (
      <>
        <circle className="f" cx="12" cy="12" r="9" />
        <path className="cut" d="M12 11v5M12 8h.01" />
      </>
    ),
  },
};

const PAGE_TITLE: Record<(typeof TABS)[number], string> = {
  chapters: 'Chapters',
  collectibles: 'Collectibles',
  trophies: 'Trophies',
  dlc: 'DLC',
  about: 'About',
};

const overrideId = (chapterId: string) => `ov-${chapterId}`;

/** Positions a single highlight line under the active menu button; the CSS transition makes it glide between tabs. */
const useNavIndicator = (activeTab: Tab) => {
  const nav = useRef<HTMLElement>(null);
  const firstRun = useRef(true);
  useLayoutEffect(() => {
    const element = nav.current;
    if (!element) return;
    const place = () => {
      const active = element.querySelector<HTMLElement>('button.active');
      if (!active) return;
      element.style.setProperty('--ind-x', `${active.offsetLeft + active.offsetWidth * 0.18}px`);
      element.style.setProperty('--ind-w', `${active.offsetWidth * 0.64}px`);
    };
    place();
    // Pop the icon of the newly active tab (not on first load); the class is removed once the animation ends.
    const active = element.querySelector<HTMLElement>('button.active');
    if (active && !firstRun.current) {
      active.classList.remove('pop');
      void active.offsetWidth;
      active.classList.add('pop');
      active.addEventListener('animationend', () => active.classList.remove('pop'), { once: true });
    }
    firstRun.current = false;
    // Enable the transition only after the first placement so the line doesn't slide in from the left on load.
    const frame = requestAnimationFrame(() => element.setAttribute('data-ready', ''));
    window.addEventListener('resize', place);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', place);
    };
  }, [activeTab]);
  return nav;
};

const BACKUP_APP = '007-first-light-tracker';
const KNOWN_IDS: ReadonlySet<string> = new Set([
  ...ALL_ITEM_IDS,
  ...DLC_ITEM_IDS,
  ...CHAPTERS.map((c) => overrideId(c.id)),
]);

/** Parses and validates a backup file; unknown ids are dropped. Throws a user-readable Error. */
const parseBackup = (text: string): string[] => {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('Not a valid backup file.');
  }
  const { app, checked } = (data ?? {}) as { app?: unknown; checked?: unknown };
  if (app !== BACKUP_APP || !Array.isArray(checked)) throw new Error('This is not a Bond Ledger backup.');
  return checked.filter((id): id is string => typeof id === 'string' && KNOWN_IDS.has(id));
};

const DataTools = ({ checked, onReplace }: { checked: ReadonlySet<string>; onReplace: (ids: readonly string[]) => void }) => {
  const fileInput = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const report = (text: string, error = false) => setMessage({ text, error });

  const backup = () => {
    const payload = { app: BACKUP_APP, version: 1, exportedAt: new Date().toISOString(), checked: [...checked] };
    const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }));
    const link = Object.assign(document.createElement('a'), {
      href: url,
      download: `bond-ledger-backup-${new Date().toISOString().slice(0, 10)}.json`,
    });
    link.click();
    URL.revokeObjectURL(url);
    report(`Backup saved (${checked.size} ticks).`);
  };

  const restore = async (file: File | undefined) => {
    if (!file) return;
    try {
      const ids = parseBackup(await file.text());
      onReplace(ids);
      report(`Restored ${ids.length} ticks.`);
    } catch (error) {
      report(error instanceof Error ? error.message : 'Restore failed.', true);
    } finally {
      if (fileInput.current) fileInput.current.value = '';
    }
  };

  const reset = () => {
    onReplace([]);
    setConfirmReset(false);
    report('Progress reset.');
  };

  return (
    <section className="card">
      <h2>Backup and reset</h2>
      <p>Save your progress to a file, restore it later, or start over. Restore and reset replace all current progress.</p>
      <div className="data-actions">
        <button type="button" onClick={backup}>Backup</button>
        <button type="button" onClick={() => fileInput.current?.click()}>Restore</button>
        {confirmReset ? (
          <>
            <button type="button" className="danger" onClick={reset}>Confirm reset</button>
            <button type="button" onClick={() => setConfirmReset(false)}>Cancel</button>
          </>
        ) : (
          <button type="button" className="danger" onClick={() => setConfirmReset(true)}>Reset</button>
        )}
      </div>
      <input ref={fileInput} type="file" accept="application/json,.json" hidden onChange={(e) => void restore(e.target.files?.[0])} />
      {message && (
        <p className={message.error ? 'data-msg error' : 'data-msg'} role="status">
          {message.text}
        </p>
      )}
    </section>
  );
};


const SYNC_KEY_PATTERN = /^[A-Za-z0-9-]{16,64}$/;

const greeting = (): string => {
  const hour = new Date().getHours();
  const part = hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening';
  return `Good ${part}, 007.`;
};

const percent = (done: number, total: number) => (total === 0 ? 0 : Math.round((done / total) * 100));

const Bar = ({ done, total }: { done: number; total: number }) => (
  <div className="bar" role="progressbar" aria-valuenow={done} aria-valuemax={total}>
    <div style={{ width: `${percent(done, total)}%` }} />
  </div>
);

interface RowProps {
  id: string;
  checked: boolean;
  onToggle: (id: string) => void;
  title: string;
  meta?: string;
  hint?: string;
  tag?: string;
  /** Rendered after the title, outside its label, so it never toggles the checkbox. */
  badge?: ReactNode;
  disabled?: boolean;
}

const Row = ({ id, checked, onToggle, title, meta, hint, tag, badge, disabled = false }: RowProps) => {
  const inputId = useId();
  return (
    <div className={`row${checked ? ' done' : ''}${disabled ? ' locked' : ''}`}>
      <input id={inputId} type="checkbox" checked={checked} disabled={disabled} onChange={() => onToggle(id)} />
      <span className="row-body">
        <span className="row-head">
          <label htmlFor={inputId} className="row-title">
            {title}
            {tag && <em className="tag">{tag}</em>}
          </label>
          {badge}
        </span>
        {meta && <span className="row-meta">{meta}</span>}
        {hint && <span className="row-hint">{hint}</span>}
      </span>
    </div>
  );
};

const About = ({
  user,
  status,
  onSignIn,
  onSignOut,
  totals,
  checked,
  onReplace,
}: {
  checked: ReadonlySet<string>;
  onReplace: (ids: readonly string[]) => void;
  user: { name: string; email: string } | null;
  status: SyncStatus;
  onSignIn: () => void;
  onSignOut: () => void;
  totals: { chapters: number; collectibles: number; trophies: number };
}) => (
  <div className="about">
    <section className="card">
      <h2>Bond Ledger</h2>
      <p>
        An unofficial completion checklist for 007 First Light: the Prologue and {totals.chapters - 1} chapters, {totals.collectibles}{' '}
        collectibles and {totals.trophies} trophies, plus the Platinum.
      </p>
    </section>
    <section className="card">
      <h2>How it works</h2>
      <ul>
        <li>Chapters open in order. Finish one to open the next, or use Unlock early. Lock closes an early-unlocked chapter again.</li>
        <li>Ticking a chapter also ticks its sub-missions and the story trophies it earns. Unticking clears them. Collectibles are never ticked for you.</li>
        <li>Tap a chapter card to expand it. Swipe left or right to change page.</li>
        <li>Mark unlocked / Clear unlocked on the Items page only affects chapters you have opened.</li>
      </ul>
    </section>
    <section className="card">
      <h2>Account and sync</h2>
      <p>
        {user ? (
          <>
            Signed in as <strong>{user.name}</strong> · {user.email}
          </>
        ) : (
          'Not signed in. Progress syncs with your sync key.'
        )}
      </p>
      <p>Status: {STATUS_LABEL[status]}</p>
      <button type="button" onClick={user ? onSignOut : onSignIn}>
        {user ? 'Sign out' : 'Sign in'}
      </button>
    </section>
    <DataTools checked={checked} onReplace={onReplace} />
    <section className="card">
      <h2>Data and credits</h2>
      <p>
        Chapter order, collectible locations and trophy lists are compiled from public walkthroughs and guides. They may
        contain mistakes. Fan-made; not affiliated with or endorsed by IO Interactive.
      </p>
    </section>
    <section className="card">
      <h2>More guides</h2>
      <div className="siblings">
        {SIBLING_GUIDES.map((g) => (
          <a key={g.href} className="sibling" href={g.href} target="_blank" rel="noopener noreferrer">
            <img src={g.logo} alt="" width="44" height="44" />
            <span>
              <strong>{g.name}</strong>
              <small>{g.game}</small>
            </span>
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path d="M7 17 17 7M9 7h8v8" />
            </svg>
          </a>
        ))}
      </div>
    </section>
    <p className="credit">
      Designed &amp; cared by <strong>Basil Melepat</strong>
    </p>
    <p className="version-line">
      v{__APP_VERSION__} · build {__APP_BUILD__}
    </p>
  </div>
);

const SIBLING_GUIDES = [
  { name: 'Frontier Ledger', game: 'Red Dead Redemption 2', href: 'https://rdr2-fullguide.vercel.app/', logo: '/guide-rdr2.png' },
  { name: 'Leonida Ledger', game: 'Grand Theft Auto VI', href: 'https://gta6-fullguide.vercel.app/', logo: '/guide-gta6.svg' },
] as const;

const LockIcon = () => (
  <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
    <rect x="5" y="11" width="14" height="10" />
    <path d="M8 11V7a4 4 0 0 1 8 0v4" />
  </svg>
);

type Suggestion = { label: string; hint: string };
const MAX_SUGGESTIONS = 8;

const HideDone = ({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) => (
  <label className="hide">
    <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    <span>Hide done</span>
  </label>
);

const Search = ({
  value,
  onChange,
  hideDone,
  onHideDone,
  showHide,
  suggestions,
}: {
  value: string;
  onChange: (v: string) => void;
  hideDone: boolean;
  onHideDone: (v: boolean) => void;
  /** False on pages that show the chip in their own toolbar instead. */
  showHide: boolean;
  suggestions: readonly Suggestion[];
}) => {
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const term = value.trim().toLowerCase();
  const options = useMemo(
    () =>
      term === ''
        ? []
        : suggestions
            .filter((s) => s.label.toLowerCase().includes(term) && s.label.toLowerCase() !== term)
            .slice(0, MAX_SUGGESTIONS),
    [suggestions, term],
  );
  const expanded = open && options.length > 0;

  const choose = (option: Suggestion) => {
    onChange(option.label);
    setOpen(false);
    setActive(-1);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (options.length === 0) return;
      event.preventDefault();
      setOpen(true);
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setActive((i) => (i + step + options.length) % options.length);
    } else if (event.key === 'Enter' && expanded && active >= 0) {
      event.preventDefault();
      choose(options[active]);
    } else if (event.key === 'Escape') {
      setOpen(false);
      setActive(-1);
    }
  };

  return (
    <div className="search">
      <div className="combo">
        <svg className="combo-icon" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <circle cx="11" cy="11" r="6.5" />
          <path d="m16 16 4.5 4.5" />
        </svg>
        <input
          type="search"
          role="combobox"
          aria-expanded={expanded}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={expanded && active >= 0 ? `${listId}-${active}` : undefined}
          autoComplete="off"
          placeholder="Search…"
          value={value}
          onChange={(e) => {
            onChange(e.target.value);
            setOpen(true);
            setActive(-1);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={onKeyDown}
          aria-label="Search checklist"
        />
        {value !== '' && (
          <button
            type="button"
            className="combo-clear"
            aria-label="Clear search"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              onChange('');
              setActive(-1);
            }}
          >
            ×
          </button>
        )}
        {expanded && (
          <ul id={listId} role="listbox" className="combo-list">
            {options.map((option, index) => (
              <li
                key={option.label}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={index === active}
                className={index === active ? 'active' : undefined}
                onMouseDown={(e) => {
                  e.preventDefault();
                  choose(option);
                }}
              >
                <span>{option.label}</span>
                <small>{option.hint}</small>
              </li>
            ))}
          </ul>
        )}
      </div>
      {showHide && <HideDone checked={hideDone} onChange={onHideDone} />}
    </div>
  );
};

const matches = (query: string, ...fields: string[]) =>
  query === '' || fields.some((f) => f.toLowerCase().includes(query));

export const App = () => {
  const auth = useAuth();
  const { checked, toggle, setMany, replaceAll, status, syncKey, adoptSyncKey } = useProgress(auth.token, auth.signOut);
  const [tab, setTab] = useState<Tab>('chapters');
  const navRef = useNavIndicator(tab);
  // Every page opens at the top instead of keeping the previous page's scroll position.
  useLayoutEffect(() => {
    window.scrollTo(0, 0);
  }, [tab]);
  const swipeTab = useCallback((direction: 1 | -1) => {
    setTab((current) => TABS[Math.min(TABS.length - 1, Math.max(0, TABS.indexOf(current) + direction))]);
  }, []);
  const swipe = useSwipe(swipeTab);
  const [query, setQuery] = useState('');
  const [hideDone, setHideDone] = useState(false);
  const [kind, setKind] = useState<Kind | 'all'>('all');
  const [showSync, setShowSync] = useState(false);
  const [keyInput, setKeyInput] = useState('');
  const [keyError, setKeyError] = useState('');
  // Starts with the current (first incomplete) chapter expanded.
  const [expanded, setExpanded] = useState<ReadonlySet<number>>(() => {
    const current = MAIN_CHAPTERS.find((chapter) => !checked.has(chapter.id));
    return new Set(current ? [current.number] : []);
  });
  const [dlcOpen, setDlcOpen] = useState<ReadonlySet<string>>(
    () => new Set(DLCS.filter((d) => d.status === 'released').map((d) => d.id)),
  );
  const toggleDlc = (id: string) =>
    setDlcOpen((previous) => {
      const next = new Set(previous);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  const toggleExpanded = (number: number) =>
    setExpanded((previous) => {
      const next = new Set(previous);
      if (!next.delete(number)) next.add(number);
      return next;
    });

  const suggestions = useMemo<Suggestion[]>(() => {
    const unique = new Map<string, Suggestion>();
    const add = (label: string, hint: string) => unique.has(label) || unique.set(label, { label, hint });
    CHAPTERS.forEach((c) => add(c.name, mainChapterOf(c.number).label ?? 'Chapter'));
    COLLECTIBLES.forEach((c) => add(c.name, shortChapterLabel(c.chapter)));
    TROPHIES.forEach((t) => add(t.name, 'Trophy'));
    DLCS.forEach((d) => d.items.forEach((item) => add(item.name, 'DLC')));
    return [...unique.values()];
  }, []);

  const q = query.trim().toLowerCase();
  const visible = (id: string) => !(hideDone && checked.has(id));

  const stats = useMemo(() => {
    const count = (ids: readonly string[]) => ids.filter((id) => checked.has(id)).length;
    const byKind = (Object.keys(KIND_META) as Kind[]).map((k) => {
      const ids = COLLECTIBLES.filter((c) => c.kind === k).map((c) => c.id);
      return { kind: k, done: count(ids), total: ids.length };
    });
    return {
      overall: count(ALL_ITEM_IDS),
      chapters: count(CHAPTERS.map((c) => c.id)),
      collectibles: count(COLLECTIBLES.map((c) => c.id)),
      trophies: count(TROPHIES.map((t) => t.id)),
      byKind,
    };
  }, [checked]);

  const dlcDone = useMemo(() => DLC_ITEM_IDS.filter((id) => checked.has(id)).length, [checked]);
  const PROGRESS: Record<Tab, { done: number; total: number }> = {
    chapters: { done: stats.chapters, total: CHAPTERS.length },
    collectibles: { done: stats.collectibles, total: COLLECTIBLES.length },
    trophies: { done: stats.trophies, total: TROPHIES.length },
    dlc: { done: dlcDone, total: DLC_ITEM_IDS.length },
    about: { done: stats.overall, total: ALL_ITEM_IDS.length },
  };
  const pageProgress = PROGRESS[tab];

  const platinumReady = stats.trophies === TROPHIES.length;

  // Same rule as the GTA 6 tracker: a chapter is passed when ticked, or when the next chapter was force-opened
  // ("Unlock early" stores ov-<id>). Every chapter after the first un-passed one (the blocker) is locked.
  const locks = useMemo(() => {
    const result = new Map<string, Chapter>();
    let blocker: Chapter | null = null;
    MAIN_CHAPTERS.forEach((chapter, index) => {
      if (blocker) result.set(chapter.id, blocker);
      const next = MAIN_CHAPTERS[index + 1];
      const passed = checked.has(chapter.id) || (next !== undefined && checked.has(overrideId(next.id)));
      if (!blocker && !passed) blocker = chapter;
    });
    return result;
  }, [checked]);

  const unlocked = useMemo(
    () =>
      new Set(
        CHAPTERS.filter((mission) => !locks.has(mainChapterOf(mission.number).id)).map((mission) => mission.number),
      ),
    [locks],
  );

  // Opens every chapter from the one after the blocker up to the chosen chapter.
  // Early-unlocked chapters (ov flag set, previous chapter not ticked) can be locked again; later overrides are cleared too.
  const canRelock = (chapter: Chapter) => {
    const index = MAIN_CHAPTERS.findIndex((c) => c.id === chapter.id);
    return index > 0 && checked.has(overrideId(chapter.id)) && !checked.has(MAIN_CHAPTERS[index - 1].id);
  };

  const relock = (chapter: Chapter) => {
    const from = MAIN_CHAPTERS.findIndex((c) => c.id === chapter.id);
    setMany(MAIN_CHAPTERS.slice(from).map((c) => overrideId(c.id)), false);
  };

    const unlockEarly = (chapter: Chapter) => {
    const blocker = locks.get(chapter.id);
    if (!blocker) return;
    const from = MAIN_CHAPTERS.findIndex((c) => c.id === blocker.id) + 1;
    const to = MAIN_CHAPTERS.findIndex((c) => c.id === chapter.id);
    setMany(MAIN_CHAPTERS.slice(from, to + 1).map((c) => overrideId(c.id)), true);
  };

  const openKindIds = (target: Kind) =>
    COLLECTIBLES.filter((c) => c.kind === target && unlocked.has(c.chapter)).map((c) => c.id);
  const allOpenDone = (target: Kind) => openKindIds(target).every((id) => checked.has(id));

  const applyKey = () => {
    const key = keyInput.trim();
    if (!SYNC_KEY_PATTERN.test(key)) {
      setKeyError('Key must be 16–64 chars: letters, digits, hyphens.');
      return;
    }
    setKeyError('');
    adoptSyncKey(key);
    setShowSync(false);
    setKeyInput('');
  };

  // Ticking a mission also ticks its sub-missions and the story trophies those missions earn. Collectibles are never touched.
  const toggleMission = (mission: Chapter) => {
    const group = [mission, ...subMissionsOf(mission)];
    setMany(
      group.flatMap((m) => [m.id, ...(CHAPTER_TROPHIES[m.number] ?? [])]),
      !checked.has(mission.id),
    );
  };

  const collectibleRows = (items: readonly Collectible[]): ReactNode =>
    items
      .filter((c) => visible(c.id) && matches(q, c.name, c.hint, c.checkpoint, KIND_META[c.kind].label))
      .map((c) => (
        <Row
          key={c.id}
          id={c.id}
          checked={checked.has(c.id)}
          onToggle={toggle}
          disabled={!unlocked.has(c.chapter)}
          title={c.name}
          tag={KIND_META[c.kind].label.split(' ')[0]}
          meta={`${shortChapterLabel(c.chapter)} · ${c.checkpoint}`}
          hint={c.hint}
        />
      ));

  return (
    <>
    <div className="app" {...swipe}>
      <header>
        <p className="eyebrow">Bond Ledger · 007 First Light</p>
        <p className="greet">
          <strong>Moneypenny:</strong> {greeting()}
        </p>
        <div className="title-row">
          <ScrambleTitle key={tab} text={PAGE_TITLE[tab]} />
          <button className={`sync ${status}`} onClick={() => setShowSync((s) => !s)} type="button">
            {STATUS_LABEL[status]}
          </button>
        </div>
        <Bar done={pageProgress.done} total={pageProgress.total} />
        <p className="sub">
          {pageProgress.done}/{pageProgress.total} {tab === 'about' ? 'overall' : 'complete'} ·{' '}
          {percent(pageProgress.done, pageProgress.total)}%
        </p>
        {showSync && (
          <div className="panel">
            <p>
              {syncAvailable
                ? 'Sync key — enter it on another device to share progress.'
                : 'Server sync disabled (VITE_API_URL not set).'}
            </p>
            <code>{syncKey}</code>
            <div className="inline">
              <input
                value={keyInput}
                onChange={(e) => setKeyInput(e.target.value)}
                placeholder="Paste a sync key"
                aria-label="Sync key"
              />
              <button type="button" onClick={applyKey}>
                Use key
              </button>
            </div>
            {keyError && <p className="error">{keyError}</p>}
          </div>
        )}
      </header>


      <main>
        {tab !== 'about' && (
          <Search
            value={query}
            onChange={setQuery}
            hideDone={hideDone}
            onHideDone={setHideDone}
            showHide={tab !== 'chapters' && tab !== 'dlc'}
            suggestions={suggestions}
          />
        )}

        {tab === 'chapters' && (
          <>
            <div className="kinds tools">
              <button type="button" onClick={() => setExpanded(new Set(MAIN_CHAPTERS.map((c) => c.number)))}>
                Expand
              </button>
              <button type="button" onClick={() => setExpanded(new Set())}>
                Collapse
              </button>
              <HideDone checked={hideDone} onChange={setHideDone} />
            </div>
            <div className="grid">
            {MAIN_CHAPTERS.map((chapter) => {
            // The checklist starts with the chapter's own mission (same tick as the card header), then its sub-missions.
            const checklist = [chapter, ...subMissionsOf(chapter)].filter(
              (m) => visible(m.id) && matches(q, m.name, 'mission checklist'),
            );
            const rowCount = checklist.length;
            const chapterShown =
              visible(chapter.id) && matches(q, chapter.name, chapter.label ?? '', chapter.type);
            if (!chapterShown && rowCount === 0) return null;
            const hasNested = true;
            const isOpen = q !== '' || expanded.has(chapter.number);
            const lock = locks.get(chapter.id);
            return (
              <section
                key={chapter.id}
                className={`card${lock ? ' is-locked' : ''}${hasNested || lock ? ' expandable' : ''}${isOpen && !lock && rowCount > 0 ? ' is-open' : ''}`}
                onClick={(event) => {
                  const interactive = (event.target as HTMLElement).closest('button, input, a, label, .nested');
                  if (!interactive && (hasNested || lock)) toggleExpanded(chapter.number);
                }}
              >
                <div className="chapter-head">
                <Row
                  id={chapter.id}
                  checked={checked.has(chapter.id)}
                  onToggle={() => toggleMission(chapter)}
                  disabled={!unlocked.has(chapter.number)}
                  title={`${chapter.label}: ${chapter.name}`}
                  badge={
                    lock && (
                      <span className="lock-badge" role="img" aria-label="Locked" title="Locked">
                        <LockIcon />
                      </span>
                    )
                  }
                  meta={
                    unlocked.has(chapter.number) ? undefined : `Finish ${lock?.name ?? 'the previous chapter'} to open it`
                  }
                />
                {!lock && canRelock(chapter) && (
                  <button type="button" className="relock" onClick={() => relock(chapter)}>
                    Lock
                  </button>
                )}
                {hasNested && !lock && (
                  <button
                    type="button"
                    className="chev"
                    aria-expanded={isOpen}
                    aria-label={`${isOpen ? 'Collapse' : 'Expand'} ${chapter.label}`}
                    onClick={() => toggleExpanded(chapter.number)}
                  >
                    ▾
                  </button>
                )}
                </div>
                {lock && isOpen && (
                  <div className="locked-panel" role="status">
                    <p>
                      Complete {lock.label}: {lock.name} to open this chapter.
                    </p>
                    <button type="button" className="unlock" onClick={() => unlockEarly(chapter)}>
                      Unlock early
                    </button>
                  </div>
                )}
                {!lock && rowCount > 0 && isOpen && (
                  <div className="nested">
                    <p className="nested-label">Mission checklist</p>
                    {checklist.map((mission) => (
                      <Row
                        key={mission.id}
                        id={mission.id}
                        checked={checked.has(mission.id)}
                        onToggle={() => toggleMission(mission)}
                        title={mission.name}
                      />
                    ))}
                  </div>
                )}
              </section>
            );
            })}
            </div>
          </>
        )}

        {tab === 'collectibles' && (
          <>
            <div className="kinds">
              <button className={kind === 'all' ? 'active' : ''} onClick={() => setKind('all')} type="button">
                All
              </button>
              {stats.byKind.map((k) => (
                <button
                  key={k.kind}
                  className={kind === k.kind ? 'active' : ''}
                  onClick={() => setKind(k.kind)}
                  type="button"
                >
                  {KIND_META[k.kind].label.split(' ')[0]} {k.done}/{k.total}
                </button>
              ))}
            </div>
            {kind !== 'all' && (
              <p className="trophy-note">
                Trophy: {KIND_META[kind].trophy}{' '}
                <button
                  type="button"
                  className="link"
                  onClick={() => setMany(openKindIds(kind), !allOpenDone(kind))}
                >
                  {allOpenDone(kind) ? 'Clear unlocked' : 'Mark unlocked'}
                </button>
              </p>
            )}
            <section className="card cols">
              {collectibleRows(kind === 'all' ? COLLECTIBLES_BY_CHAPTER : COLLECTIBLES.filter((c) => c.kind === kind))}
            </section>
          </>
        )}

        {tab === 'trophies' && (
          <>
            <section className={`card platinum${platinumReady ? ' ready' : ''}`}>
              <strong>{PLATINUM.name}</strong>
              <span>{platinumReady ? 'All trophies earned' : `${stats.trophies}/${TROPHIES.length} trophies earned`}</span>
            </section>
            <div className="grid">
            {(['Story', 'Collectibles', 'Combat', 'TacSim'] as const).map((group) => {
              const rows = TROPHIES.filter(
                (t) => t.group === group && visible(t.id) && matches(q, t.name, t.description, t.grade),
              );
              if (rows.length === 0) return null;
              return (
                <section key={group} className="card">
                  <h2>{group}</h2>
                  {rows.map((t) => (
                    <Row
                      key={t.id}
                      id={t.id}
                      checked={checked.has(t.id)}
                      onToggle={toggle}
                      title={t.name}
                      tag={t.grade}
                      hint={t.description}
                    />
                  ))}
                </section>
              );
            })}
            </div>
          </>
        )}
        {tab === 'dlc' && (
          <>
            <div className="kinds tools">
              <button type="button" onClick={() => setDlcOpen(new Set(DLCS.map((d) => d.id)))}>
                Expand
              </button>
              <button type="button" onClick={() => setDlcOpen(new Set())}>
                Collapse
              </button>
              <HideDone checked={hideDone} onChange={setHideDone} />
            </div>
            <div className="grid">
              {DLCS.map((dlc) => {
                const upcoming = dlc.status === 'upcoming';
                const items = dlc.items.filter(
                  (item) => visible(item.id) && matches(q, item.name, item.hint, item.tag ?? ''),
                );
                if (items.length === 0 && !(visible(dlc.id) && matches(q, dlc.name, dlc.blurb) && q !== '')) return null;
                const isOpen = q !== '' || dlcOpen.has(dlc.id);
                return (
                  <section
                    key={dlc.id}
                    className={`card expandable${upcoming ? ' is-locked' : ''}${isOpen ? ' is-open' : ''}`}
                    onClick={(event) => {
                      if (!(event.target as HTMLElement).closest('button, input, a, label, .nested')) toggleDlc(dlc.id);
                    }}
                  >
                    <div className="chapter-head">
                      <h2>{dlc.name}</h2>
                      <button
                        type="button"
                        className="chev"
                        aria-expanded={isOpen}
                        aria-label={`${isOpen ? 'Collapse' : 'Expand'} ${dlc.name}`}
                        onClick={() => toggleDlc(dlc.id)}
                      >
                        ▾
                      </button>
                    </div>
                    <p className="dlc-meta">
                      {dlc.price} · {upcoming ? `Coming ${dlc.release}` : dlc.release}
                    </p>
                    {isOpen && (
                      <>
                        <p className="dlc-blurb">{dlc.blurb}</p>
                        <div className="nested">
                          {items.map((item) => (
                            <Row
                              key={item.id}
                              id={item.id}
                              checked={checked.has(item.id)}
                              onToggle={toggle}
                              disabled={upcoming}
                              title={item.name}
                              tag={item.tag}
                              hint={item.hint}
                            />
                          ))}
                        </div>
                      </>
                    )}
                  </section>
                );
              })}
            </div>
          </>
        )}

        {tab === 'about' && (
          <About
            user={auth.user}
            status={status}
            onSignIn={auth.openGate}
            onSignOut={auth.signOut}
            checked={checked}
            onReplace={replaceAll}
            totals={{ chapters: MAIN_CHAPTERS.length, collectibles: COLLECTIBLES.length, trophies: TROPHIES.length }}
          />
        )}
      </main>
    </div>
    <nav ref={navRef} className="bottom-nav" aria-label="Sections">
      <span className="nav-ind" aria-hidden="true" />
      {TABS.map((t) => (
        <button key={t} className={tab === t ? 'active' : ''} onClick={() => setTab(t)} type="button" aria-current={tab === t ? 'page' : undefined}>
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            {TAB_META[t].icon}
          </svg>
          <span>{TAB_META[t].label}</span>
        </button>
      ))}
    </nav>
    {auth.gateOpen && <AuthGate onSubmit={auth.submit} onSkip={auth.skip} />}
    </>
  );
};
