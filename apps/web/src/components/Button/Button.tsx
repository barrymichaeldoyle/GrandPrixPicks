import type { LucideIcon } from 'lucide-react';
import { Loader2 } from 'lucide-react';
import type { ButtonHTMLAttributes, ReactNode, Ref } from 'react';
import { Children, cloneElement, isValidElement } from 'react';

import { Tooltip } from '@/components/Tooltip';

const flat =
  'inline-flex items-center justify-center rounded-md font-bold leading-none tracking-tight transition-colors duration-150 ease-out';

const icons = '[&_svg]:block [&_svg]:shrink-0';

const variants = {
  primary: 'night-btn',
  /** Amber, not red: red belongs to missed picks. */
  danger: 'night-btn night-btn-danger',
  saved: 'night-btn',
  secondary: 'night-btn night-btn-dark',
  /** Cream: a second action that still needs to be seen, such as Back. */
  light: 'night-btn night-btn-light',
  text: `${flat} text-text-muted hover:bg-surface-hover hover:text-text disabled:cursor-not-allowed disabled:text-text-disabled disabled:hover:bg-transparent`,
  tab: 'night-tog-option disabled:cursor-not-allowed',
} as const;

/**
 * Outlined buttons take their shape from `.night-btn-*` in styles.css; the
 * flat ones have no outline or lip to size.
 *
 * `sm` grows to the 44px touch target on coarse pointers: 36px is comfortable
 * under a mouse and awkward under a thumb. `inline` carries the 24px floor
 * through `gpp-touch-target` on every pointer.
 */
const sizes = {
  inline: {
    outlined: 'night-btn-sm min-h-7 gap-1 px-2 text-xs',
    flat: 'gpp-touch-target gap-1 px-1.5 py-0.5 text-xs pointer-coarse:min-h-11 pointer-coarse:px-2.5',
  },
  sm: {
    outlined: 'night-btn-sm',
    flat: 'min-h-9 gap-2 px-3.5 text-sm pointer-coarse:min-h-11',
  },
  md: { outlined: 'night-btn-md', flat: 'min-h-11 gap-2 px-5 text-base' },
  lg: { outlined: 'night-btn-lg', flat: 'min-h-14 gap-2 px-6 text-lg' },
  tab: { outlined: 'night-btn-sm', flat: '' },
} as const;

function buttonClasses(variant: ButtonVariant, size: ButtonSize): string {
  const shape = variant === 'text' || variant === 'tab' ? 'flat' : 'outlined';
  return `${variants[variant]} ${sizes[size][shape]} ${icons}`;
}

/** Icon size (px) per button size for consistent alignment. */
const iconSizes: Record<keyof typeof sizes, number> = {
  inline: 14,
  sm: 16,
  md: 20,
  lg: 24,
  tab: 16,
};

type ButtonVariant = keyof typeof variants;
type ButtonSize = keyof typeof sizes;

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  ref?: Ref<HTMLButtonElement>;
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Lucide icon shown before children; size is derived from button size. */
  leftIcon?: LucideIcon;
  /** Lucide icon shown after children (e.g. ArrowRight for "Continue" actions). */
  rightIcon?: LucideIcon;
  loading?: boolean;
  /** When true, renders saved (success) state and disables the button. */
  saved?: boolean;
  /** Tooltip shown on hover (works even when disabled) */
  tooltip?: string;
  /** For variant="tab": selected/active state */
  active?: boolean;
  /** When true, merge props and styles onto the single child (e.g. Link) instead of rendering a button. */
  asChild?: boolean;
}

