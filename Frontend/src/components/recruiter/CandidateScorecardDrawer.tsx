import { MobileTabSelect } from '../ui/MobileTabSelect';
import { SelectDropdown } from '../ui/SelectDropdown';
import { SharedProfileIdentity } from "./SharedProfileIdentity";
import type {ApplicationEmailDelivery} from '../../api/client';
import { fetchRecruiterCareerProfile } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { sampleCareer } from '../../data/sampleCareer';
import { SharedCareerDetails } from '../profile/CareerSections';
import type { AccountProfile, SharedCareerProfile } from '../../types/profile';
import { RecordAvatar } from './RecordAvatar';
import { SharedCandidateResume } from './SharedCandidateResume';
import {RecruiterSessionControls} from './RecruiterSessionControls';
import './candidate-review.css';
import {AtsScreeningCard, ApplicationEventDetails, ApplicationJourney} from '../dashboard/ApplicationJourney';
import {applicationEvents} from '../../utils/applicationEvents';
import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Save,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  CandidateRecord,
  CandidateStatus,
  CompetencyScores,
  TranscriptTurn,
  VoiceSettings,
} from '../../types/domain';
import { speakText, stopAllSpeech } from '../../utils/tts';
import {
  AudioPreviewButton,
  GradientButton,
  WaveformVisualizer,
} from '../layout/BrandPrimitives';

interface CandidateScorecardDrawerProps {
  candidate: CandidateRecord | null;
  initialTab?: 'applications'|'history';
  mode?: 'profile'|'review';
  onViewProfile?: () => void;
  voiceSettings: VoiceSettings;
  onClose: () => void;
  onUpdateStatus: (candidateId: string, status: CandidateStatus) => Promise<ApplicationEmailDelivery>;
  onUpdateNotes: (candidateId: string, recruiterNotes: string) => Promise<void>;
  applications: CandidateRecord[];
  onSelectApplication: (id:string) => void;
  returnFocusRef: React.RefObject<HTMLElement | null>;
}

const COMPETENCY_META: Array<{
  key: keyof CompetencyScores;
  label: string;
  barClass: string;
}> = [
  { key: 'technical', label: 'Technical Depth', barClass: 'bg-[#ca4148]' },
  {
    key: 'communication',
    label: 'Communication Clarity',
    barClass: 'bg-[#d1876d]',
  },
  {
    key: 'problemSolving',
    label: 'Problem Solving',
    barClass: 'bg-[#c5a09b]',
  },
  {
    key: 'roleAlignment',
    label: 'Role Alignment',
    barClass: 'bg-[#281a1c]',
  },
];

function formatModeLabel(mode: TranscriptTurn['responseMode']): string {
  if (mode === 'voice') return 'Mic Dictation';
  if (mode === 'edited-tts') return 'Edited TTS';
  return 'Type-to-Speech (TTS)';
}

