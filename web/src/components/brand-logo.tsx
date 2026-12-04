import Link from 'next/link';

export function BrandLogo({
  dark = false,
  href = '/',
}: {
  dark?: boolean;
  href?: string;
}) {
  return (
    <Link href={href} className="group inline-flex items-center gap-2.5">
      <svg
        width="36"
        height="36"
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="shrink-0 transition-transform duration-200 group-hover:scale-[1.03]"
        aria-hidden="true"
      >
        <rect
          width="36"
          height="36"
          rx="10"
          className={dark ? 'fill-[#35d07f]' : 'fill-[#111514] tillfx-logo-bg'}
        />
        <path
          d="M9.5 12.5H26.5M18 12.5V25.5M13.5 18.5H23"
          className={dark ? 'stroke-[#03201a]' : 'stroke-white tillfx-logo-glyph'}
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <span
        className={`font-display text-[24px] font-bold leading-none tracking-[-0.04em] ${
          dark ? 'text-white' : 'text-[var(--ink)]'
        }`}
      >
        TillFX<span className="text-[var(--brand)]">.</span>
      </span>
    </Link>
  );
}
