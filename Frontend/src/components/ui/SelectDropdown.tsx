import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ComponentType,
} from "react";
import { Check, ChevronDown, Search } from "lucide-react";
export interface SelectOption {
  value: string;
  label: string;
  displayLabel?: string;
  icon?: ComponentType<{ size?: number | string; className?: string }>;
}
interface SelectDropdownProps {
  id?: string;
  ariaLabel?: string;
  disabled?: boolean;
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  searchable?: boolean;
  searchPlaceholder?: string;
  openUpward?: boolean;
}
export function SelectDropdown({
  id,
  ariaLabel,
  disabled = false,
  value,
  options,
  onChange,
  placeholder = "Select…",
  searchable = false,
  searchPlaceholder = "Search…",
  openUpward = false,
}: SelectDropdownProps) {
  const root = useRef<HTMLDivElement>(null),
    trigger = useRef<HTMLButtonElement>(null),
    search = useRef<HTMLInputElement>(null);
  const listId = useId();
  const [open, setOpen] = useState(false),
    [query, setQuery] = useState("");
  const selected = options.find((o) => o.value === value);
  const Icon = selected?.icon;
  const filtered = useMemo(
    () =>
      options.filter((o) =>
        (o.label + " " + o.value)
          .toLowerCase()
          .includes(query.trim().toLowerCase()),
      ),
    [options, query],
  );
  useEffect(() => {
    if (!open) {
      setQuery("");
      return;
    }
    if (searchable) search.current?.focus();
    else
      (
        root.current?.querySelector<HTMLButtonElement>(
          "[role=option][aria-selected=true]",
        ) || root.current?.querySelector<HTMLButtonElement>("[role=option]")
      )?.focus();
    const outside = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open, searchable]);
  useEffect(() => {
    if (disabled) setOpen(false);
  }, [disabled]);
  return (
    <div
      className="relative define-select min-w-0"
      ref={root}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setOpen(false);
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape" && open) {
          e.stopPropagation();
          e.preventDefault();
          setOpen(false);
          trigger.current?.focus();
          return;
        }
        if (e.target === search.current && ["Home", "End"].includes(e.key))
          return;
        if (
          disabled ||
          !["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)
        )
          return;
        e.preventDefault();
        if (!open) {
          setOpen(true);
          return;
        }
        const items = Array.from(
          root.current?.querySelectorAll<HTMLButtonElement>("[role=option]") ||
            [],
        );
        if (!items.length) return;
        const i = items.indexOf(document.activeElement as HTMLButtonElement);
        items[
          e.key === "Home"
            ? 0
            : e.key === "End"
              ? items.length - 1
              : e.key === "ArrowDown"
                ? (i + 1) % items.length
                : i <= 0
                  ? items.length - 1
                  : i - 1
        ]?.focus();
      }}
    >
      <button
        id={id}
        ref={trigger}
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        disabled={disabled}
        onClick={() => setOpen((o) => !o)}
        className="define-select-trigger flex w-full min-h-[40px] items-center justify-between gap-2 rounded-lg border border-[#e5d9d4] bg-white px-3 py-2 text-sm transition-colors hover:border-[#c5a09b] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current cursor-pointer"
        style={{
          background: "var(--ws-surface, #fff)",
          color: "var(--ws-text, #202020)",
          borderColor: "var(--ws-border,#ddd)",
        }}
      >
        <span className="flex items-center gap-2 min-w-0">
          {Icon && <Icon size={15} className="shrink-0" />}
          <span className="truncate">
            {selected?.displayLabel ?? selected?.label ?? placeholder}
          </span>
        </span>
        <ChevronDown
          size={16}
          className={
            "shrink-0 transition-transform " + (open ? "rotate-180" : "")
          }
        />
      </button>
      {open && (
        <div
          id={listId}
          role="listbox"
          aria-label={ariaLabel || placeholder}
          className={
            "define-select-menu absolute z-50 w-full min-w-0 overflow-hidden rounded-lg border shadow-lg " +
            (openUpward ? "bottom-full mb-1.5" : "top-full mt-1.5")
          }
          style={{
            left: 0,
            right: 0,
            background: "var(--ws-surface,#fff)",
            color: "var(--ws-text,#202020)",
            borderColor: "var(--ws-border,#ddd)",
          }}
        >
          {searchable && (
            <div className="p-2 flex items-center gap-2">
              <Search size={15} />
              <input
                ref={search}
                aria-label={searchPlaceholder}
                placeholder={searchPlaceholder}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="w-full min-w-0 bg-transparent text-sm p-1"
              />
            </div>
          )}
          <div className="max-h-52 overflow-y-auto p-1">
            {filtered.length ? (
              filtered.map((o) => {
                const OptionIcon = o.icon;
                return (
                  <button
                    key={o.value}
                    role="option"
                    aria-selected={o.value === value}
                    type="button"
                    className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm hover:bg-[var(--ws-subtle,#ededed)] focus-visible:bg-[var(--ws-subtle,#ededed)]"
                    style={
                      o.value === value
                        ? {
                            background: "#aa2630",
                            color: "#fff",
                            fontWeight: 600,
                          }
                        : undefined
                    }
                    onClick={() => {
                      onChange(o.value);
                      setOpen(false);
                      trigger.current?.focus();
                    }}
                  >
                    {OptionIcon && (
                      <OptionIcon size={15} className="shrink-0" />
                    )}
                    <span className="flex-1">{o.label}</span>
                    {o.value === value && <Check size={15} />}
                  </button>
                );
              })
            ) : (
              <p className="p-3 text-sm">No matches</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
