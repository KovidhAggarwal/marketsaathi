// Free logo concepts drawn as SVG from the brand name and palette: no image API needed.
// Users can download them and refine later.

function initials(name: string) {
  const words = name.replace(/[^a-zA-Z ]/g, " ").trim().split(/\s+/).filter(Boolean);
  return (words.length > 1 ? words[0][0] + words[1][0] : (words[0] ?? "M").slice(0, 2)).toUpperCase();
}

export function LogoConcept({
  name,
  colors,
  variant,
  font,
}: {
  name: string;
  colors: string[];
  variant: 0 | 1 | 2;
  font: string;
}) {
  const [c1, c2, c3, light, dark] = colors;
  const ini = initials(name);
  const id = `logo-${variant}-${ini}`;

  if (variant === 0) {
    // Round seal / stamp
    return (
      <svg viewBox="0 0 200 200" role="img" aria-label={`${name} seal logo`} id={id}>
        <circle cx="100" cy="100" r="96" fill={c1} />
        <circle cx="100" cy="100" r="80" fill="none" stroke={light} strokeWidth="2" strokeDasharray="4 4" />
        <text x="100" y="118" textAnchor="middle" fontFamily={font} fontSize="56" fontWeight="700" fill={light}>
          {ini}
        </text>
        <text x="100" y="152" textAnchor="middle" fontFamily="sans-serif" fontSize="12" letterSpacing="3" fill={c2}>
          SINCE {new Date().getFullYear()}
        </text>
      </svg>
    );
  }
  if (variant === 1) {
    // Leaf / chilli mark with wordmark
    return (
      <svg viewBox="0 0 200 200" role="img" aria-label={`${name} leaf logo`} id={id}>
        <rect width="200" height="200" rx="28" fill={light} />
        <path d="M100 30 C140 55 145 105 100 135 C55 105 60 55 100 30 Z" fill={c3} />
        <path d="M100 40 L100 130" stroke={light} strokeWidth="3" />
        <text x="100" y="172" textAnchor="middle" fontFamily={font} fontSize={name.length > 14 ? 15 : 20} fontWeight="700" fill={dark}>
          {name}
        </text>
      </svg>
    );
  }
  // Bold monogram tile
  return (
    <svg viewBox="0 0 200 200" role="img" aria-label={`${name} monogram logo`} id={id}>
      <rect width="200" height="200" rx="28" fill={dark} />
      <rect x="20" y="20" width="160" height="160" rx="18" fill="none" stroke={c2} strokeWidth="3" />
      <text x="100" y="125" textAnchor="middle" fontFamily={font} fontSize="72" fontWeight="700" fill={c2}>
        {ini}
      </text>
      <rect x="70" y="145" width="60" height="5" rx="2.5" fill={c1} />
    </svg>
  );
}
