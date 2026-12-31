import type { Doc, Id } from '@convex-generated/dataModel';
import { ChevronDown, X } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { useCallbackRef } from '@/hooks/useCallbackRef';

type Driver = Doc<'drivers'>;

type DriverSearchSelectProps = {
  drivers: Driver[];
  value: Id<'drivers'> | null;
  /** Drivers already selected in other positions (excluded from options unless they're the current value) */
  excludedIds: Id<'drivers'>[];
  onChange: (driverId: Id<'drivers'> | null) => void;
  /** Optional; when omitted (e.g. in a lane with its own position label) the position badge is not shown */
  positionLabel?: string;
  placeholder?: string;
  disabled?: boolean;
  /** Exposes the search input element (only mounted while no driver is selected) so parents can focus it. */
  inputRef?: (el: HTMLInputElement | null) => void;
};

function matchDriver(driver: Driver, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) {
    return true;
  }
  const name = driver.displayName.toLowerCase();
  const code = driver.code.toLowerCase();
  const family = (driver.familyName ?? '').toLowerCase();
  const given = (driver.givenName ?? '').toLowerCase();
  return (
    name.includes(q) ||
    code.includes(q) ||
    family.includes(q) ||
    given.includes(q)
  );
}

export function DriverSearchSelect({
  drivers,
  value,
  excludedIds,
  onChange,
  positionLabel,
  placeholder = 'Search driver…',
  disabled = false,
  inputRef: externalInputRef,
}: DriverSearchSelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [highlightIndex, setHighlightIndex] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const fallbackId = useId();
  const listId =
    positionLabel != null ? `${positionLabel}-list` : `${fallbackId}-list`;
  const ariaLabel =
    positionLabel != null
      ? `Select driver for ${positionLabel}`
      : 'Select driver';

  const selectedDriver = value ? drivers.find((d) => d._id === value) : null;

  const available = drivers.filter(
    (d) => !excludedIds.includes(d._id) || d._id === value,
  );
  const options = query.trim()
    ? available.filter((d) => matchDriver(d, query))
    : available;

  // Stable identity: the listener effects below depend on it, and a fresh
  // function each render would re-subscribe them on every render.
  const close = useCallbackRef(() => {
    setOpen(false);
    setQuery('');
    setHighlightIndex(0);
  });

  // Sync highlight when options change
  useEffect(() => {
    // Clamp keyboard state to the externally filtered option collection.
    // oxlint-disable-next-line react/set-state-in-effect
    setHighlightIndex((i) => Math.min(i, Math.max(0, options.length - 1)));
  }, [options.length]);

  // Keyboard
  useEffect(() => {
    if (!open) {
      return;
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        close();
        inputRef.current?.blur();
        return;
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setHighlightIndex((i) => Math.min(i + 1, options.length - 1));
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setHighlightIndex((i) => Math.max(i - 1, 0));
        return;
      }
      if (e.key === 'Enter' && options[highlightIndex]) {
        e.preventDefault();
        onChange(options[highlightIndex]._id);
        close();
        inputRef.current?.blur();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, options, highlightIndex, onChange, close]);

  // Click outside to close
  useEffect(() => {
    if (!open) {
      return;
    }
    function handleClickOutside(e: MouseEvent) {
      if (containerRef.current?.contains(e.target as Node)) {
        return;
      }
      close();
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [open, close]);

  // Scroll highlighted into view
  useEffect(() => {
    if (!open || !listRef.current) {
      return;
    }
    const el = listRef.current.children[highlightIndex] as
      | HTMLElement
      | undefined;
    if (!el) {
      return;
    }
    el.scrollIntoView({ block: 'nearest' });
  }, [open, highlightIndex]);

  function handleSelect(driverId: Id<'drivers'>) {
    onChange(driverId);
    close();
    inputRef.current?.blur();
  }

  function handleClear(e: React.MouseEvent) {
    e.stopPropagation();
    onChange(null);
    setOpen(false);
  }

  return (
    <div ref={containerRef} className="relative w-full">
      <div
        className={`flex min-h-10 items-center gap-2 rounded-lg border bg-surface transition-colors ${
          open
            ? 'border-yellow-500/60 ring-1 ring-yellow-500/30'
            : 'border-border-strong hover:border-border-strong'
        } ${disabled ? 'cursor-not-allowed opacity-60' : ''}`}
      >
        {positionLabel != null && (
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-yellow-500/20 text-sm font-bold text-yellow-400">
            {positionLabel}
          </span>
        )}
        {selectedDriver ? (
          <>
            <div className="min-w-0 flex-1 truncate font-medium text-text">
              {selectedDriver.displayName}
            </div>
            <span className="shrink-0 text-sm text-text-muted">
              {selectedDriver.code}
            </span>
            {!disabled && (
              <button
                type="button"
                onClick={handleClear}
                className="shrink-0 rounded p-1 text-text-muted transition-colors hover:bg-surface-hover hover:text-text"
                aria-label="Clear selection"
              >
                <X size={16} />
              </button>
            )}
            {!disabled && (
              <button
                type="button"
                onClick={() => setOpen((o) => !o)}
                className="shrink-0 rounded p-1 text-text-muted transition-colors hover:bg-surface-hover hover:text-text"
                aria-label="Change driver"
              >
                <ChevronDown size={18} />
              </button>
            )}
          </>
        ) : (
          <>
            <input
              ref={(el) => {
                inputRef.current = el;
                externalInputRef?.(el);
              }}
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setOpen(true);
                setHighlightIndex(0);
              }}
              onFocus={() => setOpen(true)}
              placeholder={placeholder}
              disabled={disabled}
              className="min-w-0 flex-1 bg-transparent py-2 pr-2 pl-0 text-text placeholder:text-text-muted focus:outline-none"
              aria-label={ariaLabel}
              // `aria-expanded` and `aria-controls` are not valid on the
              // implicit `textbox` role an input carries; the combobox role is
              // what makes this markup mean what it already looked like.
              role="combobox"
              aria-autocomplete="list"
              aria-expanded={open}
              aria-controls={open ? listId : undefined}
            />
            <ChevronDown
              size={18}
              className="shrink-0 text-text-muted"
              aria-hidden
            />
          </>
        )}
      </div>

      {open && (
        <div className="absolute top-full left-0 z-10 mt-1 w-full overflow-hidden rounded-lg border border-border-strong bg-surface shadow-xl">
          {selectedDriver && (
            <div className="border-b border-border-strong px-2 py-2">
              <input
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setHighlightIndex(0);
                }}
                placeholder="Type to filter…"
                aria-label="Filter drivers"
                className="w-full rounded border border-border-strong bg-surface-elevated px-2 py-1.5 text-sm text-text placeholder:text-text-muted focus:border-yellow-500/50 focus:outline-none"
                autoFocus
              />
            </div>
          )}
          <ul
            id={listId}
            ref={listRef}
            role="listbox"
            className="max-h-56 overflow-auto py-1"
          >
            {options.length === 0 ? (
              <li className="px-3 py-2 text-sm text-text-muted">
                No matching drivers
              </li>
            ) : (
              options.map((driver, i) => (
                <li
                  key={driver._id}
                  role="option"
                  aria-selected={driver._id === value}
                  className={`cursor-pointer px-3 py-2 text-sm transition-colors ${
                    i === highlightIndex
                      ? 'bg-yellow-500/20 text-text'
                      : 'text-text hover:bg-surface-elevated'
                  } ${driver._id === value ? 'font-medium' : ''}`}
                  onMouseEnter={() => setHighlightIndex(i)}
                  onClick={() => handleSelect(driver._id)}
                >
                  <span className="font-medium">{driver.displayName}</span>
                  <span className="ml-2 text-text-muted">{driver.code}</span>
                </li>
              ))
            )}
          </ul>
        </div>
      )}
    </div>
  );
}
