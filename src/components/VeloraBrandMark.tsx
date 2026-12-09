import React from 'react';

interface VeloraBrandMarkProps {
  size?: 'sm' | 'md' | 'lg';
  lightOnDark?: boolean;
}

export const VeloraBrandMark: React.FC<VeloraBrandMarkProps> = ({
  size = 'md',
  lightOnDark = false,
}) => {
  const imgH = size === 'sm' ? 'h-7 sm:h-9' : size === 'lg' ? 'h-16' : 'h-11';
  const titleClass =
    size === 'sm'
      ? 'text-base sm:text-lg tracking-[0.1em] sm:tracking-[0.14em]'
      : size === 'lg'
        ? 'text-2xl tracking-[0.18em]'
        : 'text-xl tracking-[0.16em]';

  return (
    <span className="inline-flex items-center gap-1.5 sm:gap-2.5 select-none">
      <img
        src="/velora-mark.png"
        alt=""
        aria-hidden="true"
        draggable={false}
        className={`${imgH} w-auto shrink-0 object-contain`}
      />
      <span className="flex flex-col leading-none text-right">
        <span
          className={`font-editorial font-semibold ${titleClass} ${
            lightOnDark ? 'text-white' : 'text-[#5B3278]'
          }`}
        >
          VÉLORA
        </span>
        <span
          className={`text-[10px] font-medium tracking-wide mt-0.5 ${
            lightOnDark ? 'text-white/80' : 'text-[#7C678D]'
          }`}
        >
          كل تفاصيل فرحتك
        </span>
      </span>
    </span>
  );
};
