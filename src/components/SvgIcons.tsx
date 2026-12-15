import React from 'react';
import { PowerUpKind } from '../game/types';

export const VoltBreakerLogo: React.FC<{ className?: string }> = ({ className = '' }) => (
  <svg
    viewBox="0 0 540 132"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    role="img"
    aria-label="Volt Breaker"
  >
    {/* Subtle geometric prism chevron emblem */}
    <path
      d="M270 6L288 22L270 38L252 22L270 6Z"
      fill="#0B1326"
      stroke="#22D3EE"
      strokeWidth="2.5"
    />
    <path d="M270 13L279 22L270 31L261 22L270 13Z" fill="#67E8F9" />
    <path d="M128 22H238" stroke="#1E3A5F" strokeWidth="2" />
    <path d="M188 22H238" stroke="#22D3EE" strokeWidth="2" />
    <path d="M302 22H412" stroke="#1E3A5F" strokeWidth="2" />
    <path d="M302 22H352" stroke="#22D3EE" strokeWidth="2" />

    {/* Primary kinetic display lockup with dark outer stroke for crisp contrast */}
    <text
      x="270"
      y="96"
      textAnchor="middle"
      fill="#F8FAFC"
      stroke="#060811"
      strokeWidth="8"
      paintOrder="stroke fill"
      style={{
        fontFamily: '"Barlow Condensed", system-ui, sans-serif',
        fontWeight: 800,
        fontStyle: 'italic',
        fontSize: '74px',
        letterSpacing: '0.07em',
      }}
    >
      VOLT <tspan fill="#22D3EE">BREAKER</tspan>
    </text>

    {/* Architectural baseline rail */}
    <path d="M84 114H456" stroke="#1E293B" strokeWidth="2" />
    <path d="M206 114H334" stroke="#F59E0B" strokeWidth="3" />
    <rect x="80" y="111" width="6" height="6" fill="#22D3EE" />
    <rect x="454" y="111" width="6" height="6" fill="#22D3EE" />
  </svg>
);

export const VitalitySocketIcon: React.FC<{
  state: 'full' | 'critical' | 'empty';
  className?: string;
}> = ({ state, className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    {/* Dark outer chamfered silhouette */}
    <path
      d="M12 2.5L20.5 7.5V16.5L12 21.5L3.5 16.5V7.5L12 2.5Z"
      fill="#070B16"
      stroke={
        state === 'full'
          ? '#22D3EE'
          : state === 'critical'
            ? '#FB7185'
            : '#334155'
      }
      strokeWidth="2"
    />
    {state === 'full' && (
      <>
        <path d="M12 6.2L17 9.2V14.8L12 17.8L7 14.8V9.2L12 6.2Z" fill="#22D3EE" />
        <path d="M12 6.2L17 9.2L12 11.5L7 9.2L12 6.2Z" fill="#A5F3FC" />
      </>
    )}
    {state === 'critical' && (
      <>
        <path d="M12 6.5L16.5 9.2V14.8L12 17.5L7.5 14.8V9.2L12 6.5Z" fill="#F43F5E" />
        {/* Cracked fracture line */}
        <path d="M10.5 7.5L13 11.5L11 13.5L13.5 16.5" stroke="#060811" strokeWidth="1.8" />
      </>
    )}
    {state === 'empty' && (
      <path
        d="M12 7.5L16 9.8V14.2L12 16.5L8 14.2V9.8L12 7.5Z"
        stroke="#1E293B"
        strokeWidth="1.5"
      />
    )}
  </svg>
);

export const PowerUpIcon: React.FC<{
  kind: Exclude<PowerUpKind, 'multiball' | 'life'>;
  className?: string;
}> = ({ kind, className = 'w-4 h-4' }) => {
  if (kind === 'laser') {
    return (
      <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
        <rect x="4" y="4" width="4" height="16" rx="1.5" fill="#34D399" />
        <rect x="16" y="4" width="4" height="16" rx="1.5" fill="#34D399" />
        <rect x="5" y="6" width="2" height="12" fill="#ECFDF5" />
        <rect x="17" y="6" width="2" height="12" fill="#ECFDF5" />
      </svg>
    );
  }
  if (kind === 'wide') {
    return (
      <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
        <path
          d="M2 12L7 7V10H17V7L22 12L17 17V14H7V17L2 12Z"
          fill="#F59E0B"
          stroke="#060811"
          strokeWidth="1.2"
        />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path
        d="M13 2L4 14H11L10 22L20 10H13L13 2Z"
        fill="#E879F9"
        stroke="#060811"
        strokeWidth="1.2"
      />
    </svg>
  );
};

export const SoundIcon: React.FC<{ muted: boolean; className?: string }> = ({
  muted,
  className = 'w-4 h-4',
}) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M4 9.5H8.5L14 5V19L8.5 14.5H4V9.5Z"
      fill="currentColor"
    />
    {muted ? (
      <path
        d="M17 9L22 15M22 9L17 15"
        stroke="#FB7185"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    ) : (
      <>
        <path
          d="M17.2 8.8C18.5 10.2 18.5 13.8 17.2 15.2"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <path
          d="M19.8 6.4C22.2 9.1 22.2 14.9 19.8 17.6"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </>
    )}
  </svg>
);

export const PauseIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <rect x="6" y="5" width="4.5" height="14" rx="1" fill="currentColor" />
    <rect x="13.5" y="5" width="4.5" height="14" rx="1" fill="currentColor" />
  </svg>
);

export const RestartIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M19.5 12A7.5 7.5 0 1 1 17.2 6.6"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
    />
    <path
      d="M17.5 3.5V7.5H13.5"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export const TrophyIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M7 4H17V10C17 12.8 14.8 15 12 15C9.2 15 7 12.8 7 10V4Z"
      stroke="currentColor"
      strokeWidth="2"
    />
    <path d="M7 6H4V9C4 10.6 5.2 11.8 7 12" stroke="currentColor" strokeWidth="1.8" />
    <path d="M17 6H20V9C20 10.6 18.8 11.8 17 12" stroke="currentColor" strokeWidth="1.8" />
    <path d="M12 15V19M8.5 19H15.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
  </svg>
);
