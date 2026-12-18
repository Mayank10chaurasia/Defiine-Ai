import React from 'react';
import { Play, Square } from 'lucide-react';
import aiInterviewerOrbImg from '../../assets/editorial/ai-interviewer-orb.webp';
import candidateVoiceStudioImg from '../../assets/editorial/candidate-voice-studio.webp';
import companyHrBannerImg from '../../assets/editorial/company-hr-banner.webp';
import heroInterviewStageImg from '../../assets/editorial/hero-interview-stage.webp';
import hiringWorkspaceNetworkImg from '../../assets/editorial/hiring-workspace-network.webp';
import recruiterInsightsVisualImg from '../../assets/editorial/recruiter-insights-visual.webp';
import resumeIntelligenceImg from '../../assets/editorial/resume-intelligence.webp';
import applicationReviewEditorialImg from '../../assets/editorial/application-review-editorial.webp';
import structuredConversationEditorialImg from '../../assets/editorial/structured-conversation-editorial.webp';
import type { CandidateStatus } from '../../types/domain';

export {
  applicationReviewEditorialImg,
  structuredConversationEditorialImg,
  aiInterviewerOrbImg,
  candidateVoiceStudioImg,
  companyHrBannerImg,
  heroInterviewStageImg,
  hiringWorkspaceNetworkImg,
  recruiterInsightsVisualImg,
  resumeIntelligenceImg,
};

export const BRAND_ASSETS = {
  heroInterviewStage: heroInterviewStageImg,
  aiInterviewerOrb: aiInterviewerOrbImg,
  candidateVoiceStudio: candidateVoiceStudioImg,
  companyHrBanner: companyHrBannerImg,
  recruiterInsightsVisual: recruiterInsightsVisualImg,
  resumeIntelligence: resumeIntelligenceImg,
  hiringWorkspaceNetwork: hiringWorkspaceNetworkImg,
} as const;

export function DefineLogo({
  size = 'md',
  showSubtitle = false,
}: {
  size?: 'sm' | 'md' | 'lg';
  showSubtitle?: boolean;
}) {
  const markSize =
    size === 'sm' ? 'h-8 w-8' : size === 'lg' ? 'h-11 w-11' : 'h-9 w-9';
  const textSize =
    size === 'sm' ? 'text-lg' : size === 'lg' ? 'text-2xl' : 'text-xl';

  return (
    <span className="define-brand-lockup inline-flex items-center gap-2.5 select-none">
      <svg
        className={`${markSize} define-brand-mark shrink-0`}
        viewBox="0 0 100 100"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        focusable="false"
        width={100}
        height={100}
      >
        <path d="M22.1 80.8 A43 43 0 1 1 30.7 86.4 L10.5 94.5 Z" fill="none" stroke="currentColor" strokeWidth="7" strokeLinejoin="round" />
        <path d="M24 55 C27 69 38 77 50 77 C62 77 73 69 76 55 M50 77 V90" fill="none" stroke="currentColor" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
        <g className="define-brand-wave">
          <rect x="20.5" y="35" width="7" height="12" rx="3.5" />
          <rect x="33.5" y="27" width="7" height="28" rx="3.5" />
          <rect x="46.5" y="17" width="7" height="48" rx="3.5" />
          <rect x="59.5" y="27" width="7" height="28" rx="3.5" />
          <rect x="72.5" y="35" width="7" height="12" rx="3.5" />
        </g>
      </svg>
      <span className="flex flex-col leading-none">
        <span
          data-testid="brand-wordmark"
          className={`define-brand-wordmark ${textSize} font-bold text-[#231a1b]`}
        >
          Define<span className="text-[#ab2732]">.ai</span>
        </span>
        {showSubtitle && (
          <span className="font-mono text-[10px] font-medium tracking-[0.14em] uppercase text-[#705b5d] mt-0.5">
            Voice &amp; TTS Hiring Studio
          </span>
        )}
      </span>
    </span>
  );
}

export interface GradientButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'orchid' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
  children: React.ReactNode;
}

