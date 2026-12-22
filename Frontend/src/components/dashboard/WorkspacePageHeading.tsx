import type { ReactNode } from 'react';
import { editorialAssets } from '../../assets/editorialAssets';
import { getAdaptiveArtPair } from '../../assets/themeAdaptiveArt';
import applicationArt from '../../assets/editorial/application-review-editorial.webp';
import browseJobsArt from '../../assets/editorial/browse-jobs-banner.webp';
import notificationArt from '../../assets/editorial/step-progress.webp';
import settingsArt from '../../assets/editorial/step-profile.webp';

const illustrations = {
  dashboard: editorialAssets.loginCandidate,
  browse: browseJobsArt,
  applications: applicationArt,
  interviews: editorialAssets.aboutInterviewManagement,
  jobs: editorialAssets.aboutJobManagement,
  candidates: editorialAssets.aboutCandidateTracking,
  pipeline: editorialAssets.scorecardEditorial,
  reports: editorialAssets.aboutReporting,
  notifications: notificationArt,
  settings: settingsArt,
  support: editorialAssets.contactEditorial,
} as const;

export function WorkspacePageHeading({ section, title, description, children, titleLeading }: {
  section: keyof typeof illustrations;
  title: string;
  description: string;
  children?: ReactNode;
  titleLeading?: ReactNode;
}) {
  const artPair = getAdaptiveArtPair(illustrations[section]);
  const heading = <h1 className={`m-0! text-[clamp(27px,3vw,38px)]! leading-[1.16]! font-bold! tracking-[-0.035em]! [overflow-wrap:anywhere] ${artPair.hasDark ? 'text-[#252424]! dark:text-[#f5f5f5]!' : 'text-[#252424]!'}`}>{title}</h1>;
  return <header
    className="workspace-editorial-heading @container grid gap-[14px] min-w-0 w-full pt-0 px-0 pb-4 border-b border-[var(--ws-border)]"
    data-section={section}
  >
    <div
      data-adaptive-art={artPair.hasDark ? 'true' : undefined}
      className="workspace-editorial-banner relative isolate overflow-hidden grid grid-cols-[minmax(0,1fr)_minmax(0,43%)] items-center gap-5 rounded-[10px] bg-[#eae9e7] text-[#252424] min-h-[220px] py-[30px] px-[34px] @max-[650px]:grid-cols-[minmax(0,1fr)] @max-[650px]:p-0 @max-[650px]:gap-0 @max-[650px]:min-h-0"
    >
      <div className="workspace-editorial-copy relative z-1 min-w-0 @max-[650px]:row-start-2 @max-[650px]:py-5 @max-[650px]:px-[22px]">
        {titleLeading ? <div className="flex items-center gap-3 min-w-0">{titleLeading}{heading}</div> : heading}
        <p className={`mt-2 mb-0 mx-0 text-[15px] leading-[1.6] max-w-[52ch] ${artPair.hasDark ? 'text-[#565554]! dark:text-[#b8b8b8]!' : 'text-[#565554]!'}`}>{description}</p>
      </div>
      <div className="workspace-editorial-art absolute inset-y-0 right-0 left-auto w-[49%] h-full overflow-hidden z-0 pointer-events-none mix-blend-multiply [mask-image:linear-gradient(90deg,transparent,#000_18%)] @max-[650px]:relative @max-[650px]:inset-auto @max-[650px]:w-full @max-[650px]:h-[145px] @max-[650px]:row-start-1 @max-[650px]:[mask-image:none]">
        <img
          src={artPair.light}
          alt=""
          decoding="async"
          className="adaptive-art-light block w-full h-full object-contain object-right [filter:contrast(1.10)_brightness(1.13)] @max-[650px]:object-center"
        />
        {artPair.hasDark && (
          <img
            src={artPair.dark}
            alt=""
            decoding="async"
            className="adaptive-art-dark hidden w-full h-full object-contain object-right @max-[650px]:object-center"
          />
        )}
      </div>
    </div>
    {children && <div className="workspace-editorial-actions flex justify-end items-center flex-wrap gap-3">{children}</div>}
  </header>;
}