export function CandidateScorecardDrawer({
  candidate,
  voiceSettings,
  onClose,
  onUpdateStatus,
  onUpdateNotes,
  applications,
  onSelectApplication,
  returnFocusRef,
  initialTab='applications',
  mode='review',
  onViewProfile,
}: CandidateScorecardDrawerProps) {
  const { token } = useAuth();
  const candidateId = candidate?.id;
  const candidateEmail = candidate?.email;
  const [career, setCareer] = useState<{ id: string; profile?: SharedCareerProfile | null; error?: boolean }>();
  useEffect(() => {
    if (mode !== 'profile' || !candidateId || !token) { setCareer(undefined); return; }
    if (import.meta.env.VITE_APPROVED_PREVIEW === 'true' && token === 'preview-recruiter') {
      let profile: SharedCareerProfile | null = null;
      if (candidateEmail === 'candidate@define.ai') {
        try {
          const saved = sessionStorage.getItem('defineai_preview_profile_v2:usr-demo-candidate:candidate');
          const details = saved ? (JSON.parse(saved) as AccountProfile).candidate : undefined;
          if (!details) profile = sampleCareer;
          else if (details.shareCareerProfile) {
            const { headline, about, location, experience, certifications, college, degree } = details;
            const education=[{id:'school10',title:'Class 10',institution:details.school,result:details.grade10},{id:'school12',title:'Class 12',institution:details.higherSecondarySchool,result:details.grade12},{id:'ug',title:details.degree||'Undergraduate',institution:details.college,result:details.graduation,status:details.undergraduateStatus},...[...(details.postgraduate?[details.postgraduate]:[]),...(details.additionalDegrees??[])].filter(d=>d.status!=='not_started').map(d=>({id:d.id,title:d.name||'Degree',institution:d.institution,result:d.overall,status:d.status}))].filter(r=>r.institution||(!r.result?.hidden&&r.result?.value!=null)).map(r=>({...r,result:r.result?.hidden?undefined:r.result}));
            profile = { headline, about, location, experience, certifications, college, degree, education,customSections:details.customSections?.filter(section=>!section.private), ...(details.shareLinks?{links:details.links,customLinks:details.customLinks}:{}) };
          }
        } catch { /* a broken preview record does not affect the scorecard */ }
      }
      setCareer({ id: candidateId, profile });
      return;
    }
    const controller = new AbortController();
    fetchRecruiterCareerProfile(token, candidateId, controller.signal)
      .then(({ profile }) => { if (!controller.signal.aborted) setCareer({ id: candidateId, profile }); })
      .catch(() => { if (!controller.signal.aborted) setCareer({ id: candidateId, error: true }); });
    return () => controller.abort();
  }, [candidateId, candidateEmail, token, mode]);
  const currentCareer = career?.id === candidateId ? career : undefined;
  const dialogRef=useRef<HTMLDialogElement>(null);
  const isOpen=Boolean(candidate);
  const isMountedRef = useRef(true);
  const playbackRunIdRef = useRef(0);

  const [selectedEventIdx,setSelectedEventIdx]=useState<number>(0);
  const [collapsedSessions,setCollapsedSessions]=useState<Record<string,boolean>>({});
  const [openTranscripts,setOpenTranscripts]=useState<Record<string,boolean>>({});
  const [decisionChoice,setDecisionChoice]=useState<CandidateStatus|null>(null);
  const [tab, setTab] = useState<'applications'|'history'|'scorecard'|'notes'>('applications');
  const bodyRef=useRef<HTMLDivElement>(null);
  const [notesBusy,setNotesBusy]=useState(false);
  const [decisionBusy,setDecisionBusy]=useState(false);
  const [decisionError,setDecisionError]=useState('');
  const [decisionNotice,setDecisionNotice]=useState('');
  const decide=async(status:CandidateStatus)=>{if(!candidate||decisionBusy||candidate.status===status)return;if(['Hired','Rejected'].includes(status)&&!window.confirm('Confirm decision: '+status+'?'))return;setDecisionBusy(true);setDecisionError('');setDecisionNotice('');try{const delivery=await onUpdateStatus(candidate.id,status);setDecisionNotice(delivery==='failed'?'Decision saved. Email delivery failed.':delivery==='unavailable'?'Decision saved. Email delivery unavailable.':delivery==='sent'?'Decision saved. Email accepted by mail service.':'Decision saved.');}catch(err){setDecisionError(err instanceof Error?err.message:'Unable to save decision.');}finally{setDecisionBusy(false);}};
  const [notesError,setNotesError]=useState('');
  const [notesDraft, setNotesDraft] = useState('');
  const [notesSavedBanner, setNotesSavedBanner] = useState(false);

  const [playingTurnId, setPlayingTurnId] = useState<string | null>(null);
  const [playbackPhase, setPlaybackPhase] = useState<'ai' | 'candidate' | null>(
    null
  );
  const [playbackProgress, setPlaybackProgress] = useState(0);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      playbackRunIdRef.current += 1;
      stopAllSpeech();
    };
  }, []);

  // Sync draft notes whenever the active candidate changes
  useEffect(() => {
    if (candidate) {
      setNotesDraft(candidate.recruiterNotes);
      setSelectedEventIdx(Math.max(0, applicationEvents(candidate).length - 1));
      setCollapsedSessions({});
      setOpenTranscripts({});
      setNotesSavedBanner(false);
      setNotesError('');setNotesBusy(false);setDecisionError('');setDecisionNotice('');setDecisionChoice(null);
    }
    // Stop any turn audio when switching candidate or closing drawer
    playbackRunIdRef.current += 1;
    stopAllSpeech();
    setPlayingTurnId(null);
    setPlaybackPhase(null);
    setPlaybackProgress(0);
  }, [candidate?.id]);
  useEffect(()=>{setTab(initialTab);bodyRef.current?.scrollTo?.({top:0});},[isOpen,initialTab,mode]);

  // Native modal provides keyboard focus containment and restores focus on close.
  useEffect(()=>{
    if(!isOpen)return;
    const node=dialogRef.current;node?.showModal();
    return()=>{node?.close();const trigger=returnFocusRef.current;if(trigger?.isConnected)trigger.focus({preventScroll:true});};
  },[isOpen,returnFocusRef]);

  const handleStopTurnAudio = () => {
    playbackRunIdRef.current += 1;
    stopAllSpeech();
    setPlayingTurnId(null);
    setPlaybackPhase(null);
    setPlaybackProgress(0);
  };

  const handlePlayTurn = async (turn: TranscriptTurn) => {
    if (playingTurnId === turn.id) {
      handleStopTurnAudio();
      return;
    }

    const runId = playbackRunIdRef.current + 1;
    playbackRunIdRef.current = runId;
    stopAllSpeech();

    setPlayingTurnId(turn.id);
    setPlaybackPhase('ai');
    setPlaybackProgress(0);

    const aiHandle = speakText(
      turn.question,
      {
        voiceName: voiceSettings.aiVoiceName,
        rate: voiceSettings.rate,
      },
      {
        onProgress: (p) => {
          if (isMountedRef.current && playbackRunIdRef.current === runId) {
            setPlaybackProgress(Math.round(p * 50));
          }
        },
      }
    );

    const aiResult = await aiHandle.promise;
    if (
      aiResult.cancelled ||
      !isMountedRef.current ||
      playbackRunIdRef.current !== runId
    ) {
      return;
    }

    setPlaybackPhase('candidate');
    const candHandle = speakText(
      turn.candidateAnswer,
      {
        voiceName: voiceSettings.candidateVoiceName,
        rate: voiceSettings.rate,
      },
      {
        onProgress: (p) => {
          if (isMountedRef.current && playbackRunIdRef.current === runId) {
            setPlaybackProgress(50 + Math.round(p * 50));
          }
        },
      }
    );

    const candResult = await candHandle.promise;
    if (
      candResult.cancelled ||
      !isMountedRef.current ||
      playbackRunIdRef.current !== runId
    ) {
      return;
    }

    setPlayingTurnId(null);
    setPlaybackPhase(null);
    setPlaybackProgress(0);
  };

  const handleSaveNotes = async () => {
    if (!candidate || notesBusy) return;
    setNotesBusy(true);setNotesError('');setNotesSavedBanner(false);
    try {
      await onUpdateNotes(candidate.id, notesDraft);
      if(isMountedRef.current)setNotesSavedBanner(true);
    } catch(err) {
      if(isMountedRef.current)setNotesError(err instanceof Error?err.message:'Unable to save notes.');
    } finally { if(isMountedRef.current)setNotesBusy(false); }
  };

  const handleCloseDrawer = () => {
    handleStopTurnAudio();
    onClose();
  };

  const related = candidate ? applications.filter(a=>candidate.applicantId ? a.applicantId===candidate.applicantId : a.id===candidate.id || (token==='preview-recruiter' && a.email.toLowerCase()===candidate.email.toLowerCase())) : [];
  const selectTab=(next:typeof tab)=>{if(next===tab)return;handleStopTurnAudio();setTab(next);bodyRef.current?.scrollTo?.({top:0});};
  const renderTranscriptTurn=(turn:TranscriptTurn,idx:number)=>{
    const isPlaying=playingTurnId===turn.id;
    return <article className="review-transcript-turn" data-playing={isPlaying} key={turn.id}>
      <header><div><strong>Turn {idx+1}</strong><span>{formatModeLabel(turn.responseMode)}{turn.isFollowUp?' · Adaptive follow-up':''}</span></div><div className="review-transcript-actions"><strong>{turn.ungraded?'Unscored':turn.turnScore+'/100'}</strong><AudioPreviewButton active={isPlaying} label="Play turn" activeLabel="Stop audio" onClick={()=>handlePlayTurn(turn)}/></div></header>
      {isPlaying&&<div className="review-transcript-playing"><WaveformVisualizer active variant={playbackPhase==='candidate'?'candidate':'ai'} barCount={10} className="h-5"/><span>{playbackPhase==='candidate'?'Speaking candidate response…':'Speaking interviewer question…'}</span><strong>{playbackProgress}%</strong></div>}
      <div className="review-transcript-message"><span className="review-speaker">AI interviewer</span><p>{turn.question}</p></div>
      <div className="review-transcript-message"><span className="review-speaker">Candidate response</span><p>{turn.candidateAnswer}</p></div>
      <footer><div><strong>Rubric signals</strong><p>{turn.rubricSignal||'No rubric signals recorded.'}</p>{turn.observations?.length?<p>Review only: {turn.observations.join(' · ')}</p>:null}</div><span>{turn.durationSeconds}s response</span></footer>
    </article>;
  };
  if(!candidate)return null;
  type InterviewSessionCard = {
    key: string;
    roleTitle: string;
    round: number;
    status: string;
    stageAttr?: string;
    tone: 'complete' | 'scheduled' | 'ended';
    dateLabel: 'Completed' | 'Scheduled' | 'Ended';
    dateValue?: string;
    durationMinutes?: number;
    format: string;
    score: number | null;
    transcript: TranscriptTurn[];
  };
  const interviewSessions: InterviewSessionCard[] = related.flatMap((app) => {
    const cards: InterviewSessionCard[] = [];
    if (app.interviewedAt) {
      cards.push({
        key: `${app.id}:current`,
        roleTitle: app.roleTitle,
        round: app.interviewRound || 1,
        status: 'Completed',
        stageAttr: 'Shortlisted',
        tone: 'complete',
        dateLabel: 'Completed',
        dateValue: app.interviewedAt,
        durationMinutes: app.interviewSchedule?.durationMinutes,
        format: 'Video interview',
        score: typeof app.overallScore === 'number' ? Math.round(app.overallScore) : null,
        transcript: app.transcript || [],
      });
    } else if (app.interviewTerminatedAt) {
      cards.push({
        key: `${app.id}:ended`,
        roleTitle: app.roleTitle,
        round: app.interviewRound || 1,
        status: 'Ended',
        stageAttr: 'Rejected',
        tone: 'ended',
        dateLabel: 'Ended',
        dateValue: app.interviewTerminatedAt,
        durationMinutes: app.interviewSchedule?.durationMinutes,
        format: 'Video interview',
        score: null,
        transcript: app.transcript || [],
      });
    } else if (app.interviewSchedule && app.status !== 'Rejected' && app.status !== 'Hired') {
      cards.push({
        key: `${app.id}:scheduled`,
        roleTitle: app.roleTitle,
        round: app.interviewRound || 1,
        status: 'Scheduled',
        stageAttr: 'AI Interviewed',
        tone: 'scheduled',
        dateLabel: 'Scheduled',
        dateValue: app.interviewSchedule.startsAt,
        durationMinutes: app.interviewSchedule.durationMinutes,
        format: 'Video interview',
        score: null,
        transcript: [],
      });
    }
    if (app.previousRounds?.length) {
      [...app.previousRounds]
        .sort((a, b) => b.round - a.round)
        .forEach((r) => {
          cards.push({
            key: `${app.id}:round:${r.round}`,
            roleTitle: app.roleTitle,
            round: r.round,
            status: 'Completed',
            stageAttr: 'Shortlisted',
            tone: 'complete',
            dateLabel: 'Completed',
            dateValue: r.completedAt,
            durationMinutes: r.schedule?.durationMinutes,
            format: 'Video interview',
            score: typeof r.overallScore === 'number' ? Math.round(r.overallScore) : null,
            transcript: r.transcript || [],
          });
        });
    }
    return cards;
  });
  const formatSessionDate = (value?: string) => {
    if (!value) return '—';
    const d = new Date(value);
    return Number.isNaN(d.getTime())
      ? '—'
      : d.toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
  };
  return (
    <dialog ref={dialogRef} className="candidate-detail candidate-profile-modal" data-review-mode={mode} aria-labelledby="scorecard-drawer-title" onCancel={e=>{e.preventDefault();if(!decisionBusy&&!notesBusy)handleCloseDrawer();}} onClick={e=>{if(e.target===e.currentTarget&&!decisionBusy&&!notesBusy)handleCloseDrawer();}}>
      <div className="candidate-profile-modal-panel">
            <header className="candidate-profile-modal-header">
              <div className="candidate-profile-modal-title">
                <h2 id="scorecard-drawer-title">{mode==='profile'?'Candidate profile':'Candidate review'}</h2>
                <div className="candidate-review-header-actions">
                  <button type="button" onClick={handleCloseDrawer} aria-label="Close candidate scorecard drawer" disabled={decisionBusy||notesBusy} className="profile-media-close"><X size={21}/></button>
                </div>
              </div>
              {mode==='review'&&<div className="candidate-review-identity-row">
                <div className="candidate-review-compact-identity">
                  <RecordAvatar name={candidate.name} applicationId={candidate.id}/>
                  <div className="candidate-review-compact-copy">
                    <strong>{candidate.name}</strong>
                    <p>{candidate.roleTitle}</p>
                    <span className="candidate-plain-status" data-status={candidate.status}>{candidate.status}</span>
                  </div>
                </div>
                {onViewProfile&&<button type="button" className="candidate-directory-view shrink-0" disabled={decisionBusy||notesBusy} onClick={()=>{handleStopTurnAudio();onViewProfile();}}>View profile</button>}
              </div>}
            </header>

            {mode==='review'&&decisionError&&<p role="alert" className="profile-error px-5">{decisionError}</p>}
{mode==='review'&&decisionNotice&&<p role="status" className="px-5">{decisionNotice}</p>}
            {mode==='review'&&<MobileTabSelect className="mobile-dialog-tabs" label="Candidate review sections" value={tab} options={([['applications','Applications'],['history','Interview history'],['scorecard','Scorecard'],['notes','Recruiter notes']] as const).map(([value,label])=>({value,label}))} onChange={selectTab}/>}
            {mode==='review'&&<nav className="candidate-review-tabs responsive-desktop-tabs" aria-label="Candidate review sections">
              {([['applications','Applications'],['history','Interview history'],['scorecard','Scorecard'],['notes','Recruiter notes']] as const).map(([id,label])=><button type="button" key={id} aria-pressed={tab===id} onClick={()=>selectTab(id)}>{label}</button>)}
            </nav>}
            {/* Scrollable Body */}
            <div ref={bodyRef} className="candidate-review-body flex-1 min-h-0 overflow-y-auto px-5 py-5 sm:px-6 space-y-5">
              {mode==='profile' && <>
              <SharedProfileIdentity candidate={candidate} profile={currentCareer?.profile}/>
              <div className="shared-profile-contact"><a href={`mailto:${candidate.email}`}>{candidate.email}</a><span>{candidate.roleTitle}</span></div>
              {!currentCareer ? <p role="status" className="career-empty">Loading profile…</p>
                : currentCareer.error ? <p className="career-empty">Professional profile is temporarily unavailable.</p>
                : currentCareer.profile ? <SharedCareerDetails key={candidate.id} profile={currentCareer.profile} resume={currentCareer.profile.resume?<SharedCandidateResume key={candidate.id+':'+currentCareer.profile.resume.updatedAt} applicationId={candidate.id} file={currentCareer.profile.resume}/>:undefined}/>
                : <p className="career-empty">No professional profile was shared for this application.</p>}
              </>}
              {mode==='review'&&tab==='applications' && (()=>{
                const events=applicationEvents(candidate);
                const safeIdx=Math.min(selectedEventIdx,Math.max(0,events.length-1));
                const activeEvent=events[safeIdx];
                const isLatest=!events.length||safeIdx===events.length-1;
                const atsScore=typeof candidate.atsScore==='number'?Math.round(candidate.atsScore):null;
                const expectsAts=candidate.atsDecision==='accepted'||candidate.atsDecision==='rejected'||candidate.status==='Screening passed';
                return <section className="career-review-panel">
                  <h3>Applications with your hiring team</h3>
                  {/* Approved Option 6C.2: compact single outer box with full-width dropdown + 3 borderless aligned columns */}
                  <div className="rounded-[9px] border border-[var(--ws-border)] bg-[var(--ws-surface)] p-4">
                    {related.length > 1 ? (
                      <div className="w-full [&_.define-select-trigger]:min-h-[48px] [&_.define-select-trigger]:px-3.5 [&_.define-select-trigger]:py-2.5 [&_.define-select-trigger]:text-[15px] [&_.define-select-trigger]:font-semibold [&_.define-select-trigger]:rounded-[8px]!">
                        <SelectDropdown
                          ariaLabel="Select application"
                          value={candidate.id}
                          options={related.map((a) => ({
                            value: a.id,
                            label: a.roleTitle,
                          }))}
                          onChange={onSelectApplication}
                        />
                      </div>
                    ) : (
                      <div className="text-[15px] font-semibold text-[var(--ws-text)] leading-[1.4]">
                        {candidate.roleTitle}
                      </div>
                    )}
                    <dl className="mt-4 grid grid-cols-3 gap-x-4 gap-y-3 max-[520px]:grid-cols-2">
                      <div className="min-w-0">
                        <dt className="text-[12px] text-[var(--ws-muted)]">Applied</dt>
                        <dd className="mt-1 text-[14px] font-semibold text-[var(--ws-text)] tabular-nums">
                          {new Date(candidate.appliedAt).toLocaleDateString('en-GB',{dateStyle:'medium'})}
                        </dd>
                      </div>
                      <div className="min-w-0">
                        <dt className="text-[12px] text-[var(--ws-muted)]">Current status</dt>
                        <dd className="mt-1 text-[14px] font-semibold" data-stage={candidate.status}>
                          {candidate.status}
                        </dd>
                      </div>
                      <div className="min-w-0">
                        <dt className="text-[12px] text-[var(--ws-muted)]">ATS score</dt>
                        <dd className="mt-1 text-[14px] font-semibold tabular-nums">
                          {atsScore !== null ? (
                            <span className="text-[#087047] dark:text-[#81dfb2]">
                              {atsScore}<small className="text-[12px] font-medium">/100</small>
                            </span>
                          ) : expectsAts ? (
                            <span className="text-[var(--ws-muted)] font-medium">Not available</span>
                          ) : (
                            <span className="text-[var(--ws-muted)] font-medium">—</span>
                          )}
                        </dd>
                      </div>
                    </dl>
                  </div>
                  <ApplicationEventDetails
                    record={candidate}
                    event={activeEvent}
                    isLatest={isLatest}
                    audience="recruiter"
                  />
                  <ApplicationJourney
                    key={candidate.id}
                    record={candidate}
                    audience="recruiter"
                    showCurrentStatus={false}
                    selectedIndex={safeIdx}
                    onSelectEvent={(_,idx)=>setSelectedEventIdx(idx)}
                  />
                </section>;
              })()}
              {mode==='review'&&tab==='scorecard' && (()=>{
                const hasAts = typeof candidate.atsScore === 'number';
                const expectsAts =
                  candidate.atsDecision === 'accepted' ||
                  candidate.atsDecision === 'rejected' ||
                  candidate.status === 'Screening passed';
                const showPreShortlist = hasAts || expectsAts;
                const previousRounds = [...(candidate.previousRounds || [])].sort(
                  (a, b) => a.round - b.round
                );
                const hasInterview = Boolean(candidate.interviewedAt || previousRounds.length);
                if (!showPreShortlist && !hasInterview) {
                  return (
                    <section className="space-y-1.5">
                      <h3 className="text-[17px] font-bold text-[var(--ws-text)]">Scorecard</h3>
                      <p className="text-[14px] text-[var(--ws-muted)]">Interview scores will appear after the candidate completes an interview.</p>
                    </section>
                  );
                }
                return (
                  <div className="space-y-6">
                    {showPreShortlist && (
                      <section className="space-y-3" aria-labelledby="scorecard-pre-shortlist">
                        <h3 id="scorecard-pre-shortlist" className="text-[16px] font-semibold text-[var(--ws-text)]">
                          Pre-shortlisting assessments
                        </h3>
                        <AtsScreeningCard record={candidate} />
                      </section>
                    )}
                    <section className="space-y-4" aria-labelledby="scorecard-interviews">
                      <h3 id="scorecard-interviews" className="text-[16px] font-semibold text-[var(--ws-text)]">
                        Interview assessments
                      </h3>
                      {previousRounds.map((round) => (
                        <article key={round.round} className="career-review-panel">
                          <div className="flex items-baseline justify-between gap-3">
                            <div>
                              <h4 className="text-[15px] font-semibold text-[var(--ws-text)]">
                                Round {round.round}
                              </h4>
                              <p className="text-[12px] text-[var(--ws-muted)]">
                                Completed {new Date(round.completedAt).toLocaleDateString('en-GB', { dateStyle: 'medium' })}
                              </p>
                            </div>
                            <strong className="text-[22px] font-bold tabular-nums text-[#087047] dark:text-[#81dfb2]">
                              {Math.round(round.overallScore)}
                              <small className="text-[13px] font-medium">/100</small>
                            </strong>
                          </div>
                          {round.summary && <p className="text-[13px] text-[var(--ws-muted)] leading-[1.55]">{round.summary}</p>}
                          <div className="review-competency-grid">
                            {COMPETENCY_META.map((comp) => {
                              const value = round.scores[comp.key];
                              return (
                                <div className="review-competency-row" key={comp.key}>
                                  <span>{comp.label}</span>
                                  <div className="review-competency-track" aria-hidden="true">
                                    <i style={{ width: Math.min(100, Math.max(0, value)) + '%' }} />
                                  </div>
                                  <strong>
                                    {value}
                                    <small>/100</small>
                                  </strong>
                                </div>
                              );
                            })}
                          </div>
                        </article>
                      ))}
                      {candidate.interviewedAt ? (
                        <>
                          <section className="review-score-overview">
                            <div className="review-score-intro">
                              <h3>Interview analytics</h3>
                              <dl className="review-score-dates">
                                <div><dt>Applied</dt><dd>{new Date(candidate.appliedAt).toLocaleDateString('en-GB',{dateStyle:'medium'})}</dd></div>
                                <div><dt>Interview</dt><dd>{new Date(candidate.interviewedAt).toLocaleDateString('en-GB',{dateStyle:'medium'})}</dd></div>
                              </dl>
                            </div>
                            <div className="review-overall-score">
                              <span>Overall score</span>
                              <strong>{candidate.overallScore+'%'}</strong>
                              <div className="review-overall-meter" aria-hidden="true">
                                <i style={{width:Math.min(100,Math.max(0,candidate.overallScore))+'%'}}/>
                              </div>
                            </div>
                          </section>
                          <section className="review-score-summary">
                            <h3>AI rubric summary</h3>
                            <p>{candidate.summary}</p>
                            <div className="review-score-integrity">
                              <ShieldCheck size={17}/>
                              <div>
                                <strong>Rubric-locked semantic evaluation · Zero visual/facial scoring</strong>
                                {candidate.integrityNote&&<p>{candidate.integrityNote}</p>}
                              </div>
                            </div>
                          </section>
                          <section className="review-competencies">
                            <header><h3>Competency breakdown</h3><span>Score out of 100</span></header>
                            <div className="review-competency-grid">
                              {COMPETENCY_META.map(comp=>{
                                const value=candidate.scores[comp.key];
                                return <div className="review-competency-row" key={comp.key}><span>{comp.label}</span><div className="review-competency-track" aria-hidden="true"><i style={{width:Math.min(100,Math.max(0,value))+'%'}}/></div><strong>{value}<small>/100</small></strong></div>;
                              })}
                            </div>
                          </section>
                          <div className="review-evidence-grid">
                            <section className="review-evidence-card" data-kind="strengths">
                              <h3><Sparkles size={17} aria-hidden="true"/>Verified strengths</h3>
                              {candidate.strengths.length?<ul>{candidate.strengths.map((item,idx)=><li key={idx}>{item}</li>)}</ul>:<p className="review-evidence-empty">No verified strengths recorded yet.</p>}
                            </section>
                            <section className="review-evidence-card" data-kind="growth">
                              <h3><ClipboardCheck size={17} aria-hidden="true"/>Probe / growth areas</h3>
                              {candidate.improvements.length?<ul>{candidate.improvements.map((item,idx)=><li key={idx}>{item}</li>)}</ul>:<p className="review-evidence-empty">No growth areas recorded yet.</p>}
                            </section>
                          </div>
                        </>
                      ) : (
                        <p className="text-[14px] text-[var(--ws-muted)]">
                          Interview scores will appear after the candidate completes an interview.
                        </p>
                      )}
                    </section>
                  </div>
                );
              })()}
              {mode==='review'&&tab==='history' && <>
              <RecruiterSessionControls key={candidate.id} applicationId={candidate.id}/>
              <section className="career-review-panel">
                <h3>Interview history</h3>
                {interviewSessions.length > 0 ? (
                  <div className="grid gap-3">
                    {/* Approved Option 7C.4: vertically stacked, independently collapsible full-width boxes */}
                    {interviewSessions.map((session) => {
                      const isExpanded = !collapsedSessions[session.key];
                      const showTranscript = Boolean(openTranscripts[session.key]);
                      return (
                        <article
                          key={session.key}
                          className="rounded-[9px] border border-[var(--ws-border)] bg-[var(--ws-surface)] overflow-hidden"
                        >
                          <button
                            type="button"
                            aria-expanded={isExpanded}
                            onClick={() =>
                              setCollapsedSessions((prev) => ({
                                ...prev,
                                [session.key]: isExpanded,
                              }))
                            }
                            className="flex w-full items-center justify-between gap-4 px-4 py-3.5 text-left transition-colors duration-150 hover:bg-[var(--ws-subtle)] cursor-pointer focus-visible:outline-2 focus-visible:outline-[#aa2630] focus-visible:-outline-offset-2"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                                <strong className="text-[15px] font-semibold text-[var(--ws-text)]">
                                  Round {session.round}
                                </strong>
                                <span
                                  className="text-[12px] font-semibold"
                                  data-stage={session.stageAttr}
                                >
                                  {session.status}
                                </span>
                              </div>
                              <p className="mt-0.5 text-[13px] text-[var(--ws-muted)] leading-[1.4]">
                                {session.roleTitle}
                              </p>
                            </div>
                            <div className="flex shrink-0 items-center gap-3">
                              {!isExpanded && session.score !== null && (
                                <strong className="text-[16px] font-bold tabular-nums text-[#087047] dark:text-[#81dfb2]">
                                  {session.score}
                                  <small className="text-[12px] font-medium">/100</small>
                                </strong>
                              )}
                              {isExpanded ? (
                                <ChevronUp size={18} className="text-[var(--ws-muted)]" aria-hidden="true" />
                              ) : (
                                <ChevronDown size={18} className="text-[var(--ws-muted)]" aria-hidden="true" />
                              )}
                            </div>
                          </button>
                          {isExpanded && (
                            <div className="border-t border-[var(--ws-border)] px-4 py-4 space-y-4">
                              <dl className="grid grid-cols-3 gap-x-4 gap-y-3 max-[520px]:grid-cols-2">
                                <div className="min-w-0">
                                  <dt className="text-[12px] text-[var(--ws-muted)]">{session.dateLabel}</dt>
                                  <dd className="mt-1 text-[14px] font-semibold text-[var(--ws-text)] tabular-nums">
                                    {formatSessionDate(session.dateValue)}
                                  </dd>
                                </div>
                                <div className="min-w-0">
                                  <dt className="text-[12px] text-[var(--ws-muted)]">Duration</dt>
                                  <dd className="mt-1 text-[14px] font-semibold text-[var(--ws-text)] tabular-nums">
                                    {session.durationMinutes ? `${session.durationMinutes} min` : '—'}
                                  </dd>
                                </div>
                                <div className="min-w-0">
                                  <dt className="text-[12px] text-[var(--ws-muted)]">Format</dt>
                                  <dd className="mt-1 text-[14px] font-semibold text-[var(--ws-text)]">
                                    {session.format}
                                  </dd>
                                </div>
                              </dl>
                              {session.score !== null && (
                                <div className="space-y-2">
                                  <div className="flex items-baseline justify-between gap-3">
                                    <h4 className="text-[14px] font-semibold text-[var(--ws-text)]">
                                      Interview score
                                    </h4>
                                    <strong className="text-[22px] font-bold tabular-nums text-[#087047] dark:text-[#81dfb2]">
                                      {session.score}
                                      <small className="text-[13px] font-medium">/100</small>
                                    </strong>
                                  </div>
                                  <div
                                    className="application-screening-track m-0!"
                                    role="meter"
                                    aria-label={`Round ${session.round} interview score`}
                                    aria-valuemin={0}
                                    aria-valuemax={100}
                                    aria-valuenow={session.score}
                                  >
                                    <i
                                      style={{
                                        width: Math.min(100, Math.max(0, session.score)) + '%',
                                        background: '#087047',
                                      }}
                                    />
                                  </div>
                                </div>
                              )}
                              {session.transcript.length > 0 && (
                                <div className="space-y-3">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <button
                                      type="button"
                                      className="profile-outline-button"
                                      aria-expanded={showTranscript}
                                      onClick={() => {
                                        if (showTranscript) handleStopTurnAudio();
                                        setOpenTranscripts((prev) => ({
                                          ...prev,
                                          [session.key]: !prev[session.key],
                                        }));
                                      }}
                                    >
                                      {showTranscript ? 'Hide transcript' : 'View transcript'}
                                    </button>
                                  </div>
                                  {showTranscript && (
                                    <div className="review-transcript">
                                      <p className="text-[13px] text-[var(--ws-muted)]">
                                        {session.transcript.length}{' '}
                                        {session.transcript.length === 1 ? 'turn' : 'turns'} · Question and response playback
                                      </p>
                                      {session.transcript.map((turn, idx) => renderTranscriptTurn(turn, idx))}
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          )}
                        </article>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-[14px] text-[var(--ws-muted)]">No interviews have been scheduled or completed.</p>
                )}
              </section>
              </>}
              {mode==='review'&&tab==='notes' && <div className="review-notes-panel space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="recruiter-notes-input"
                    className="review-notes-title"
                  >
                    Recruiter notes
                  </label>
                  {notesSavedBanner && (
                    <span
                      role="status"
                      className="review-notes-saved"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#aa2630]" />
                      Saved
                    </span>
                  )}
                </div>
                <p className="career-empty">Private to your hiring workspace. Candidates cannot see these notes.</p>
                <textarea
                  id="recruiter-notes-input"
                  rows={3}
                  value={notesDraft}
                  onChange={(e) => setNotesDraft(e.target.value)}
                  placeholder="Add hiring manager calibration notes, interview panel scheduling context, or follow-up prompts…"
                  className="review-notes-input"
                />
                {notesError&&<p role="alert" className="profile-error">{notesError}</p>}
                <div className="flex justify-end">
                  <GradientButton
                    size="sm"
                    variant="primary"
                    disabled={notesBusy}
                    onClick={()=>void handleSaveNotes()}
                  >
                    <Save className="h-3.5 w-3.5" aria-hidden="true" />
                    {notesBusy?'Saving…':'Save Notes'}
                  </GradientButton>
                </div>
              </div>}
            </div>
              {/* Quick Decision Actions */}
              {mode==='review'&&<div className="candidate-decision-footer">
                <span className="text-[13px] font-semibold text-[var(--ws-text)]">
                  Application status
                </span>
                <div className="candidate-decision-actions"><SelectDropdown stageColors ariaLabel="Pipeline decision" openUpward value={decisionChoice??candidate.status} disabled={decisionBusy} options={[{value:'Screening passed',label:'Pass screening'},{value:'Hired',label:'Mark hired'},{value:'Shortlisted',label:'Shortlist'},{value:'Advanced',label:'Advance'},{value:'Rejected',label:'Reject'},...(!['Screening passed','Hired','Shortlisted','Advanced','Rejected'].includes(candidate.status)?[{value:candidate.status,label:candidate.status}]:[])]} onChange={value=>setDecisionChoice(value as CandidateStatus)}/><GradientButton type="button" variant="primary" size="sm" className="min-h-11 min-w-[88px] whitespace-nowrap" disabled={decisionBusy||!decisionChoice||decisionChoice===candidate.status} onClick={()=>{if(decisionChoice)void decide(decisionChoice)}}>{decisionBusy?'Updating…':'Update'}</GradientButton></div>
              </div>}
      </div>
    </dialog>
  );
}
