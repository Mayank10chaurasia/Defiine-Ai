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
import {ApplicationJourney} from '../dashboard/ApplicationJourney';
import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  MessageSquare,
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
  initialTab?: 'profile'|'history';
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
  initialTab='profile',
}: CandidateScorecardDrawerProps) {
  const { token } = useAuth();
  const candidateId = candidate?.id;
  const candidateEmail = candidate?.email;
  const [career, setCareer] = useState<{ id: string; profile?: SharedCareerProfile | null; error?: boolean }>();
  useEffect(() => {
    if (!candidateId || !token) { setCareer(undefined); return; }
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
  }, [candidateId, candidateEmail, token]);
  const currentCareer = career?.id === candidateId ? career : undefined;
  const dialogRef=useRef<HTMLDialogElement>(null);
  const isOpen=Boolean(candidate);
  const isMountedRef = useRef(true);
  const playbackRunIdRef = useRef(0);

  const [decisionChoice,setDecisionChoice]=useState<CandidateStatus|null>(null);
  const [tab, setTab] = useState<'profile'|'applications'|'history'|'scorecard'|'notes'>('profile');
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
      setNotesSavedBanner(false);
      setNotesError('');setNotesBusy(false);setDecisionError('');setDecisionNotice('');setDecisionChoice(null);setTab(initialTab);
    }
    // Stop any turn audio when switching candidate or closing drawer
    playbackRunIdRef.current += 1;
    stopAllSpeech();
    setPlayingTurnId(null);
    setPlaybackPhase(null);
    setPlaybackProgress(0);
  }, [candidate?.id,initialTab]);

  // Native modal provides keyboard focus containment and restores focus on close.
  useEffect(()=>{
    if(!isOpen)return;
    const node=dialogRef.current;node?.showModal();
    return()=>{node?.close();const trigger=returnFocusRef.current;if(trigger?.isConnected)trigger.focus();};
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
  const selectTab=(next:typeof tab)=>{handleStopTurnAudio();setTab(next);bodyRef.current?.scrollTo?.({top:0});};
  if(!candidate)return null;
  return (
    <dialog ref={dialogRef} className="candidate-detail candidate-profile-modal" aria-labelledby="scorecard-drawer-title" onCancel={e=>{e.preventDefault();if(!decisionBusy&&!notesBusy)handleCloseDrawer();}} onClick={e=>{if(e.target===e.currentTarget&&!decisionBusy&&!notesBusy)handleCloseDrawer();}}>
      <div className="candidate-profile-modal-panel">
            <header className="candidate-profile-modal-header">
              <div className="candidate-profile-modal-title"><div><h2 id="scorecard-drawer-title">Candidate review</h2>{tab!=='profile'&&<div className="candidate-review-compact-identity"><RecordAvatar name={candidate.name} applicationId={candidate.id}/><div><strong>{candidate.name}</strong><p>{candidate.roleTitle}</p></div><span className="candidate-plain-status" data-status={candidate.status}>{candidate.status}</span></div>}</div><button type="button" onClick={handleCloseDrawer} aria-label="Close candidate scorecard drawer" disabled={decisionBusy||notesBusy} className="profile-media-close"><X size={21}/></button></div>
            </header>

            {decisionError&&<p role="alert" className="profile-error px-5">{decisionError}</p>}
{decisionNotice&&<p role="status" className="px-5">{decisionNotice}</p>}
            <nav className="candidate-review-tabs" aria-label="Candidate review sections">
              {([['profile','Profile'],['applications','Applications'],['history','Interview history'],['scorecard','Scorecard'],['notes','Recruiter notes']] as const).map(([id,label])=><button type="button" key={id} aria-pressed={tab===id} onClick={()=>selectTab(id)}>{label}</button>)}
            </nav>
            {/* Scrollable Body */}
            <div ref={bodyRef} className="candidate-review-body flex-1 min-h-0 overflow-y-auto px-5 py-5 sm:px-6 space-y-5">
              {tab==='profile' && <>
              <SharedProfileIdentity candidate={candidate} profile={currentCareer?.profile}/>
              <div className="shared-profile-contact"><a href={`mailto:${candidate.email}`}>{candidate.email}</a><span>{candidate.roleTitle}</span></div>
              {!currentCareer ? <p role="status" className="career-empty">Loading profile…</p>
                : currentCareer.error ? <p className="career-empty">Professional profile is temporarily unavailable.</p>
                : currentCareer.profile ? <SharedCareerDetails key={candidate.id} profile={currentCareer.profile} resume={currentCareer.profile.resume?<SharedCandidateResume key={candidate.id+':'+currentCareer.profile.resume.updatedAt} applicationId={candidate.id} file={currentCareer.profile.resume}/>:undefined}/>
                : <p className="career-empty">No professional profile was shared for this application.</p>}
              </>}
              {tab==='applications' && <section className="career-review-panel"><h3>Applications with your hiring team</h3>
                <div className="candidate-review-history">{related.map(a=><button type="button" key={a.id} aria-current={a.id===candidate.id?'true':undefined} onClick={()=>onSelectApplication(a.id)}><span><strong>{a.roleTitle}</strong><small>Applied {new Date(a.appliedAt).toLocaleDateString('en-GB',{dateStyle:'medium'})}</small></span><span className="candidate-plain-status" data-status={a.status}>{a.status}</span></button>)}</div>
                <dl className="candidate-review-dates"><div><dt>Applied</dt><dd>{new Date(candidate.appliedAt).toLocaleDateString('en-GB',{dateStyle:'medium'})}</dd></div><div><dt>Current status</dt><dd>{candidate.status}</dd></div></dl>
                <ApplicationJourney record={candidate}/>
              </section>}
              {tab==='scorecard' && <>
              <div className="career-review-analytics">
                <h3>Interview analytics</h3>
                <div><span>Overall score</span><strong>{candidate.interviewedAt ? candidate.overallScore + '%' : '—'}</strong></div>
              </div>
              <dl className="grid grid-cols-2 gap-3 text-sm">
                <div><dt>Applied</dt><dd className="font-semibold">{new Date(candidate.appliedAt).toLocaleDateString('en-GB',{dateStyle:'medium'})}</dd></div>
                <div><dt>Interview</dt><dd className="font-semibold">{candidate.interviewedAt?new Date(candidate.interviewedAt).toLocaleDateString('en-GB',{dateStyle:'medium'}):'Not completed'}</dd></div>
              </dl>
              {candidate.interviewedAt ? <>
              <div className="surface-card rounded-3xl p-5 space-y-4">
                <div>
                  <h3 className="font-sans text-[11px] font-bold uppercase tracking-[0.12em] text-[#705b5d]">
                    AI Rubric Summary
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-[#281a1c]">
                    {candidate.summary}
                  </p>
                </div>

                <div className="flex items-start gap-2.5 rounded-2xl border border-[#c5a09b]/40 bg-[#eee5e2]/65 px-4 py-3">
                  <ShieldCheck
                    className="mt-0.5 h-4 w-4 shrink-0 text-[#aa2630]"
                    aria-hidden="true"
                  />
                  <div className="text-xs leading-relaxed text-[#281a1c]">
                    <span className="font-bold">
                      Rubric-locked semantic evaluation · Zero visual/facial scoring
                    </span>
                    <span className="block text-[#514042] mt-0.5">
                      {candidate.integrityNote}
                    </span>
                  </div>
                </div>
              </div>

              {/* 4 Competency Breakdown Bars */}
              <div className="surface-card rounded-3xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-display text-sm font-bold text-[#281a1c]">
                    Competency Breakdown
                  </h3>
                  <span className="rounded-full bg-[#f8f2f0] px-2.5 py-0.5 font-sans text-[11px] font-medium text-[#705b5d] border border-[#c5a09b]/25">
                    0–100 Rubric Scale
                  </span>
                </div>
                <div className="grid gap-3.5 sm:grid-cols-2">
                  {COMPETENCY_META.map((comp) => {
                    const value = candidate.scores[comp.key];
                    return (
                      <div
                        key={comp.key}
                        className="rounded-2xl bg-[#f8f2f0] p-3.5 border border-[#c5a09b]/30 shadow-[inset_0_1px_0_rgba(255,255,255,0.85)]"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs font-semibold text-[#281a1c]">
                          <span>{comp.label}</span>
                          <span className="font-sans text-xs font-bold tabular-nums">
                            {value}/100
                          </span>
                        </div>
                        <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-[#eee5e2]">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${comp.barClass}`}
                            style={{ width: `${Math.min(100, Math.max(0, value))}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Strengths & Growth Areas */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="surface-card rounded-3xl p-5">
                  <h3 className="flex items-center gap-1.5 font-display text-sm font-bold text-[#281a1c]">
                    <Sparkles
                      className="h-4 w-4 text-[#d1876d]"
                      aria-hidden="true"
                    />
                    Verified Strengths
                  </h3>
                  <ul className="mt-3 space-y-2 text-xs leading-relaxed text-[#514042]">
                    {candidate.strengths.map((item, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <span
                          className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#d1876d]"
                          aria-hidden="true"
                        />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="surface-card rounded-3xl p-5">
                  <h3 className="flex items-center gap-1.5 font-display text-sm font-bold text-[#281a1c]">
                    <ClipboardCheck
                      className="h-4 w-4 text-[#c5a09b]"
                      aria-hidden="true"
                    />
                    Probe / Growth Areas
                  </h3>
                  <ul className="mt-3 space-y-2 text-xs leading-relaxed text-[#514042]">
                    {candidate.improvements.map((item, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <span
                          className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#c5a09b]"
                          aria-hidden="true"
                        />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              </> : <p className="text-sm">Interview scores will appear after the candidate completes an interview.</p>}
              </>}
              {tab==='history' && <>
              <RecruiterSessionControls key={candidate.id} applicationId={candidate.id}/>
              <section className="career-review-panel"><h3>Interview history</h3><div className="candidate-review-history">
                {related.filter(a=>a.interviewedAt||a.interviewSchedule).map(a=><button type="button" key={a.id} aria-current={a.id===candidate.id?'true':undefined} onClick={()=>onSelectApplication(a.id)}><span><strong>{a.roleTitle}</strong><small>{a.interviewedAt?'Completed '+new Date(a.interviewedAt).toLocaleString('en-GB'):a.interviewSchedule?'Scheduled '+new Date(a.interviewSchedule.startsAt).toLocaleString('en-GB'):'Not scheduled'}</small></span><span>{a.interviewedAt?a.overallScore+'%':a.interviewTerminatedAt?'Ended':a.status==='Rejected'?'Rejected':'Scheduled'}</span></button>)}
                {!related.some(a=>a.interviewedAt||a.interviewSchedule)&&<p className="career-empty">No interviews have been scheduled or completed.</p>}
              </div></section>
              {(candidate.previousRounds||[]).map(round=><details key={round.round} className="career-review-panel"><summary className="cursor-pointer"><strong>Round {round.round} · {round.overallScore}%</strong> <span className="career-empty">{new Date(round.completedAt).toLocaleString()}</span></summary><p className="mt-3">{round.summary}</p><dl className="candidate-review-dates">{COMPETENCY_META.map(meta=><div key={meta.key}><dt>{meta.label}</dt><dd>{round.scores[meta.key]}%</dd></div>)}</dl>{round.transcript?.map((turn,i)=><article className="mt-3 border-t pt-3 space-y-2" key={turn.id}><strong>Turn {i+1} · {turn.turnScore}%</strong><p>{turn.question}</p><p>{turn.candidateAnswer}</p><AudioPreviewButton active={playingTurnId===turn.id} label="Play Turn (TTS)" activeLabel="Stop Audio" onClick={()=>handlePlayTurn(turn)}/></article>)}</details>)}
              {/* Full Q&A Transcript with TTS Replay */}
              <div className="surface-card rounded-3xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="flex items-center gap-1.5 font-display text-sm font-bold text-[#281a1c]">
                      <MessageSquare
                        className="h-4 w-4 text-[#aa2630]"
                        aria-hidden="true"
                      />
                      Round {candidate.interviewRound||1} transcript ({candidate.transcript.length}{' '}
                      {candidate.transcript.length === 1 ? 'Turn' : 'Turns'})
                    </h3>
                    <p className="text-xs text-[#705b5d]">
                      Replay AI interviewer question + Candidate TTS response turn-by-turn
                    </p>
                  </div>
                </div>

                {candidate.transcript.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-[#c5a09b]/45 bg-[#f8f2f0] p-5 text-center">
                    <p className="text-xs font-medium text-[#514042]">
                      Candidate has not completed their AI interview turns yet.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {candidate.transcript.map((turn, idx) => {
                      const isPlaying = playingTurnId === turn.id;
                      return (
                        <article
                          key={turn.id}
                          className={`rounded-2xl border p-4 transition-colors ${
                            isPlaying
                              ? 'border-[#ca4148] bg-white shadow-sm'
                              : 'border-[#c5a09b]/30 bg-[#f8f2f0]/75'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="rounded-full bg-[#281a1c] px-2.5 py-0.5 font-sans text-[11px] font-bold text-white tabular-nums">
                                Turn {idx + 1}
                              </span>
                              {turn.isFollowUp && (
                                <span className="rounded-full bg-[#c5a09b]/45 border border-[#c5a09b] px-2.5 py-0.5 font-sans text-[10px] font-semibold text-[#281a1c]">
                                  Adaptive Follow-Up
                                </span>
                              )}
                              <span className="rounded-full bg-white px-2.5 py-0.5 font-sans text-[10px] font-medium text-[#514042] border border-[#c5a09b]/30">
                                {formatModeLabel(turn.responseMode)}
                              </span>
                            </div>

                            <div className="flex items-center gap-2">
                              <span className="font-sans text-xs font-bold text-[#281a1c] tabular-nums">
                                Score {turn.turnScore}/100
                              </span>
                              <AudioPreviewButton
                                active={isPlaying}
                                label="Play Turn (TTS)"
                                activeLabel="Stop Audio"
                                onClick={() => handlePlayTurn(turn)}
                              />
                            </div>
                          </div>

                          {isPlaying && (
                            <div className="mt-3 flex items-center justify-between gap-3 rounded-xl bg-[#eee5e2]/70 px-3 py-2 border border-[#c5a09b]/40">
                              <div className="flex items-center gap-2.5">
                                <WaveformVisualizer
                                  active
                                  variant={
                                    playbackPhase === 'candidate'
                                      ? 'candidate'
                                      : 'ai'
                                  }
                                  barCount={10}
                                  className="h-5"
                                />
                                <span className="text-xs font-semibold text-[#281a1c]">
                                  {playbackPhase === 'candidate'
                                    ? 'Speaking Candidate TTS Response…'
                                    : 'Speaking AI Interviewer Question…'}
                                </span>
                              </div>
                              <span className="font-sans text-xs font-bold text-[#514042] tabular-nums">
                                {playbackProgress}%
                              </span>
                            </div>
                          )}

                          <div className="mt-3 space-y-2.5">
                            <div>
                              <span className="font-sans text-[10px] font-bold uppercase tracking-[0.1em] text-[#705b5d]">
                                AI Interviewer
                              </span>
                              <p className="mt-0.5 text-xs font-semibold leading-relaxed text-[#281a1c]">
                                {turn.question}
                              </p>
                            </div>
                            <div className="rounded-xl bg-white p-3 border border-[#c5a09b]/25">
                              <span className="font-sans text-[10px] font-bold uppercase tracking-[0.1em] text-[#705b5d]">
                                Candidate Response
                              </span>
                              <p className="mt-1 text-xs leading-relaxed text-[#514042]">
                                {turn.candidateAnswer}
                              </p>
                            </div>
                            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#705b5d]">
                              <span>
                                <strong className="text-[#514042]">
                                  Rubric Signals:
                                </strong>{' '}
                                {turn.rubricSignal}
                              </span>
                              <span className="font-sans tabular-nums">
                                {turn.durationSeconds}s response
                              </span>
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </div>

              </>}
              {tab==='notes' && <div className="surface-card rounded-3xl p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="recruiter-notes-input"
                    className="font-display text-sm font-bold text-[#281a1c]"
                  >
                    Recruiter notes
                  </label>
                  {notesSavedBanner && (
                    <span
                      role="status"
                      className="inline-flex items-center gap-1 rounded-full bg-[#d1876d]/35 px-2.5 py-0.5 font-sans text-xs font-semibold text-[#281a1c]"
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
                  className="w-full rounded-2xl border border-[#c5a09b]/45 bg-white p-3.5 text-sm text-[#281a1c] placeholder:text-[#705b5d] focus:border-[#aa2630] focus:ring-2 focus:ring-[#aa2630]/20 focus:outline-none transition-colors"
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
              <div className="candidate-decision-footer">
                <span className="font-sans text-[11px] font-semibold uppercase tracking-[0.12em] text-[#705b5d]">
                  Pipeline Decision
                </span>
                <div className="candidate-decision-actions"><span className="candidate-plain-status" data-status={candidate.status}>{candidate.status}</span><SelectDropdown ariaLabel="Pipeline decision" openUpward value={decisionChoice??candidate.status} disabled={decisionBusy} options={[{value:'Screening passed',label:'Pass screening'},{value:'Hired',label:'Mark hired'},{value:'Shortlisted',label:'Shortlist'},{value:'Advanced',label:'Advance'},{value:'Rejected',label:'Reject'},...(!['Screening passed','Hired','Shortlisted','Advanced','Rejected'].includes(candidate.status)?[{value:candidate.status,label:candidate.status}]:[])]} onChange={value=>setDecisionChoice(value as CandidateStatus)}/><button type="button" className="browse-apply-button" disabled={decisionBusy||!decisionChoice||decisionChoice===candidate.status} onClick={()=>{if(decisionChoice)void decide(decisionChoice)}}>{decisionBusy?'Saving…':'Update status'}</button></div>
              </div>
      </div>
    </dialog>
  );
}
