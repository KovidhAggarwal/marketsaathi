import { cx } from "./cx";

/**
 * MarketSaathi mark: a diya flame (a light that guides) on a kesar tile. Original artwork.
 */
export function LogoMark({ size = 28, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" className={className}>
      {/* No gradient defs: an id-referenced gradient breaks when another copy sits in a hidden subtree. */}
      <rect width="32" height="32" rx="9" fill="#c53f0b" />
      <path d="M9 0h14a9 9 0 0 1 9 9v3C24 6 12 4 0 9a9 9 0 0 1 9-9z" fill="#fff" opacity="0.1" />
      <path d="M16 6.5c2.6 3 4 5.2 4 7.3a4 4 0 0 1-8 0c0-2.1 1.4-4.3 4-7.3z" fill="#fff" />
      <path d="M16 11.5c1 1.2 1.6 2.1 1.6 2.9a1.6 1.6 0 0 1-3.2 0c0-.8.6-1.7 1.6-2.9z" fill="#f6b23c" />
      <path d="M8 19.5h16c-.6 3.4-3.8 5.5-8 5.5s-7.4-2.1-8-5.5z" fill="#fff" opacity="0.92" />
    </svg>
  );
}

export function Wordmark({ className, size = 28 }: { className?: string; size?: number }) {
  return (
    <span className={cx("inline-flex items-center gap-2", className)}>
      <LogoMark size={size} />
      <span className="font-display text-[1.15rem] font-semibold tracking-[-0.03em] text-foreground">
        Market<span className="text-brand">Saathi</span>
      </span>
    </span>
  );
}