export function GradientButton({
  variant = 'primary',
  size = 'md',
  className = '',
  children,
  type = 'button',
  ...rest
}: GradientButtonProps) {
  const sizeClasses =
    size === 'sm'
      ? 'px-3.5 py-2 text-xs'
      : size === 'lg'
        ? 'px-6 py-3.5 text-base'
        : 'px-5 py-2.5 text-sm';

  const variantClasses =
    variant === 'primary'
      ? 'bg-[#aa2630] hover:bg-[#8c1c25] text-white shadow-[0_6px_18px_-8px_rgba(170,38,48,0.55),inset_0_1px_0_rgba(255,255,255,0.22)] border border-[#aa2630]'
      : variant === 'orchid'
        ? 'coral-orchid-pill text-[#281a1c] hover:opacity-95 border border-[#c5a09b]/55 shadow-[0_6px_16px_-10px_rgba(40,26,28,0.25),inset_0_1px_0_rgba(255,255,255,0.45)]'
        : variant === 'secondary'
          ? 'bg-white hover:bg-[#f8f2f0] text-[#281a1c] border border-[#c5a09b]/45 shadow-[0_2px_8px_-4px_rgba(40,26,28,0.08),inset_0_1px_0_rgba(255,255,255,0.9)]'
          : 'bg-transparent hover:bg-[#eee5e2]/70 text-[#281a1c] border border-transparent';

  return (
    <button
      type={type}
      className={`define-button inline-flex items-center justify-center gap-2 rounded-[8px] font-semibold tracking-[-0.01em] transition-all duration-200 hover:-translate-y-[1px] active:translate-y-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:translate-y-0 ${sizeClasses} ${variantClasses} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}

export type StatusLabel = CandidateStatus | 'Open' | 'Draft' | 'In review' | 'Interview' | 'Scheduled' | 'Pending' | 'Completed' | 'Invited';

const STATUS_STYLES: Record<StatusLabel, string> = {
  New: 'text-[#705b5d]',
  'Screening passed': 'text-[#166534]',
  Hired: 'text-[#166534]',
  'AI Interviewed': 'text-[#a54823]',
  Shortlisted: 'text-[#633469]',
  Advanced: 'text-[#166534]',
  Rejected: 'text-[#b91c1c]',
  Open: 'text-[#166534]',
  Draft: 'text-[#705b5d]',
  'In review': 'text-[#633469]',
  Interview: 'text-[#86451d]',
  Scheduled: 'text-[#633469]',
  Pending: 'text-[#9a4f16]',
  Completed: 'text-[#166534]',
  Invited: 'text-[#633469]',
};

/** Informational status labels have no decorative badge background or border. */
export function StatusPill({ status }: { status: StatusLabel }) {
  return (
    <span data-stage={status} className={`inline-block text-[13px] font-semibold whitespace-nowrap ${STATUS_STYLES[status]}`}>
      {status}
    </span>
  );
}

/** A consistent, unboxed play/stop control for voice samples and transcript replay. */
export function AudioPreviewButton({
  active, label, activeLabel, onClick, disabled = false,
}: {
  active: boolean;
  label: string;
  activeLabel: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  const PlaybackIcon = active ? Square : Play;
  return (
    <button
      type="button"
      className="audio-preview-control"
      aria-pressed={active}
      disabled={disabled}
      onClick={onClick}
    >
      <PlaybackIcon size={17} strokeWidth={1.9} aria-hidden="true" />
      {active ? activeLabel : label}
    </button>
  );
}

export function WaveformVisualizer({
  active = false,
  variant = 'ai',
  barCount = 12,
  className = '',
}: {
  active?: boolean;
  variant?: 'ai' | 'candidate' | 'idle';
  barCount?: number;
  className?: string;
}) {
  const heights = [38, 66, 92, 54, 80, 100, 62, 86, 48, 74, 90, 44];
  // Silence has no decorative waveform; activity gets one quiet, consistent color.
  if (!active) return null;

  return (
    <div
      className={`relative inline-flex items-center gap-[3px] h-8 ${className} ${variant === 'candidate' ? 'text-[#633469]' : 'text-[#aa2630]'}`}
      aria-hidden="true"
    >
      {Array.from({ length: barCount }).map((_, idx) => (
        <span
          key={idx}
          className="w-[2px] rounded-sm bg-current animate-wave-bar"
          style={{
            height: `${heights[idx % heights.length]}%`,
            animationDelay: `${(idx % 6) * 90}ms`,
          }}
        />
      ))}
    </div>
  );
}

export function SectionContainer({
  id,
  className = '',
  children,
}: {
  id?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section
      id={id}
      className={`mx-auto w-full max-w-[1600px] px-5 sm:px-8 lg:px-12 xl:px-16 ${className}`}
    >
      {children}
    </section>
  );
}
