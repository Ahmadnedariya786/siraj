import * as React from "react";
import * as ProgressPrimitive from "@radix-ui/react-progress";

import { cn } from "@/lib/utils";

const Progress = React.forwardRef<
  React.ElementRef<typeof ProgressPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof ProgressPrimitive.Root>
>(({ className, value, style, ...props }, ref) => {
  const clampedValue = Math.max(0, Math.min(100, Number(value) || 0));
  return (
    <ProgressPrimitive.Root
      ref={ref}
      className={cn(
        "relative flex items-stretch justify-start h-4 w-full overflow-hidden rounded-full border",
        className
      )}
      style={{
        backgroundColor: "var(--surface-2)",
        borderColor: "var(--border)",
        ...style,
      }}
      {...props}
    >
      <ProgressPrimitive.Indicator
        className="h-full rounded-full transition-[width] duration-300"
        style={{
          width: `${clampedValue}%`,
          backgroundColor: "var(--accent)",
        }}
      />
    </ProgressPrimitive.Root>
  );
});
Progress.displayName = ProgressPrimitive.Root.displayName;

export { Progress };
