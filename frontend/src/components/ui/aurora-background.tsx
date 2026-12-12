// App backdrop: the soft four-glow light field the glass panels refract (see --ambient-light-field).
import React, { ReactNode } from "react";

interface AuroraBackgroundProps {
  children?: ReactNode;
  className?: string;
}

export const AuroraBackground: React.FC<AuroraBackgroundProps> = ({ children, className = "" }) => {
  return (
    <div className={`app-material-bg relative overflow-hidden ${className}`}>
      <div className="relative z-10 h-full">{children}</div>
    </div>
  );
};
