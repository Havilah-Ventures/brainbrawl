/** The crown, as on the podium (design guide §20). Decorative: words always say who holds it. */
export function CrownIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 16" aria-hidden="true">
      <path
        d="M2 5l5 4 5-8 5 8 5-4-2 10H4z"
        fill="#FFC53D"
        stroke="#060918"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </svg>
  );
}
