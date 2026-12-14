import type { SVGProps } from "react";

type P = SVGProps<SVGSVGElement> & { size?: number };

function base({ size = 24, ...props }: P, children: React.ReactNode) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      {children}
    </svg>
  );
}

export const StarIcon = (p: P) => base(p, <path d="M12 2.5l2.9 6.2 6.8.8-5 4.7 1.3 6.7L12 17.7l-6 3.2 1.3-6.7-5-4.7 6.8-.8L12 2.5z" fill="currentColor" stroke="none" />);
export const CheckIcon = (p: P) => base(p, <path d="M4 12.5l5 5L20 6.5" />);
export const LockIcon = (p: P) => base(p, <><rect x="4" y="10" width="16" height="10" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /></>);
export const BookIcon = (p: P) => base(p, <><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V4H6.5A2.5 2.5 0 0 0 4 6.5v13z" /><path d="M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5" /></>);
export const FlameIcon = (p: P) => base(p, <path d="M12 22c4.4 0 7-2.8 7-6.5 0-3-2-5.5-3.5-7C14 7 13 5.5 13 2c-3 2-5 5-5 8-1-.5-1.7-1.3-2-2.5C5.4 9 5 11 5 13.5 5 19.2 7.6 22 12 22z" fill="currentColor" stroke="none" />);
export const GemIcon = (p: P) => base(p, <path d="M6 3h12l3 5-9 13L3 8l3-5z" fill="currentColor" stroke="none" opacity="0.9" />);
export const HeartIcon = (p: P) => base(p, <path d="M12 21s-7.5-4.6-9.8-9C.7 8.9 2.4 5 5.9 5c2 0 3.4 1.1 4.1 2.3h4C14.7 6.1 16.1 5 18.1 5c3.5 0 5.2 3.9 3.7 7-2.3 4.4-9.8 9-9.8 9z" fill="currentColor" stroke="none" transform="scale(0.92) translate(1 1)" />);
export const TrophyIcon = (p: P) => base(p, <><path d="M8 21h8M12 17v4M7 4h10v6a5 5 0 0 1-10 0V4z" /><path d="M7 6H4a2 2 0 0 0 0 4h3M17 6h3a2 2 0 0 1 0 4h-3" /></>);
export const TargetIcon = (p: P) => base(p, <><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" /><circle cx="12" cy="12" r="1.5" fill="currentColor" /></>);
export const BagIcon = (p: P) => base(p, <><path d="M5 8h14l-1 13H6L5 8z" /><path d="M8.5 10V6a3.5 3.5 0 0 1 7 0v4" /></>);
export const UserIcon = (p: P) => base(p, <><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5" /></>);
export const GearIcon = (p: P) => base(p, <><circle cx="12" cy="12" r="3.2" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M19.1 4.9L17 7M7 17l-2.1 2.1" /></>);
export const HomeIcon = (p: P) => base(p, <path d="M3 11l9-8 9 8M5 9.5V21h14V9.5" />);
export const SpeakerIcon = (p: P) => base(p, <><path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor" stroke="none" /><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11" /></>);
export const MicIcon = (p: P) => base(p, <><rect x="9" y="2" width="6" height="12" rx="3" /><path d="M5 10a7 7 0 0 0 14 0M12 19v3" /></>);
export const XIcon = (p: P) => base(p, <path d="M5 5l14 14M19 5L5 19" />);
export const ChevronRightIcon = (p: P) => base(p, <path d="M9 5l7 7-7 7" />);
export const CrownIcon = (p: P) => base(p, <path d="M3 18h18M4 18l-1-9 5 4 4-7 4 7 5-4-1 9H4z" fill="currentColor" stroke="none" />);
export const OwlMark = ({ size = 40 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
    <rect x="6" y="8" width="36" height="34" rx="14" fill="#58cc02" />
    <path d="M10 10l4-5 3 5M31 10l4-5 3 5" stroke="#58a700" strokeWidth="3" strokeLinecap="round" fill="none" />
    <circle cx="17" cy="24" r="6" fill="#ffffff" />
    <circle cx="31" cy="24" r="6" fill="#ffffff" />
    <circle cx="17" cy="24" r="3" fill="#4b4b4b" />
    <circle cx="31" cy="24" r="3" fill="#4b4b4b" />
    <path d="M21 31h6l-3 4z" fill="#ffc800" />
    <path d="M14 38h20" stroke="#58a700" strokeWidth="3" strokeLinecap="round" />
  </svg>
);
