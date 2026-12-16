import { useId, type ReactNode } from 'react';
import './LiquidGlass.css';

type LiquidGlassProps = {
  children: ReactNode;
  className?: string;
  theme?: 'light';
};

export default function LiquidGlass({ children, className, theme }: LiquidGlassProps) {
  const edgeFilter = useId();

  return (
    <div className={className ? `liquid-glass ${className}` : 'liquid-glass'} data-glass-theme={theme}>
      <svg className="liquid-glass-edge" width="72" height="28" viewBox="0 0 72 28" aria-hidden="true" focusable="false">
        <defs>
          <filter id={edgeFilter} x="0" y="0" width="72" height="28" filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
            <feTurbulence type="fractalNoise" baseFrequency="0.045 0.1" numOctaves="1" seed="3" result="edgeNoise" />
            <feDisplacementMap in="SourceGraphic" in2="edgeNoise" scale="3.5" xChannelSelector="R" yChannelSelector="G" />
          </filter>
        </defs>
        <path d="M3 25C8 10 17 4 32 4H68" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" filter={`url(#${edgeFilter})`} />
      </svg>
      {children}
    </div>
  );
}
