/**
 * The brand mark: three bars like a timing tower, leaning -12deg.
 *
 * Authored in the Claude Design project (`assets/mark.svg`) and inlined here
 * rather than loaded as an image so it inherits `currentColor` — the mark is
 * accent-on-page in the header, but takes the surrounding colour anywhere else
 * (a disabled state, a print stylesheet) without needing a second file.
 */
export function BrandMark({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 60 40"
      className={className}
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
    >
      <g transform="translate(28 20) skewX(-12) translate(-28 -20)">
        <rect x="7" y="14" width="12" height="24" />
        <rect x="24" y="2" width="12" height="36" />
        <rect x="41" y="20" width="12" height="18" />
      </g>
    </svg>
  );
}
