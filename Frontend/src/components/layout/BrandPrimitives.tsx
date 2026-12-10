import React from 'react';
import aiInterviewerOrbImg from '../../assets/ai-interviewer-orb.png';
import candidateVoiceStudioImg from '../../assets/candidate-voice-studio.png';
import companyHrBannerImg from '../../assets/company-hr-banner.png';
import companyOnboardingBannerImg from '../../assets/company-onboarding-banner.jpg';
import heroInterviewStageImg from '../../assets/hero-interview-stage.png';
import hiringWorkspaceNetworkImg from '../../assets/hiring-workspace-network.png';
import recruiterInsightsVisualImg from '../../assets/recruiter-insights-visual.png';
import resumeIntelligenceImg from '../../assets/resume-intelligence.png';
import type { CandidateStatus } from '../../types/domain';

export {
  aiInterviewerOrbImg,
  candidateVoiceStudioImg,
  companyHrBannerImg,
  companyOnboardingBannerImg,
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
  companyOnboardingBanner: companyOnboardingBannerImg,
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
    <span className="inline-flex items-center gap-2.5 select-none">
      <span
        className={`${markSize} relative inline-flex items-center justify-center rounded-xl brand-ribbon shadow-sm ring-1 ring-[#bb8dc1]/30`}
        aria-hidden="true"
      >
        <span className="absolute inset-[2px] rounded-[10px] bg-white/95 flex items-center justify-center shadow-[inset_0_1px_0_rgba(255,255,255,0.9)]">
          <span className="flex items-end gap-[2.5px] h-4">
            <span className="w-[3px] h-2 rounded-full bg-[#bb8dc1]" />
            <span className="w-[3px] h-4 rounded-full bg-[#f03737]" />
            <span className="w-[3px] h-3 rounded-full bg-[#eb7b5c]" />
            <span className="w-[3px] h-2.5 rounded-full bg-[#1b141c]" />
          </span>
        </span>
      </span>
      <span className="flex flex-col leading-none">
        <span
          data-testid="brand-wordmark"
          className={`font-brand ${textSize} font-bold tracking-tight text-[#1b141c]`}
        >
          Define<span className="text-[#c81e1e]">.ai</span>
        </span>
        {showSubtitle && (
          <span className="font-mono text-[10px] font-medium tracking-[0.14em] uppercase text-[#68586a] mt-0.5">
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
      ? 'bg-[#c81e1e] hover:bg-[#a91818] text-white shadow-[0_6px_18px_-8px_rgba(200,30,30,0.55),inset_0_1px_0_rgba(255,255,255,0.22)] border border-[#c81e1e]'
      : variant === 'orchid'
        ? 'coral-orchid-pill text-[#1b141c] hover:opacity-95 border border-[#bb8dc1]/55 shadow-[0_6px_16px_-10px_rgba(27,20,28,0.25),inset_0_1px_0_rgba(255,255,255,0.45)]'
        : variant === 'secondary'
          ? 'bg-white hover:bg-[#f7f3f7] text-[#1b141c] border border-[#bb8dc1]/45 shadow-[0_2px_8px_-4px_rgba(27,20,28,0.08),inset_0_1px_0_rgba(255,255,255,0.9)]'
          : 'bg-transparent hover:bg-[#ece5eb]/70 text-[#1b141c] border border-transparent';

  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center gap-2 rounded-full font-semibold tracking-[-0.01em] transition-all duration-200 hover:-translate-y-[1px] active:translate-y-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:translate-y-0 ${sizeClasses} ${variantClasses} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}

const STATUS_STYLES: Record<CandidateStatus, string> = {
  New: 'bg-[#ece5eb] text-[#1b141c] border border-[#bb8dc1]/40',
  'AI Interviewed': 'bg-[#bb8dc1]/45 text-[#1b141c] border border-[#bb8dc1]',
  Shortlisted: 'bg-[#eb7b5c]/45 text-[#1b141c] border border-[#eb7b5c]',
  Advanced: 'bg-[#1b141c] text-white border border-[#1b141c]',
  Rejected: 'bg-[#c81e1e] text-white border border-[#c81e1e]',
};

export function StatusPill({ status }: { status: CandidateStatus }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-mono text-[11px] font-semibold tracking-wide ${STATUS_STYLES[status]}`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          status === 'Advanced'
            ? 'bg-[#eb7b5c]'
            : status === 'Rejected'
              ? 'bg-white'
              : status === 'Shortlisted'
                ? 'bg-[#c81e1e]'
                : 'bg-[#1b141c]/60'
        }`}
        aria-hidden="true"
      />
      {status}
    </span>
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

  return (
    <div
      className={`relative inline-flex items-end gap-1 h-8 pb-1 border-b border-[#bb8dc1]/25 ${className}`}
      aria-hidden="true"
    >
      {Array.from({ length: barCount }).map((_, idx) => {
        const baseHeight = heights[idx % heights.length];
        const barColor =
          variant === 'candidate'
            ? idx % 2 === 0
              ? 'bg-[#f03737]'
              : 'bg-[#eb7b5c]'
            : variant === 'ai'
              ? idx % 3 === 0
                ? 'bg-[#f03737]'
                : idx % 3 === 1
                  ? 'bg-[#eb7b5c]'
                  : 'bg-[#bb8dc1]'
              : 'bg-[#bb8dc1]/55';

        return (
          <span
            key={idx}
            className={`w-1 rounded-full transition-all duration-200 ${barColor} ${
              active ? 'animate-wave-bar' : ''
            }`}
            style={{
              height: active ? `${baseHeight}%` : `${Math.max(24, Math.round(baseHeight * 0.35))}%`,
              animationDelay: active ? `${(idx % 6) * 90}ms` : undefined,
            }}
          />
        );
      })}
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
