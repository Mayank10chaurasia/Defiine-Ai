import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ComponentType,
} from "react";
import { Check, ChevronDown, LayoutList, Search } from "lucide-react";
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
  stageColors?: boolean;
  variant?: "field" | "section";
}
function focusOption(option?: HTMLButtonElement | null) {
  if (!option) return;
  option.focus({ preventScroll: true });
  const scroller = option.parentElement;
  if (!scroller) return;
  const item = option.getBoundingClientRect();
  const list = scroller.getBoundingClientRect();
  if (item.top < list.top) scroller.scrollTop += item.top - list.top;
  else if (item.bottom > list.bottom) scroller.scrollTop += item.bottom - list.bottom;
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
  stageColors = false,
  variant = "field",
}: SelectDropdownProps) {
  const root = useRef<HTMLDivElement>(null),
    trigger = useRef<HTMLButtonElement>(null),
    search = useRef<HTMLInputElement>(null);
  const listId = useId();
  const isSection = variant === "section";
  const [open, setOpen] = useState(false),
    [query, setQuery] = useState("");
  const [mobilePlacement, setMobilePlacement] = useState<{ up: boolean; height: number } | null>(null);
  useEffect(() => {
    if (!open || isSection) { setMobilePlacement(null); return; }
    const measure = () => {
      const rect = trigger.current?.getBoundingClientRect();
      if (!rect || window.innerWidth > 850) { setMobilePlacement(null); return; }
      const viewport = window.visualViewport;
      const top = viewport?.offsetTop ?? 0;
      const bottom = top + (viewport?.height ?? window.innerHeight);
      const above = Math.max(0, rect.top - top - 14);
      const below = Math.max(0, bottom - rect.bottom - 14);
      const up = openUpward ? above >= 80 || above >= below : below < 230 && above > below;
      const height = Math.max(44, Math.floor((up ? above : below) - (searchable ? 52 : 0)));
      setMobilePlacement(prev => prev?.up === up && prev.height === height ? prev : { up, height });
    };
    measure();
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    window.visualViewport?.addEventListener('resize', measure);
    return () => {
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
      window.visualViewport?.removeEventListener('resize', measure);
    };
  }, [open, openUpward, searchable, isSection]);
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
    if (searchable) search.current?.focus({ preventScroll: true });
    else
      focusOption(
        root.current?.querySelector<HTMLButtonElement>(
          "[role=option][aria-selected=true]",
        ) || root.current?.querySelector<HTMLButtonElement>("[role=option]")
      );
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
      data-variant={variant}
      ref={root}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setOpen(false);
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape" && open) {
          e.stopPropagation();
          e.preventDefault();
          setOpen(false);
          trigger.current?.focus({ preventScroll: true });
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
        focusOption(items[
          e.key === "Home"
            ? 0
            : e.key === "End"
              ? items.length - 1
              : e.key === "ArrowDown"
                ? (i + 1) % items.length
                : i <= 0
                  ? items.length - 1
                  : i - 1
        ]);
      }}
    >
      <button
        id={id}
        ref={trigger}
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        data-variant={variant}
        aria-controls={open ? listId : undefined}
        disabled={disabled}
        onClick={() => setOpen((o) => !o)}
        className={
          "define-select-trigger flex w-full min-h-[44px] items-center justify-between gap-2 rounded-[8px] border px-3.5 py-2.5 text-sm transition-colors cursor-pointer " +
          (isSection
            ? "font-semibold focus-visible:ring-2 focus-visible:ring-[#aa2630]/35"
            : "bg-white outline-none focus-visible:outline-none focus-visible:border-[#aa2630]! focus-visible:ring-2 focus-visible:ring-[#aa2630]/35 hover:border-[#c5a09b] " + (open ? "border-[#aa2630]!" : "border-[#e5d9d4]"))
        }
        style={{
          background: isSection ? "var(--ws-subtle, #f5f5f5)" : "var(--ws-surface, #fff)",
          color: "var(--ws-text, #202020)",
          borderColor: !isSection && open ? "#aa2630" : "var(--ws-border,#ddd)",
        }}
      >
        <span className="flex items-center gap-2 min-w-0">
          {isSection && <LayoutList size={17} className="shrink-0 text-[var(--ws-muted)]" aria-hidden="true" />}
          {!isSection && Icon && <Icon size={15} className="shrink-0" />}
          <span className="truncate" data-stage={stageColors?value:undefined}>
            {selected?.displayLabel ?? selected?.label ?? placeholder}
          </span>
        </span>
        <ChevronDown
          size={16}
          className={
            "shrink-0 transition-transform " + (open ? "rotate-180 " : "") + (isSection ? "text-[var(--ws-muted)]" : open ? "text-[#aa2630] dark:text-[#ff9699]" : "")
          }
        />
      </button>
      {open && (
        <div
          id={listId}
          role="listbox"
          aria-label={ariaLabel || placeholder}
          className={
            "define-select-menu z-50 w-full min-w-0 max-w-[calc(100vw-24px)] overflow-hidden rounded-lg border " +
            (isSection ? "relative mt-1.5" : "absolute shadow-lg " + ((mobilePlacement?.up ?? openUpward) ? "bottom-full mb-1.5" : "top-full mt-1.5"))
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
          <div className={`${isSection ? "max-h-60" : "max-h-80"} overflow-y-auto overscroll-contain p-1`} style={mobilePlacement?{maxHeight:Math.min(320,mobilePlacement.height)}:undefined}>
            {filtered.length ? (
              filtered.map((o) => {
                const OptionIcon = o.icon;
                return (
                  <button
                    key={o.value}
                    role="option"
                    aria-selected={o.value === value}
                    data-stage={stageColors?o.value:undefined}
                    type="button"
                    className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm transition-colors"
                    style={
                      o.value === value
                        ? { fontWeight: 600 }
                        : undefined
                    }
                    onClick={() => {
                      onChange(o.value);
                      setOpen(false);
                      trigger.current?.focus({ preventScroll: true });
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
