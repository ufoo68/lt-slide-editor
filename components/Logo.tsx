import Link from "next/link";
import Image from "next/image";

type LogoProps = {
  href?: string;
  size?: "md" | "lg";
};

export function Logo({ href = "/", size = "md" }: LogoProps) {
  const large = size === "lg";

  const content = (
    <span className={`inline-flex min-w-0 text-foreground ${large ? "flex-col items-start gap-6" : "items-center gap-3"}`}>
      <Image
        alt=""
        aria-hidden="true"
        src="/lt-slide-editor-icon.svg"
        width={large ? 88 : 40}
        height={large ? 88 : 40}
        className={`shrink-0 ${large ? "h-[88px] w-[88px]" : "h-10 w-10"}`}
        unoptimized
      />
      <span className={`grid min-w-0 ${large ? "gap-4" : "gap-1"}`}>
        <span className={large ? "text-4xl font-bold leading-[1.08] tracking-[-0.045em] sm:text-5xl md:text-6xl" : "truncate text-base font-semibold leading-tight tracking-tight sm:text-lg"}>
          LT Slide Editor
        </span>
        <span className={`font-medium uppercase text-mint ${large ? "text-[0.65rem] leading-relaxed tracking-[0.26em] sm:text-xs" : "truncate text-[0.55rem] leading-normal tracking-[0.18em]"}`}>
          Markdown Deck Studio
        </span>
      </span>
    </span>
  );

  if (!href) {
    return content;
  }

  return (
    <Link aria-label="LT Slide Editor" href={href}>
      {content}
    </Link>
  );
}
