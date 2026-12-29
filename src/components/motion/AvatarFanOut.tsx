import React, { useState } from 'react';

export interface FanAvatar {
  id: string;
  name: string;
  role: string;
  initials: string;
  accent: string;
}

interface AvatarFanOutProps {
  avatars: FanAvatar[];
  label?: string;
}

/**
 * Stacked circular avatars that smoothly fan apart horizontally on hover or keyboard focus.
 */
export default function AvatarFanOut({ avatars, label = 'Certified team' }: AvatarFanOutProps) {
  const [fanned, setFanned] = useState(false);

  return (
    <div
      tabIndex={0}
      role="group"
      aria-label={`${label}: ${avatars.map(a => `${a.name} (${a.role})`).join(', ')}`}
      onMouseEnter={() => setFanned(true)}
      onMouseLeave={() => setFanned(false)}
      onFocus={() => setFanned(true)}
      onBlur={() => setFanned(false)}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        position: 'relative',
        height: 40,
        width: fanned ? avatars.length * 42 : 36 + (avatars.length - 1) * 18,
        transition: 'width 0.26s cubic-bezier(0.16, 1, 0.3, 1)',
        cursor: 'pointer',
      }}
    >
      {avatars.map((avatar, idx) => {
        const left = fanned ? idx * 40 : idx * 18;
        const rot = fanned ? (idx - (avatars.length - 1) / 2) * 5 : 0;

        return (
          <div
            key={avatar.id}
            title={`${avatar.name} - ${avatar.role}`}
            style={{
              position: 'absolute',
              left,
              width: 36,
              height: 36,
              borderRadius: '50%',
              background: `linear-gradient(145deg, ${avatar.accent}, #0E121C)`,
              border: '2px solid var(--bg2)',
              boxShadow: fanned
                ? '0 8px 18px rgba(2, 5, 16, 0.65), inset 0 1px 0 rgba(255, 255, 255, 0.28)'
                : '0 3px 8px rgba(2, 5, 16, 0.55)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#F2F5FA',
              fontSize: 12,
              fontWeight: 800,
              letterSpacing: 0.4,
              zIndex: avatars.length - idx,
              transform: `rotate(${rot}deg) scale(${fanned ? 1.05 : 1})`,
              transition: 'left 0.26s cubic-bezier(0.16, 1, 0.3, 1), transform 0.26s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.24s ease',
            }}
          >
            {avatar.initials}
          </div>
        );
      })}
    </div>
  );
}
