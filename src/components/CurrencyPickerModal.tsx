import React, { useMemo, useRef, useState, useEffect } from "react";
import { createPortal } from "react-dom";
import { Coins, Search, X, Check } from "lucide-react";
import { useModalScrollLock } from "@/hooks/useModalScrollLock";
import { SUPPORTED_CURRENCIES } from "@/lib/zakat-market-api";

export interface CurrencyPickerModalProps {
  open: boolean;
  selectedCurrency: string;
  onSelect: (code: string) => void;
  onClose: () => void;
  subtitle?: string;
  isUrdu?: boolean;
  testId?: string;
}

export const CurrencyPickerModal: React.FC<CurrencyPickerModalProps> = ({
  open,
  selectedCurrency,
  onSelect,
  onClose,
  subtitle = "Shared Zakat, Fidya & Charity standard",
  isUrdu = false,
  testId = "currency-picker-scroll",
}) => {
  const [search, setSearch] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);
  useModalScrollLock(open, scrollRef);

  useEffect(() => {
    if (!open) {
      setSearch("");
    }
  }, [open]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return SUPPORTED_CURRENCIES;
    return SUPPORTED_CURRENCIES.filter(
      (c) =>
        c.code.toLowerCase().includes(q) ||
        c.name.toLowerCase().includes(q) ||
        c.symbol.toLowerCase().includes(q)
    );
  }, [search]);

  if (!open || typeof document === "undefined") {
    return null;
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 bg-[rgba(2,4,10,0.80)]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={isUrdu ? "کرنسی منتخب کریں" : "Select Currency"}
    >
      <div
        dir={isUrdu ? "rtl" : "ltr"}
        className="w-full max-w-[420px] bg-[var(--bg-elev,var(--surface))] border border-[var(--border)] rounded-[24px] flex flex-col shadow-2xl max-h-[80vh] overflow-hidden"
        style={{
          boxShadow: "0 20px 60px -15px rgba(0, 0, 0, 0.7)",
          fontFamily: isUrdu ? "var(--font-urdu), serif" : undefined,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-3.5 border-b border-[var(--border)] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-[var(--accent-soft)] text-[var(--accent-text)] flex items-center justify-center shrink-0">
              <Coins className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-sm text-[var(--text-primary)] truncate">
                {isUrdu ? "کرنسی منتخب کریں" : "Select Currency"}
              </h3>
              <p className="text-[10px] text-[var(--text-secondary)] truncate">
                {subtitle}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] shrink-0 active:scale-95 cursor-pointer"
            aria-label={isUrdu ? "بند کریں" : "Close currency sheet"}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Search Input */}
        <div className="p-2.5 border-b border-[var(--border)] bg-[var(--surface)]">
          <div className="relative flex items-center">
            <Search className="w-3.5 h-3.5 text-[var(--text-secondary)] absolute start-2.5 pointer-events-none" />
            <input
              type="text"
              data-testid="currency-search-input"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                isUrdu
                  ? "کرنسی، کوڈ یا ملک تلاش کریں..."
                  : "Search currency, code, or country..."
              }
              className="w-full bg-[var(--surface-2)] border border-[var(--border)] rounded-xl ps-8 pe-7 py-1.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:outline-none focus:border-[var(--accent)]"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="absolute end-2 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                aria-label="Clear search"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>

        {/* Scrollable Currency List */}
        <div
          ref={scrollRef}
          data-testid={testId}
          className="p-2.5 overflow-y-auto space-y-1 max-h-[55vh] sheet-scroll-contain"
          style={{ overscrollBehavior: "contain", touchAction: "pan-y" }}
        >
          {filtered.length === 0 ? (
            <div className="py-6 text-center text-xs text-[var(--text-secondary)]">
              {isUrdu
                ? `"${search}" سے کوئی کرنسی نہیں ملی`
                : `No currencies match "${search}"`}
            </div>
          ) : (
            filtered.map((c) => {
              const isSelected = selectedCurrency.toUpperCase() === c.code;
              return (
                <button
                  key={c.code}
                  type="button"
                  data-testid={`currency-option-${c.code}`}
                  onClick={() => {
                    onSelect(c.code);
                    onClose();
                  }}
                  className={`w-full flex items-center justify-between p-2.5 rounded-xl border text-start active:scale-[0.98] transition-transform duration-100 cursor-pointer ${
                    isSelected
                      ? "bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--accent-text)] ring-1 ring-[var(--accent)]/30"
                      : "bg-[var(--surface-2)] border-[var(--border)] text-[var(--text-primary)] hover:border-[var(--accent)]/40"
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="text-xl leading-none shrink-0">{c.flag}</span>
                    <div className="min-w-0">
                      <div className="font-bold text-xs flex items-center gap-1.5">
                        <span dir="ltr">{c.code}</span>
                        <span dir="ltr" className="text-[11px] text-[var(--text-secondary)] font-normal">
                          ({c.symbol})
                        </span>
                      </div>
                      <div className="text-[10px] text-[var(--text-secondary)] font-medium truncate">
                        {c.name}
                      </div>
                    </div>
                  </div>
                  {isSelected ? (
                    <span className="w-5 h-5 rounded-full bg-[var(--accent)] text-[var(--on-accent)] flex items-center justify-center shrink-0 shadow-sm ms-2">
                      <Check className="w-3 h-3 stroke-[3]" />
                    </span>
                  ) : (
                    <span className="w-5 h-5 rounded-full border border-[var(--border)] shrink-0 ms-2" />
                  )}
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};
