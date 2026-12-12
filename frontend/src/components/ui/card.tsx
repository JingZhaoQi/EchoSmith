// Glass panel. `hero` marks the one panel on screen that carries colour (the finished result).
import { cn } from "../../lib/utils";

interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  hero?: boolean;
}

export function Card({ className, hero = false, ...props }: CardProps): JSX.Element {
  return (
    <div
      className={cn(
        "liquid-panel p-3 space-y-3 transition-shadow duration-base ease-fluid",
        hero && "liquid-panel-hero",
        className
      )}
      {...props}
    />
  );
}
