"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

export const SPRING_EASE = [0.22, 1, 0.36, 1] as const;

export const TACTILE_SPRING = {
  type: "spring",
  stiffness: 420,
  damping: 32,
  mass: 0.8,
} as const;

export interface MotionRevealProps extends React.HTMLAttributes<HTMLDivElement> {
  readonly delay?: number;
  readonly distance?: number;
  readonly once?: boolean;
}

/**
 * Lightweight CSS-composited entrance keeping above-the-fold paint immediate (opacity 1 default).
 */
export function MotionReveal({
  children,
  className,
  style,
  delay = 0,
  distance,
  once,
  ...props
}: MotionRevealProps) {
  void distance;
  void once;
  return (
    <div
      className={cn("css-reveal", className)}
      style={delay ? { ...style, animationDelay: `${delay}s` } : style}
      {...props}
    >
      {children}
    </div>
  );
}

export interface MotionStaggerGridProps extends React.HTMLAttributes<HTMLDivElement> {
  readonly stagger?: number;
}

export function MotionStaggerGrid({
  children,
  className,
  stagger,
  ...props
}: MotionStaggerGridProps) {
  void stagger;
  return (
    <div className={className} {...props}>
      {children}
    </div>
  );
}

export function MotionStaggerCard({
  children,
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("min-w-0 hover-lift-card", className)}
      {...props}
    >
      {children}
    </div>
  );
}

export interface MotionMetricBarProps {
  readonly percentage: number;
  readonly barClassName?: string;
  readonly trackClassName?: string;
}

/**
 * Compositor-only (`scaleX`) fill bar anchored to RTL inline-start (`right center`).
 */
export function MotionMetricBar({
  percentage,
  barClassName,
  trackClassName,
}: MotionMetricBarProps) {
  const clamped = Math.max(0, Math.min(100, percentage)) / 100;

  return (
    <div
      className={cn(
        "h-2.5 w-full overflow-hidden rounded-full bg-slate-200/85 dark:bg-slate-800",
        trackClassName
      )}
    >
      <div
        style={{
          transform: `scaleX(${clamped})`,
          transformOrigin: "right center",
          transition: "transform 0.45s cubic-bezier(0.22, 1, 0.36, 1)",
        }}
        className={cn("h-full w-full rounded-full", barClassName)}
      />
    </div>
  );
}

export interface AnimatedTabOption<T extends string = string> {
  readonly id: T;
  readonly label: string;
  readonly badge?: string;
}

export interface AnimatedFilterTabsProps<T extends string = string> {
  readonly options: readonly AnimatedTabOption<T>[];
  readonly value: T;
  readonly onChange: (value: T) => void;
  readonly layoutId: string;
  readonly ariaLabel: string;
  readonly activePillClassName?: string;
  readonly className?: string;
}

/**
 * Zero-overhead segmented pill tabs using native CSS transitions.
 */
export function AnimatedFilterTabs<T extends string = string>({
  options,
  value,
  onChange,
  ariaLabel,
  activePillClassName,
  className,
}: AnimatedFilterTabsProps<T>) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={cn(
        "inline-flex max-w-full items-center gap-1 overflow-x-auto no-scrollbar rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-sunken)] p-1.5",
        className
      )}
    >
      {options.map((opt) => {
        const isActive = opt.id === value;
        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => onChange(opt.id)}
            className={cn(
              "relative inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl px-4 text-sm font-bold whitespace-nowrap transition-colors duration-150 cursor-pointer select-none",
              isActive
                ? "text-white"
                : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            )}
          >
            {isActive && (
              <span
                aria-hidden="true"
                className={cn(
                  "absolute inset-0 rounded-xl bg-[#254EDB] shadow-sm dark:bg-blue-600",
                  activePillClassName
                )}
              />
            )}
            <span className="relative z-10">{opt.label}</span>
            {opt.badge && (
              <span
                className={cn(
                  "relative z-10 rounded-full px-2 py-0.5 text-xs tabular-nums",
                  isActive
                    ? "bg-white/20 text-white"
                    : "bg-[var(--bg-surface)] text-[var(--text-muted)]"
                )}
              >
                {opt.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
