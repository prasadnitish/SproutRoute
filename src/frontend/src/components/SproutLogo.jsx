/**
 * Unified SproutRoute mark — exact match with iOS `SproutRouteLogo` (`tree-route.svg`).
 * Deep forest trunk & center leaf (#245742), sage left leaf (#649C64), sunlit right leaf (#8EB66B),
 * and warm golden-ochre S-shaped trail (#C8995B).
 */
export default function SproutLogo({ size = 30, className = "" }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 160 160"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <path d="M80 133V77" stroke="#245742" strokeWidth="12" strokeLinecap="round" />
      <path d="M80 102 52 78M80 94l27-28" stroke="#245742" strokeWidth="8" strokeLinecap="round" />
      <path d="M80 91C50 94 24 75 28 49c26-5 52 7 52 42Z" fill="#649C64" />
      <path d="M80 77C58 63 58 30 81 16c23 15 24 43-1 61Z" fill="#245742" />
      <path d="M82 92c-4-30 18-50 50-45 4 29-19 49-50 45Z" fill="#8EB66B" />
      <path
        d="M45 139c40 9 75-3 65-14-9-10-49-5-45-18 2-7 17-10 16-22"
        stroke="#C8995B"
        strokeWidth="7"
        strokeLinecap="round"
      />
    </svg>
  );
}
