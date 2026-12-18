import React from 'react';

interface I9FitLogoProps {
  variant?: 'header' | 'watermark';
  className?: string;
}

/**
 * Custom vector athletic brand mark for i9FIT BANGU.
 * Features the signature vibrant yellow "9" (#FACC15) and bold condensed geometry.
 */
export const I9FitLogo: React.FC<I9FitLogoProps> = ({
  variant = 'header',
  className = '',
}) => {
  if (variant === 'watermark') {
    return (
      <div
        aria-hidden="true"
        className={`pointer-events-none select-none flex flex-col items-center justify-center ${className}`}
      >
        <svg
          viewBox="0 0 520 200"
          className="w-full max-w-[680px] opacity-[0.045]"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          {/* Letter i */}
          <rect x="44" y="34" width="24" height="22" rx="4" fill="#FFFFFF" />
          <path d="M40 68H68L62 152H34L40 68Z" fill="#FFFFFF" />
          {/* Signature Yellow 9 */}
          <path
            d="M112 34H178C194 34 204 44 202 60L192 138C190 148 182 154 170 154H98L104 128H160L164 104H112C96 104 86 94 88 78L92 54C94 42 102 34 112 34ZM120 60L116 82H166L170 60H120Z"
            fill="#FACC15"
          />
          {/* FIT */}
          <path d="M226 36H304L300 60H254L251 82H292L288 106H247L241 152H212L226 36Z" fill="#FFFFFF" />
          <path d="M320 36H349L335 152H306L320 36Z" fill="#FFFFFF" />
          <path d="M364 36H454L450 60H419L407 152H378L390 60H360L364 36Z" fill="#FFFFFF" />
          {/* BANGU bar */}
          <rect x="212" y="166" width="234" height="4" rx="2" fill="#FACC15" />
          <text
            x="329"
            y="192"
            textAnchor="middle"
            fill="#FFFFFF"
            fontFamily="Barlow Condensed, sans-serif"
            fontWeight="800"
            fontSize="24"
            letterSpacing="10"
          >
            BANGU
          </text>
        </svg>
      </div>
    );
  }

  return (
    <div className={`flex items-center gap-3 select-none ${className}`}>
      <div className="relative flex items-center justify-center w-11 h-11 rounded-lg bg-[#161616] border border-white/10 shrink-0">
        <svg
          viewBox="0 0 64 64"
          className="w-8 h-8"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          {/* Stylized i */}
          <rect x="10" y="14" width="7" height="7" rx="1.5" fill="#FFFFFF" />
          <path d="M9.5 24.5H17L15 50H7.5L9.5 24.5Z" fill="#FFFFFF" />
          {/* Stylized Yellow 9 */}
          <path
            d="M27 13H49C53.5 13 56.5 16 55.8 20.5L52.2 44.5C51.6 48 48.8 50 45 50H23L25 42H43.5L45 34.5H27C22.5 34.5 19.5 31.5 20.2 27L21.5 19.5C22.1 15.5 24.2 13 27 13ZM29.5 20.5L28.3 27.5H46L47.1 20.5H29.5Z"
            fill="#FACC15"
          />
        </svg>
      </div>
      <div className="flex flex-col leading-none">
        <div className="flex items-baseline gap-1 font-display font-extrabold tracking-tight text-2xl text-white whitespace-nowrap">
          <span>i</span>
          <span className="text-[#FACC15]">9</span>
          <span>FIT</span>
          <span className="ml-1 text-base font-bold tracking-[0.16em] text-zinc-400">
            BANGU
          </span>
        </div>
        <span className="text-[11px] font-medium tracking-wide text-zinc-500 whitespace-nowrap">
          Sistema de Áudio da Recepção
        </span>
      </div>
    </div>
  );
};
