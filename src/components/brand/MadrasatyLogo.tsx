import Image from "next/image";
import { cn } from "@/lib/utils";

export interface MadrasatyLogoProps {
  readonly size?: "sm" | "md" | "lg";
  readonly showWordmark?: boolean;
  readonly showSubtitle?: boolean;
  readonly className?: string;
}

const SIZE_MAP = {
  sm: { box: "h-10 w-10", imgPx: 40, title: "text-lg", sub: "text-[11px]" },
  md: { box: "h-11 w-11", imgPx: 44, title: "text-xl", sub: "text-xs" },
  lg: { box: "h-14 w-14", imgPx: 56, title: "text-2xl", sub: "text-sm" },
} as const;

/**
 * Official Madrasaty (منصة مدرستي) circular emblem mark and Arabic lockup
 * built around the brand Royal Navy (#011738) and Metallic Gold (#E6A82A) palette.
 */
export function MadrasatyLogo({
  size = "md",
  showWordmark = true,
  showSubtitle = false,
  className,
}: MadrasatyLogoProps) {
  const dims = SIZE_MAP[size];

  return (
    <span className={cn("inline-flex items-center gap-3 select-none", className)}>
      <span
        className={cn(
          "inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#011738]/5 p-0.5 shadow-sm ring-1 ring-[#C98718]/45 dark:bg-[#011738] dark:ring-[#F8C647]/55",
          dims.box
        )}
        aria-hidden="true"
      >
        <Image
          src="/images/madrasaty-mark.webp"
          alt="شعار منصة مدرستي"
          width={dims.imgPx}
          height={dims.imgPx}
          priority
          className="h-full w-full rounded-full object-contain"
        />
      </span>

      {showWordmark && (
        <span className="flex flex-col leading-tight">
          <span
            className={cn(
              "font-extrabold text-[#011738] dark:text-[#F2F6FC]",
              dims.title
            )}
          >
            منصة مدرستي
          </span>
          {showSubtitle && (
            <span
              className={cn(
                "font-semibold text-[#8F5B04] dark:text-[#F8C647]",
                dims.sub
              )}
            >
              تعلم .. تطور .. تحقق مستقبلك
            </span>
          )}
        </span>
      )}
    </span>
  );
}
