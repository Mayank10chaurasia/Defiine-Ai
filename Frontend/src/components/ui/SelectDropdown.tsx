import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search } from 'lucide-react';

export interface SelectOption {
  value: string;
  label: string;
  displayLabel?: string;
  icon?: React.ReactNode;
}

interface SelectDropdownProps {
  id?: string;
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  searchable?: boolean;
  searchPlaceholder?: string;
  openUpward?: boolean;
  triggerClassName?: string;
}

export function SelectDropdown({
  id,
  value,
  options,
  onChange,
  placeholder = 'Select…',
  searchable = false,
  searchPlaceholder = 'Search…',
  openUpward = false,
  triggerClassName,
}: SelectDropdownProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!open) {
      setQuery('');
      return;
    }
    if (searchable) {
      setTimeout(() => searchInputRef.current?.focus(), 0);
    }
    const handleOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [open, searchable]);

  const selectedOption = useMemo(
    () => options.find((opt) => opt.value === value) ?? null,
    [options, value]
  );

  const filteredOptions = useMemo(() => {
    const clean = query.trim().toLowerCase();
    if (!clean) return options;
    return options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(clean) ||
        opt.value.toLowerCase().includes(clean)
    );
  }, [options, query]);

  return (
    <div ref={containerRef} className="relative">
      <button
        id={id}
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="listbox"
        className={
          triggerClassName ??
          'flex w-full items-center justify-between gap-2 rounded-lg border border-[#e2dbe4] bg-white px-3.5 py-2 text-sm transition-colors hover:border-[#bb8dc1] focus:border-[#c81e1e] focus:outline-none cursor-pointer'
        }
      >
        <span
          className={`flex items-center gap-2 truncate ${
            selectedOption ? 'text-[#1b141c]' : 'text-[#68586a]/65'
          }`}
        >
          {selectedOption?.icon}
          <span className="truncate">
            {selectedOption
              ? selectedOption.displayLabel ?? selectedOption.label
              : placeholder}
          </span>
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-[#68586a] transition-transform duration-150 ${
            open ? 'rotate-180 text-[#c81e1e]' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          role="listbox"
          className={`absolute left-0 z-50 w-full min-w-[210px] overflow-hidden rounded-xl border border-[#e5dde7] bg-white shadow-[0_18px_40px_-14px_rgba(27,20,28,0.22)] ${
            openUpward ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
          }`}
        >
          {searchable && (
            <div className="border-b border-[#ece5eb] p-2">
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#68586a]"
                  aria-hidden="true"
                />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={searchPlaceholder}
                  className="w-full rounded-lg border border-[#e2dbe4] bg-[#fafafa] py-1.5 pl-8 pr-2.5 text-xs text-[#1b141c] placeholder:text-[#68586a]/60 focus:border-[#c81e1e] focus:bg-white focus:outline-none"
                />
              </div>
            </div>
          )}

          <div className="max-h-52 overflow-y-auto p-1.5 space-y-0.5">
            {filteredOptions.length === 0 ? (
              <p className="px-3 py-2 text-xs text-[#68586a]">No matches</p>
            ) : (
              filteredOptions.map((opt) => {
                const isSelected = opt.value === value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => {
                      onChange(opt.value);
                      setOpen(false);
                    }}
                    className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-xs transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#c81e1e]/8 font-semibold text-[#c81e1e]'
                        : 'font-medium text-[#1b141c] hover:bg-[#f7f3f7]'
                    }`}
                  >
                    <span className="flex items-center gap-2 truncate">
                      {opt.icon}
                      <span className="truncate">{opt.label}</span>
                    </span>
                    {isSelected && (
                      <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
