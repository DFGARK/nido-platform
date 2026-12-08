import Image from "next/image";
import { cn } from "@/lib/cn";

type Scene = "playroom" | "cafe" | "celebrate" | "space" | "coffee" | "food";
const tones: Record<Scene, [string, string, string]> = {
  playroom: ["#dfe6d6", "#a9b99d", "#e8cb8c"],
  cafe: ["#efe4d3", "#665344", "#dcd0bb"],
  celebrate: ["#f3e0d9", "#e3bdb2", "#e8cb8c"],
  space: ["#ece6da", "#a9b99d", "#e3bdb2"],
  coffee: ["#eadccb", "#665344", "#e8cb8c"],
  food: ["#f2e6d0", "#e8cb8c", "#a9b99d"],
};

/** Illustration used while official photos are pending (never a third-party photo). */
function SceneArt({ scene }: { scene: Scene }) {
  const [bg, a, b] = tones[scene];
  return (
    <svg viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full" aria-hidden="true">
      <rect width="400" height="300" fill={bg} />
      {scene === "playroom" && (
        <g>
          <path d="M40 300V190a70 70 0 0 1 140 0v110" fill={a} opacity=".55" />
          <path d="M70 300v-95a40 40 0 0 1 80 0v95" fill={bg} />
          <circle cx="270" cy="210" r="46" fill={b} opacity=".8" />
          <rect x="300" y="120" width="60" height="60" rx="14" fill="#fffcf7" opacity=".7" />
          <path d="M210 300c10-50 40-70 90-70s70 30 80 70" fill={a} opacity=".35" />
        </g>
      )}
      {(scene === "cafe" || scene === "coffee") && (
        <g>
          <ellipse cx="200" cy="250" rx="130" ry="20" fill={b} opacity=".7" />
          <path d="M140 150h120v40a60 60 0 0 1-120 0z" fill="#fffcf7" />
          <path d="M260 160c30 0 30 40 0 40" fill="none" stroke="#fffcf7" strokeWidth="10" />
          <path d="M175 120c-10-14 10-24 0-38M205 120c-10-14 10-24 0-38M235 120c-10-14 10-24 0-38" stroke={a} strokeWidth="4" fill="none" strokeLinecap="round" opacity=".6" />
        </g>
      )}
      {scene === "food" && (
        <g>
          <circle cx="200" cy="170" r="90" fill="#fffcf7" />
          <circle cx="200" cy="170" r="64" fill={a} opacity=".55" />
          <circle cx="175" cy="150" r="12" fill="#e3bdb2" /><circle cx="220" cy="185" r="10" fill="#e3bdb2" /><circle cx="205" cy="140" r="8" fill={b} />
        </g>
      )}
      {scene === "celebrate" && (
        <g>
          <path d="M0 40c100 60 300 60 400 0" fill="none" stroke={a} strokeWidth="3" />
          {[40, 100, 160, 220, 280, 340].map((x, i) => (
            <path key={x} d={`M${x} ${58 + (i % 3) * 4}l18 0-9 26z`} fill={i % 2 ? b : a} />
          ))}
          <rect x="150" y="170" width="100" height="80" rx="10" fill="#fffcf7" />
          <rect x="150" y="196" width="100" height="10" fill={b} />
          <rect x="196" y="140" width="8" height="30" rx="3" fill={a} />
          <path d="M200 124c6 6 6 12 0 16-6-4-6-10 0-16z" fill={b} />
        </g>
      )}
      {scene === "space" && (
        <g>
          <rect x="40" y="70" width="140" height="180" rx="70" fill={a} opacity=".45" />
          <rect x="220" y="110" width="140" height="140" rx="20" fill="#fffcf7" opacity=".75" />
          <path d="M240 210h100M240 180h70" stroke={b} strokeWidth="8" strokeLinecap="round" />
        </g>
      )}
    </svg>
  );
}

export function PhotoFrame({
  src, alt, scene = "space", shape = "rounded", className, label, priority, sizes = "(max-width: 768px) 100vw, 50vw",
}: {
  src?: string | null; alt: string; scene?: Scene; shape?: "arch" | "rounded" | "blob" | "circle"; className?: string;
  label?: string; priority?: boolean; sizes?: string;
}) {
  const radius = {
    arch: "rounded-t-[999px] rounded-b-[28px]",
    rounded: "rounded-[28px]",
    blob: "rounded-[46%_54%_42%_58%/55%_45%_55%_45%]",
    circle: "rounded-full",
  }[shape];
  return (
    <figure className={cn(/\b(absolute|fixed)\b/.test(className ?? "") ? "" : "relative", "overflow-hidden bg-surface-muted", radius, className)}>
      {src ? (
        <Image src={src} alt={alt} fill sizes={sizes} priority={priority} className="object-cover" />
      ) : (
        <>
          <SceneArt scene={scene} />
          <span className="sr-only">{alt}</span>
          {label && (
            <figcaption className="absolute bottom-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-warm-white/85 px-3 py-1 text-[0.68rem] font-medium tracking-wide text-muted backdrop-blur-[2px]">
              {label}
            </figcaption>
          )}
        </>
      )}
    </figure>
  );
}
