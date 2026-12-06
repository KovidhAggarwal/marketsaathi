import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { cx } from "./cx";
import { Icon, type IconName } from "./Icon";

export type ButtonVariant = "primary" | "dark" | "ghost" | "soft" | "plain";
export type ButtonSize = "sm" | "md" | "lg";

/** Class string for anything that should look like a button (links, summary, labels). */
export function buttonClass(variant: ButtonVariant = "primary", size: ButtonSize = "md", className?: string) {
  return cx("btn", `btn-${variant}`, size !== "md" && `btn-${size}`, className);
}

type Common = { variant?: ButtonVariant; size?: ButtonSize; icon?: IconName; iconRight?: IconName; children?: ReactNode };

export function Button({ variant, size, icon, iconRight, className, children, ...rest }: Common & ComponentProps<"button">) {
  return (
    <button className={buttonClass(variant, size, className)} {...rest}>
      {icon && <Icon name={icon} size={size === "sm" ? 15 : 17} />}
      {children}
      {iconRight && <Icon name={iconRight} size={size === "sm" ? 15 : 17} />}
    </button>
  );
}

export function ButtonLink({ variant, size, icon, iconRight, className, children, ...rest }: Common & ComponentProps<typeof Link>) {
  return (
    <Link className={buttonClass(variant, size, className)} {...rest}>
      {icon && <Icon name={icon} size={size === "sm" ? 15 : 17} />}
      {children}
      {iconRight && <Icon name={iconRight} size={size === "sm" ? 15 : 17} />}
    </Link>
  );
}

/** Small inline spinner that inherits the text colour. */
export function Spinner({ className }: { className?: string }) {
  return (
    <span
      className={cx("inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent opacity-80", className)}
      role="status"
      aria-label="Working"
    />
  );
}
