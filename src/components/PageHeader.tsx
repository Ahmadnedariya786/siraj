import React from 'react';
import { ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export interface PageHeaderProps {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  arabicSubtitle?: React.ReactNode;
  onBack?: () => void;
  backAriaLabel?: string;
  leading?: React.ReactNode;
  actions?: React.ReactNode;
  belowRow?: React.ReactNode;
  as?: 'h1' | 'h2';
  sticky?: boolean;
  compact?: boolean;
  isUrdu?: boolean;
  isRtl?: boolean;
  className?: string;
  innerClassName?: string;
  titleClassName?: string;
  titleTextLength?: number;
  testId?: string;
  stickyStyle?: React.CSSProperties;
}

/**
 * Shared full-width PageHeader enforcing the 360px 2-Line Title Rule:
 * - Row 1: Compact utility bar (Back button on left + single-row actions cluster on right).
 * - Row 2: Full-width title block (never squeezed below 70% viewport width by actions),
 *   with `text-wrap: balance`, `line-clamp-2`, and full-width subtitle / Arabic lines below.
 */
export function PageHeader({
  title,
  subtitle,
  arabicSubtitle,
  onBack,
  backAriaLabel = 'Back',
  leading,
  actions,
  belowRow,
  as = 'h1',
  sticky = false,
  compact = false,
  isUrdu = false,
  isRtl = false,
  className,
  innerClassName,
  titleClassName,
  titleTextLength,
  testId = 'page-header',
  stickyStyle,
}: PageHeaderProps) {
  const HeadingTag = as;
  const rawLen = titleTextLength ?? (typeof title === 'string' ? title.length : 0);
  const adaptiveSize = compact
    ? 'clamp(0.95rem, 4.1vw, 1.125rem)'
    : rawLen > 42
    ? 'clamp(1.0625rem, 4.4vw, 1.25rem)'
    : 'clamp(1.125rem, 4.9vw, 1.375rem)';

  const content = (
    <div
      data-testid={testId}
      className={cn(
        'w-full min-w-0',
        compact ? 'space-y-1.5' : 'space-y-2.5',
        !sticky && className,
        innerClassName
      )}
    >
      {/* Row 1: Compact utility bar (Back / leading + non-wrapping actions) */}
      {(onBack || leading || actions) && (
        <div className="flex items-center justify-between gap-2 min-w-0">
          <div className="flex items-center gap-2 shrink-0">
            {onBack && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={onBack}
                aria-label={backAriaLabel}
                className="rounded-xl h-9 w-9 shrink-0"
              >
                <ArrowLeft className={cn('w-5 h-5', isRtl && 'rotate-180')} />
              </Button>
            )}
            {leading}
          </div>

          {actions && (
            <div className="flex items-center gap-1.5 shrink-0 flex-nowrap">
              {actions}
            </div>
          )}
        </div>
      )}

      {/* Row 2: Full-width Title + Subtitle + Arabic line (never squeezed by action buttons) */}
      <div className="w-full min-w-0 space-y-1">
        <HeadingTag
          data-page-header-title="true"
          dir="auto"
          className={cn(
            'w-full font-bold text-[var(--text-primary)] line-clamp-2 break-words',
            isUrdu ? 'font-urdu leading-[1.7]' : 'leading-[1.25]',
            titleClassName
          )}
          style={{
            fontSize: adaptiveSize,
            textWrap: 'balance',
            unicodeBidi: 'plaintext',
          }}
        >
          {title}
        </HeadingTag>

        {subtitle && (
          <p
            data-page-header-subtitle="true"
            dir="auto"
            style={{ unicodeBidi: 'plaintext' }}
            className={cn(
              'w-full text-xs sm:text-sm text-[var(--text-secondary)] leading-snug line-clamp-2',
              isUrdu && 'font-urdu'
            )}
          >
            {subtitle}
          </p>
        )}

        {arabicSubtitle && (
          <p
            data-page-header-arabic="true"
            dir="rtl"
            style={{ unicodeBidi: 'isolate' }}
            className="w-full text-[var(--text-secondary)] font-arabic text-base leading-relaxed truncate"
          >
            <bdi dir="rtl">{arabicSubtitle}</bdi>
          </p>
        )}
      </div>

      {belowRow && <div className="w-full min-w-0">{belowRow}</div>}
    </div>
  );

  if (sticky) {
    return (
      <header
        className={cn(
          'sticky top-0 z-30 w-full border-b border-[var(--border)] bg-[var(--surface)]',
          className
        )}
        style={
          stickyStyle ?? {
            paddingTop: 'max(env(safe-area-inset-top, 0px), var(--safe-top, 34px))',
          }
        }
      >
        <div className="max-w-3xl mx-auto w-full px-4 pb-2.5 pt-1.5">
          {content}
        </div>
      </header>
    );
  }

  return content;
}

export default PageHeader;
