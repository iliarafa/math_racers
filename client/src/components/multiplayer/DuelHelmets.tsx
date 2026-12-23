function Helmet({ rival = false }: { rival?: boolean }) {
  return (
    <svg viewBox="0 0 160 135" className={rival ? "text-[#56edb3]" : "text-school-yellow"}>
      <g transform={rival ? "translate(160 0) scale(-1 1)" : undefined}>
        <path d="M10 62 1 61 8 44 23 40Z" fill="currentColor" />
        <path d="M13 89C7 80 6 62 12 47 20 23 42 8 73 8c31 0 53 14 65 38l-4 8 11 30 8 16-8 15-37 9-58-12-26-10Z" fill="currentColor" />
        <path d="M12 80C27 87 47 81 69 68l14-8 14 18-23 15-40 9-14-5Z" fill="#f5f8ff" />
        <path d="M8 64C34 69 58 59 90 40L125 30l10 13-49 23C54 87 26 92 14 91Q8 81 8 64Z" fill="#131d2b" />
        <path d="M11 69C26 70 44 67 63 59L55 68C42 74 23 77 12 77Z" fill="currentColor" />
        <path d="M41 23C66 10 102 14 120 34L89 37 73 26 60 26 77 40 66 45 48 30 31 31Z" fill="#fafcff" />
        <path d="M55 11 64 6 91 7 104 15 90 14 86 11Z" fill="#283345" />
        <path d="m94 35-11-9 21 2 9 4Z" fill="#131d2b" />
        <path d="M26 100 56 92l21-12 13 8 26 6-42 9 39 10 39-13-5 12-39 12-53-10Z" fill="#142032" />
        <path d="M41 103 75 94l12 2-28 7 47 14 31-4-29 8Z" fill="currentColor" />
        <path d="M73 48Q110 33 138 42l4 7-3 5 6 28-8 5-34-5-13-7-15-9-7-6Z" fill="#070d18" stroke="#121b29" strokeWidth="3" strokeLinejoin="round" />
        <path d="M82 52q25-12 56-8l-1 5q-23-1-51 9Z" fill="#a9bccb" />
        <path d="M87 58q25-11 49-7l5 27-28-3-13-6Z" fill="#25394e" />
        <path d="m112 51 11-1-13 21-7-3Zm15-1 4 1-12 23-4-1Z" fill="#8eaabd" opacity=".5" />
        <path d="M89 64 103 72 141 78 137 81 104 77Z" fill="currentColor" opacity=".68" />
        <circle cx="73" cy="59" r="12" fill="#101824" />
        <circle cx="73" cy="59" r="8" fill="#475e73" />
        <circle cx="73" cy="59" r="4" fill="#0a121f" />
        <path d="M70 61 76 57" stroke="#dae9f5" strokeWidth="1.6" />
        <path d="m118 92 28-5 3 8-21 7-10-4Z" fill="#101928" />
        <path d="m123 94 21-4m-17 7 18-4" stroke="currentColor" strokeWidth="1.6" />
        <path d="M50 112 109 124 145 114 140 120 109 129 49 117 23 106 23 101Z" fill="#3c4e64" />
        <path d="M22 42 32 37 43 38 33 47 19 51Z" fill="#111e2c" />
        <path d="M22 46 31 42 36 42" fill="none" stroke="currentColor" strokeWidth="2" />
      </g>
    </svg>
  );
}

export function DuelHelmets() {
  return (
    <div className="duel-helmets" aria-hidden="true">
      <Helmet />
      <strong>VS</strong>
      <Helmet rival />
    </div>
  );
}
