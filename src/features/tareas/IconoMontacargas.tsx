interface Props {
  girando: boolean;
  size?: number;
}

export function IconoMontacargas({ girando, size = 28 }: Props) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 100 100"
      fill="none"
      width={size}
      height={size}
      className={girando ? "animate-spin-slow" : ""}
      style={{ transformOrigin: "50% 75%" }}
    >
      <rect x="10" y="55" width="55" height="30" rx="4" fill="#2563eb" />
      <rect x="20" y="30" width="30" height="25" fill="#1e40af" />
      <rect x="65" y="20" width="6" height="65" fill="#334155" />
      <rect x="65" y="75" width="25" height="6" fill="#334155" />
      <circle cx="25" cy="88" r="8" fill="#0f172a" />
      <circle cx="55" cy="88" r="8" fill="#0f172a" />
    </svg>
  );
}
