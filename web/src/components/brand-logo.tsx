import Link from 'next/link';

export function BrandLogo({
  dark = false,
  href = '/',
}: {
  dark?: boolean;
  href?: string;
}) {
  return (
    <Link href={href} className="inline-flex items-center gap-2.5 group">
      <svg
        width="32"
        height="32"
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="shrink-0 transition-transform duration-200 group-hover:scale-[1.03]"
        aria-hidden="true"
      >
        <rect
          width="32"
          height="32"
          rx="9"
          fill={dark ? '#35d07f' : '#03201a'}
        />
        <path
          d="M8.5 11.5H23.5M16 11.5V22.5M12 16.5H20.5"
          stroke={dark ? '#03201a' : '#35d07f'}
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <span
        className={`font-display text-[21px] font-bold tracking-[-0.03em] ${
          dark ? 'text-white' : 'text-[var(--ink)]'
        }`}
      >
        TillFX
      </span>
    </Link>
  );
}
