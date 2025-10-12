import type { CSSProperties } from "react";
import type { SelectHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

const chevronDataUrl =
  "data:image/svg+xml,%3csvg xmlns='http://www.w3.org/2000/svg' fill='none' viewBox='0 0 20 20' stroke='%231c74ff' stroke-width='1.5'%3e%3cpath stroke-linecap='round' stroke-linejoin='round' d='M6 8l4 4 4-4'/%3e%3c/svg%3e";

export function Select({ className, children, style, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  const mergedStyle: CSSProperties = {
    backgroundImage: `url("${chevronDataUrl}")`,
    ...style
  };

  return (
    <select
      style={mergedStyle}
      className={cn(
        "w-full appearance-none rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm transition placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-100 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400",
        "bg-[length:1rem] bg-[right_0.75rem_center] bg-no-repeat pr-10",
        className
      )}
      {...props}
    >
      {children}
    </select>
  );
}