function Button({
  variant = 'primary',
  size = 'md',
  leftIcon: LeftIcon,
  rightIcon: RightIcon,
  loading = false,
  saved = false,
  disabled,
  className = '',
  children,
  type = 'button',
  tooltip,
  active,
  asChild = false,
  ref,
  ...rest
}: ButtonProps) {
  const effectiveVariant = saved ? 'saved' : variant;
  const isDisabled = disabled || loading || saved;
  // A button that is only busy stays focusable. `disabled` on a focused
  // button drops keyboard focus to <body>, so pressing a signed-out "Save your picks"
  // lost the reader's place for the seconds Clerk took to load. Busy is
  // `aria-disabled` plus a swallowed click instead.
  const busyOnly = loading && !disabled && !saved;

  const resolvedClassName = [
    buttonClasses(effectiveVariant, size),
    loading ? 'cursor-wait' : '',
    effectiveVariant === 'tab' && active
      ? 'pointer-events-none cursor-default'
      : '',
    tooltip ? undefined : className,
  ]
    .filter(Boolean)
    .join(' ');

  function renderContent(label: ReactNode) {
    const normalContent = (
      <>
        {LeftIcon && <LeftIcon size={iconSizes[size]} aria-hidden />}
        {label ? (
          <span className="inline-flex items-center px-0.5">{label}</span>
        ) : null}
        {RightIcon && <RightIcon size={iconSizes[size]} aria-hidden />}
      </>
    );
    if (loading) {
      return (
        <span className="relative inline-flex items-center justify-center">
          {/* Invisible copy preserves button size to prevent layout shift */}
          <span className="invisible inline-flex items-center" aria-hidden>
            {normalContent}
          </span>
          {/* `invisible` takes the label out of the accessibility tree too;
              this keeps the button's name while it spins. */}
          {label ? <span className="sr-only">{label}</span> : null}
          <Loader2
            size={iconSizes[size]}
            className="absolute top-1/2 left-1/2 shrink-0 -translate-x-1/2 -translate-y-1/2 animate-spin"
            aria-hidden
          />
        </span>
      );
    }
    return normalContent;
  }

  if (asChild) {
    const child = Children.only(children);
    if (!isValidElement(child)) {
      throw new Error('Button asChild expects a single React element child');
    }
    const childProps = child.props as {
      className?: string;
      children?: ReactNode;
    };
    const mergedClassName = [resolvedClassName, childProps.className]
      .filter(Boolean)
      .join(' ');
    // Forwarded refs are opaque handles; cloneElement does not inspect them.
    // oxlint-disable-next-line react/refs
    return cloneElement(child, {
      ...(child.props && typeof child.props === 'object' ? child.props : {}),
      className: mergedClassName,
      children: renderContent(childProps.children),
      ...(variant === 'tab' ? { 'data-active': Boolean(active) } : {}),
      ref,
    } as Record<string, unknown>);
  }

  const button = (
    <button
      ref={ref}
      type={type}
      disabled={isDisabled && !busyOnly}
      className={
        tooltip ? `${resolvedClassName} w-full`.trim() : resolvedClassName
      }
      data-active={variant === 'tab' ? Boolean(active) : undefined}
      data-saved={saved || undefined}
      {...rest}
      aria-disabled={busyOnly ? true : rest['aria-disabled']}
      aria-busy={loading ? true : rest['aria-busy']}
      onClick={
        busyOnly
          ? (event) => {
              event.preventDefault();
            }
          : rest.onClick
      }
    >
      {renderContent(children)}
    </button>
  );

  if (tooltip) {
    return (
      <Tooltip content={tooltip} triggerClassName={className || undefined}>
        <span className="block w-full">{button}</span>
      </Tooltip>
    );
  }

  return button;
}

export { Button };

/** Class names for styling a link as a primary button (e.g. Link from react-router). */
export function primaryButtonStyles(size: ButtonSize = 'md'): string {
  return buttonClasses('primary', size);
}

/**
 * Class names for styling a link as a secondary button. For a link that sits
 * beside the page's primary action, or one (like an affiliate link) that must
 * not compete with it for the accent.
 */
export function secondaryButtonStyles(size: ButtonSize = 'md'): string {
  return buttonClasses('secondary', size);
}
