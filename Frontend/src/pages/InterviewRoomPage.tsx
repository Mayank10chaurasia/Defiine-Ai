import {HandsFree,useQuestionVoice} from '../components/interview/InterviewSpeech';
import {InterviewRecorder,useInterviewTracking} from '../components/interview/InterviewMedia';
import {VoiceAnswerControl} from '../components/interview/VoiceAnswerControl';
import './workspace-layout-options.css';
import './interview-layout-options.css';
import { startInterviewSession, submitInterviewTurn, completeInterviewSession, fetchInterviewControlStatus } from '../api/client';
import { useWorkspaceAppearance } from '../components/dashboard/WorkspaceNavigation';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Camera,
  CheckCircle2,
  Maximize2,
  Mic,
  MicOff,
  VideoOff,
  PhoneOff,
  AudioLines,
  Clock,
  UserRound,
  Minimize2,
  ShieldCheck,
  Video,
  Volume2,
  AlertCircle,
  MessageSquare,
  X,
} from 'lucide-react';
import { DefineLogo, GradientButton } from '../components/layout/BrandPrimitives';
import { useAuth } from '../context/AuthContext';
import { usePlatform } from '../context/PlatformContext';
import type { TranscriptTurn } from '../types/domain';
import {CandidateAvatar} from '../components/profile/ImageFraming';
import { readAgentAnimation } from '../components/interview/AgentAnimationPreference';

type PermissionState = 'pending' | 'granted' | 'denied';

export function InterviewRoomPage() {
  const { roleId } = useParams<{ roleId: string }>();
  const navigate = useNavigate();
  const { user, token, isAuthenticated, isAuthLoading } = useAuth();
  const appearance=useWorkspaceAppearance();
  const preview=import.meta.env.VITE_APPROVED_PREVIEW==='true'&&token==='preview-candidate';
  const activeSample=preview&&new URLSearchParams(window.location.search).get('preview')==='live';
  const { templates, completeInterview, refreshFromBackend, voiceSettings } = usePlatform();

  const job = useMemo(
    () => templates.find((t) => t.id === roleId) ?? null,
    [templates, roleId]
  );

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [stage, setStage] = useState<'setup' | 'live' | 'completed' | 'ended'>(activeSample?'live':'setup');
  const [layout, setLayout] = useState<'side' | 'focus'>(
    () => new URLSearchParams(window.location.search).get('layout') === 'focus' ? 'focus' : 'side'
  );
  const [handsFree,setHandsFree]=useState(false);
  const [textPanel,setTextPanel]=useState(false);
  const [startedAt,setStartedAt]=useState<number|null>(null);
  const agentAnimation=readAgentAnimation(user?.id||'');
  const [micStatus, setMicStatus] = useState<PermissionState>('pending');
  const [camStatus, setCamStatus] = useState<PermissionState>('pending');
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(()=>Boolean(document.fullscreenElement));
  const [micMuted,setMicMuted]=useState(false);
  const [cameraOff,setCameraOff]=useState(false);
  const [elapsed,setElapsed]=useState(0);
  const [confirmLeave,setConfirmLeave]=useState(false);
  const [showRecruiterPreview,setShowRecruiterPreview]=useState(false);
  useEffect(()=>{
    if(stage!=='live')return;
    const started=startedAt??Date.now();
    const tick=()=>setElapsed(Math.max(0,Math.floor((Date.now()-started)/1000)));
    tick();const clock=window.setInterval(tick,1000);
    return ()=>window.clearInterval(clock);
  },[stage,startedAt]);

  const [sessionId,setSessionId]=useState('');
  const [paused,setPaused]=useState(false);
  const [controlError,setControlError]=useState('');
  const [livePrompt,setLivePrompt]=useState('');
  const [totalQuestions,setTotalQuestions]=useState(0);
  const tracking=useInterviewTracking(videoRef,stage==='live'&&!preview&&!paused&&!controlError&&!cameraOff&&camStatus==='granted');
  const [busy,setBusy]=useState(false);
  const [serverError,setServerError]=useState('');
  const [readyToComplete,setReadyToComplete]=useState(false);
  const [integrityWarning,setIntegrityWarning]=useState('');
  const [incidentCount,setIncidentCount]=useState(0);
  const incidents=useRef<{type:string;at:string}[]>([]);
  const liveRef=useRef(false);
  useEffect(()=>{
    if(stage!=='live'||activeSample)return;
    liveRef.current=true;
    const record=(type:string)=>{
      if(!liveRef.current)return;
      const last=incidents.current.at(-1);
      if(last?.type===type&&Date.now()-Date.parse(last.at)<1000)return;
      if(incidents.current.length<200){incidents.current.push({type,at:new Date().toISOString()});setIncidentCount(incidents.current.length);}
      setIntegrityWarning(type==='fullscreen_exit'?'Fullscreen was exited. Please return to fullscreen.':type==='tab_hidden'?'You switched away from the interview tab. Return to this tab.':'The interview window lost focus. Return to the interview.');
    };
    const visibility=()=>{if(document.hidden)record('tab_hidden');};
    const blur=()=>{if(!document.hidden)record('window_focus_lost');};
    const fullscreen=()=>{if(!document.fullscreenElement)record('fullscreen_exit');};
    document.addEventListener('visibilitychange',visibility);window.addEventListener('blur',blur);document.addEventListener('fullscreenchange',fullscreen);
    return()=>{liveRef.current=false;document.removeEventListener('visibilitychange',visibility);window.removeEventListener('blur',blur);document.removeEventListener('fullscreenchange',fullscreen);};
  },[stage,activeSample]);
  const integrityNote=()=>JSON.stringify({observation:'Browser-reported attention events; not proof of misconduct',events:incidents.current});
  const [questionIndex, setQuestionIndex] = useState(0);
  const [answer, setAnswer] = useState('');
  const [turns, setTurns] = useState<TranscriptTurn[]>([]);
  const [finalScore, setFinalScore] = useState<number | null>(null);

  useEffect(() => {
    if (!isAuthLoading && !isAuthenticated) {
      navigate('/login', { replace: true });
    }
  }, [isAuthLoading, isAuthenticated, navigate]);

  const stopMediaTracks = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  }, []);

  const requestMediaPermissions = useCallback(async () => {
    setMediaError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setMicStatus('denied');
      setCamStatus('denied');
      setMediaError('Camera and microphone APIs are not supported in this browser.');
      return;
    }

    try {
      stopMediaTracks();
      const stream = await navigator.mediaDevices.getUserMedia({
        video: true,
        audio: {echoCancellation:true,noiseSuppression:true},
      });
      streamRef.current = stream;
      setMicMuted(false);setCameraOff(false);
      setMicStatus(stream.getAudioTracks().length > 0 ? 'granted' : 'denied');
      setCamStatus(stream.getVideoTracks().length > 0 ? 'granted' : 'denied');
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
    } catch {
      // Try audio-only fallback if camera is missing/blocked
      try {
        const audioOnly = await navigator.mediaDevices.getUserMedia({
          audio: {echoCancellation:true,noiseSuppression:true},
          video: false,
        });
        streamRef.current = audioOnly;
        setMicStatus('granted');
        setCamStatus('denied');
        setMediaError(
          'Microphone granted, but camera access was denied or unavailable. Please allow camera access in your browser.'
        );
      } catch {
        setMicStatus('denied');
        setCamStatus('denied');
        setMediaError(
          'Please allow Microphone and Camera permissions in your browser address bar to continue.'
        );
      }
    }
  }, [stopMediaTracks]);

  useEffect(() => {
    return () => {
      stopMediaTracks();
    };
  }, [isAuthenticated, requestMediaPermissions, stopMediaTracks]);

  useEffect(() => {
    if (videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
    }
  }, [stage]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const enterFullscreen = async () => {
    try {
      if (!document.fullscreenElement && document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen();
      const entered=Boolean(document.fullscreenElement);setIsFullscreen(entered);return entered;
    } catch {return false;}
  };

  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      // Ignore fullscreen errors
    }
  };

  const toggleDevice = async (kind:'audio'|'video') => {
    const current=kind==='audio'?micMuted:cameraOff;
    const tracks=kind==='audio'?streamRef.current?.getAudioTracks():streamRef.current?.getVideoTracks();
    if(!activeSample&&!tracks?.length){await requestMediaPermissions();return;}
    tracks?.forEach(track=>{track.enabled=current;});
    if(kind==='audio')setMicMuted(!current);else setCameraOff(!current);
  };
  useEffect(()=>{
    if(stage!=='live'||preview||!token||!sessionId)return;
    const controller=new AbortController();
    let busy=false;
    const check=async()=>{
      if(busy||controller.signal.aborted)return;
      busy=true;
      try{
        const {interview}=await fetchInterviewControlStatus(token,sessionId,controller.signal);
        if(controller.signal.aborted)return;
        setControlError('');
        setPaused(interview.status==='paused');
        if(interview.status==='terminated'){
          liveRef.current=false;stopMediaTracks();setStage('ended');
          if(document.fullscreenElement)void document.exitFullscreen().catch(()=>{});
          void refreshFromBackend();
        }
      }catch{if(!controller.signal.aborted)setControlError('Unable to check session status. Reconnecting…');}
      finally{busy=false;}
    };
    void check();const timer=window.setInterval(()=>void check(),2500);
    return()=>{controller.abort();window.clearInterval(timer);};
  },[stage,preview,token,sessionId,stopMediaTracks,refreshFromBackend]);
  const interactionLocked=(!activeSample&&!isFullscreen)||paused||Boolean(controlError);
  const {speaking,status:voiceStatus,play:speakQuestion,stop:stopQuestionAudio}=useQuestionVoice(
    preview?'':token||'',sessionId,turns.length,livePrompt||job?.questions[questionIndex]?.prompt||'',
    stage==='live'&&!interactionLocked&&!readyToComplete&&!busy&&!confirmLeave,
    !preview&&voiceSettings.autoSpeakQuestions
  );
  const leaveCall = async () => {
    liveRef.current=false;
    stopMediaTracks();
    stopQuestionAudio();
    if(document.fullscreenElement)await document.exitFullscreen().catch(()=>{});
    navigate('/candidate?tab=upcoming');
  };
  const handleBeginInterview = async () => {
    if(busy||!job||!user||!token)return;
    setBusy(true);setServerError('');
    // Request fullscreen directly in the button gesture, before network or permission awaits.
    if(!await enterFullscreen()&&!activeSample){setServerError('Fullscreen is required. Allow fullscreen in your browser and try again.');setBusy(false);return;}
    try {
      if(!preview){
        const res=await startInterviewSession({candidateName:user.name,candidateEmail:user.email,roleId:job.id},token);
        setTextPanel(true);setSessionId(res.interview.id);setLivePrompt(res.currentQuestion?.prompt||'');setTotalQuestions(res.totalQuestions);
        setQuestionIndex(res.questionIndex);setTurns(res.interview.turns||[]);setReadyToComplete(Boolean(res.interview.readyToComplete));setPaused(res.interview.status==='paused');
        const start=Date.parse(res.interview.startedAt);setStartedAt(Number.isFinite(start)?start:Date.now());
      }
    }catch(e){setServerError(e instanceof Error?e.message:'Unable to start interview.');setBusy(false);if(document.fullscreenElement)await document.exitFullscreen().catch(()=>{});return;}
    if (micStatus !== 'granted' || camStatus !== 'granted') {
      await requestMediaPermissions();
    }
    if(preview)setStartedAt(Date.now());
    setBusy(false);
    setStage('live');
    if(!document.fullscreenElement)setIntegrityWarning('Fullscreen is unavailable. Use the fullscreen button if your browser allows it.');
  };

  const submitAnswer = async (response:string,responseMode:TranscriptTurn['responseMode'],audioB64?:string,durationSeconds=0) => {
    if (!job||busy||paused||controlError||(!activeSample&&!document.fullscreenElement)) return;
    stopQuestionAudio();
    if(!preview&&sessionId&&token){
      setBusy(true);setServerError('');
      try{
        if(!readyToComplete){
          if(!response.trim()&&!audioB64)return;
          const res=await submitInterviewTurn(sessionId,{answer:response.trim(),responseMode,durationSeconds,audioB64,telemetry:responseMode==='voice'?tracking.samples.current:[]},token);
          tracking.samples.current=[];
          setTurns(res.interview.turns);setAnswer('');setQuestionIndex(res.nextQuestionIndex);
          if(res.nextAction!=='ready_to_complete'){setLivePrompt(res.followUp?.prompt||res.nextQuestion?.prompt||'');return;}
          setReadyToComplete(true);
        }
        const result=await completeInterviewSession(sessionId,{integrityNote:integrityNote()},token);
        setFinalScore(result.evaluation?.overallScore??null);liveRef.current=false;stopMediaTracks();setStage('completed');
        if(document.fullscreenElement)await document.exitFullscreen().catch(()=>{});
        void refreshFromBackend();
      }catch(e){setServerError(e instanceof Error?e.message:'Could not submit. Please retry.');}
      finally{setBusy(false);}
      return;
    }
    const trimmed = response.trim();
    if (!trimmed) return;

    const questions = job.questions;
    const currentQ = questions[questionIndex];
    const wordCount = trimmed.split(/\s+/).length;
    const turnScore = Math.min(96, Math.max(68, 66 + Math.floor(wordCount / 2)));

    const turn: TranscriptTurn = {
      id: `turn-${Date.now()}-${questionIndex}`,
      questionIndex,
      question: currentQ?.prompt ?? 'Tell us about your relevant experience.',
      isFollowUp: false,
      candidateAnswer: trimmed,
      responseMode,
      durationSeconds: Math.max(15, wordCount * 2),
      turnScore,
      rubricSignal:
        currentQ?.expectedSignals.slice(0, 2).join(', ') || 'Structured response',
      timestamp: new Date().toISOString(),
    };

    const nextTurns = [...turns, turn];
    setTurns(nextTurns);
    setAnswer('');

    if (questionIndex + 1 < questions.length) {
      setQuestionIndex((prev) => prev + 1);
      return;
    }

    if(activeSample){
      liveRef.current=false;stopMediaTracks();
      if(document.fullscreenElement)await document.exitFullscreen().catch(()=>{});
      setStage('completed');return;
    }
    const avg = Math.round(
      nextTurns.reduce((sum, t) => sum + t.turnScore, 0) / nextTurns.length
    );

    completeInterview({
      name: user?.name || 'Candidate',
      email: user?.email || 'candidate@define.ai',
      roleId: job.id,
      roleTitle: job.roleTitle,
      overallScore: avg,
      scores: {
        technical: avg,
        communication: Math.min(98, avg + 3),
        problemSolving: avg,
        roleAlignment: Math.max(70, avg - 2),
      },
      summary: `Completed ${nextTurns.length} structured AI interview questions for ${job.roleTitle}.`,
      strengths: ['Clear structured communication', 'Relevant role experience'],
      improvements: ['Include concrete latency or scale metrics'],
      integrityNote: integrityNote(),
      transcript: nextTurns,
    });

    setFinalScore(avg);
    liveRef.current=false;
    stopMediaTracks();
    if (document.fullscreenElement) {
      try {
        await document.exitFullscreen();
      } catch {
        // Ignore
      }
    }
    setStage('completed');
  };

  const handleSubmitTurn = (e:React.FormEvent)=>{e.preventDefault();void submitAnswer(answer,'tts');};

  if (isAuthLoading || !job) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#fcf9f7] text-sm text-[#514042]">
        Preparing interview room...
      </div>
    );
  }

  return (
    <div className="workspace-shell min-h-screen flex flex-col text-[#281a1c]" data-theme={stage==='live'||appearance.dark?"dark":"light"} data-call-stage={stage} data-interview-layout={layout}>
      {/* Studio Top Bar */}
      <header className="workspace-topbar interview-topbar flex items-center justify-between gap-4 border-b border-[#eee5e2] px-6 py-3.5">
        <div className="flex items-center gap-4">
          <DefineLogo size="sm" />
          <div className="hidden sm:block border-l border-[#eee5e2] pl-4">
            <p className="font-display text-sm font-bold text-[#281a1c]">
              {job.roleTitle}
            </p>
            <p className="text-[11px] text-[#705b5d]">
              {job.department} · Structured AI Interview
            </p>
          </div>
        </div>

        {stage==='live'?<div className="call-header-status"><span className="call-live-indicator" data-preview={activeSample}>{activeSample?'Design preview':paused?'Paused by recruiter':'Interview in progress'}</span><span className="call-timer"><Clock size={15} aria-hidden="true"/>{String(Math.floor(elapsed/60)).padStart(2,'0')}:{String(elapsed%60).padStart(2,'0')}</span></div>:<>
        <div className="flex items-center gap-2.5">
          <span className="interview-device-status" data-ready={micStatus === 'granted'}
          >
            <Mic className="h-3 w-3" aria-hidden="true" />
            Mic {micStatus === 'granted' ? 'Ready' : 'Needed'}
          </span>
          <span className="interview-device-status" data-ready={camStatus === 'granted'}
          >
            <Camera className="h-3 w-3" aria-hidden="true" />
            Camera {camStatus === 'granted' ? 'Ready' : 'Needed'}
          </span>
          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            aria-label={isFullscreen ? 'Fullscreen active' : 'Enter fullscreen'}
            className="rounded-lg border border-[#eee5e2] bg-white p-2 text-[#514042] hover:bg-[#f8f2f0] cursor-pointer"
          >
            {isFullscreen ? (
              <Minimize2 className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Maximize2 className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>
        </>}
      </header>

      <main className={stage==='live'?'workspace-content call-main':'workspace-content flex-1 flex flex-col items-center justify-center p-4 sm:p-8 gap-4'}>
        {serverError&&<p role="alert" className="profile-error w-full max-w-3xl">{serverError}</p>}
        {stage==='live'&&(paused||controlError)&&<div role="status" className="interview-integrity-banner"><AlertCircle size={20}/><div><strong>{paused?'Interview paused by recruiter':'Connection interrupted'}</strong><p>{paused?'Your submitted answers are saved. Wait for the recruiter to resume.':controlError}</p></div></div>}
        {stage==='ended'&&<section className="device-check-panel"><div><h1 className="device-check-title">Interview ended by recruiter</h1><p className="device-check-description">This round is closed and cannot be rejoined. Check your application for further updates.</p></div><button type="button" className="device-check-permission" onClick={()=>navigate('/candidate?tab=applied')}>Return to applications</button></section>}
        {stage==='live'&&integrityWarning&&<div role="alert" className="interview-integrity-banner"><AlertCircle size={20}/><div><strong>Interview attention warning</strong><p>{integrityWarning} Browser-reported events: {incidentCount}.</p></div><button type="button" className="profile-outline-button" onClick={()=>{void enterFullscreen();setIntegrityWarning('');}}>Return to interview</button></div>}
        {stage === 'live' && <div className="interview-layout-toolbar">
          <div className="workspace-layout-choice" role="group" aria-label="Interview room layout">
            <button type="button" aria-pressed={layout === 'side'} onClick={() => setLayout('side')}>Video first</button>
            <button type="button" aria-pressed={layout === 'focus'} onClick={() => setLayout('focus')}>Question first</button>
          </div>
        </div>}
        {stage === 'setup' && (
          <div className="device-check-panel">
            {/* Live Camera Preview */}
            <div className="space-y-3">
              <div className="device-preview-frame">
                <video
                  ref={videoRef}
                  autoPlay
                  muted
                  playsInline
                  className={`h-full w-full object-cover ${
                    camStatus === 'granted' ? 'block' : 'hidden'
                  }`}
                />
                {camStatus !== 'granted' && (
                  <div className="text-center px-4 space-y-2">
                    <Video
                      className="h-8 w-8 mx-auto text-neutral-300"
                      aria-hidden="true"
                    />
                    <p className="text-xs text-white/80">
                      Camera preview will appear once permission is granted
                    </p>
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => void requestMediaPermissions()}
                className="device-check-permission"
              >
                {micStatus === 'granted' && camStatus === 'granted'
                  ? 'Recheck Camera & Microphone'
                  : 'Allow Camera & Microphone'}
              </button>
            </div>

            {/* Instructions & Start CTA */}
            <div className="space-y-5">
              <div>
                <span className="device-check-label">
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  Pre-Interview Check
                </span>
                <h1 className="device-check-title">
                  Ready to begin?
                </h1>
                <p className="device-check-description">
                  This session runs in fullscreen and requires microphone and camera
                  permissions. Optional hands-free mode streams speech for live captions and submits after 2.2 seconds of silence. Submitted recordings go to the interview service for transcription. Camera tracking runs locally. Look at the center of your screen for three seconds before answering. Voice responses include eye and head movement estimates for human review only. They do not change your score. Video stays on this device. Keep the interview tab and window active. Switching away or exiting fullscreen is recorded as an attention event, not proof of misconduct.
                </p>
              </div>

              {mediaError && (
                <div className="flex items-start gap-2 rounded-xl border border-[#aa2630]/30 bg-[#aa2630]/8 p-3 text-xs text-[#aa2630]">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{mediaError}</span>
                </div>
              )}

              <GradientButton
                type="button"
                variant="primary"
                size="md"
                className="device-check-start w-full"
                onClick={() => void handleBeginInterview()} disabled={busy}
              >
                <Maximize2 className="h-4 w-4" aria-hidden="true" />
                Enter Fullscreen &amp; Start Interview
              </GradientButton>
            </div>
          </div>
        )}

        {stage === 'live' && (
          <div className="call-workspace" data-text-panel={textPanel}>
            <section className="call-stage" aria-label="Video call participants">
              <div className="call-stage-heading"><div><h1>Interview room</h1><p>{job.roleTitle}</p></div><span className="call-participant-count"><UserRound size={16} aria-hidden="true"/> {activeSample&&showRecruiterPreview?'3 preview tiles':'2 participant tiles'}</span></div>
              {activeSample&&<p className="call-preview-notice">Interactive design preview · No camera, microphone or external agent connected.</p>}
              {!preview&&tracking.status&&<div className="voice-answer-controls"><div><span>{tracking.status}</span><button type="button" className="call-secondary-button" disabled={busy||interactionLocked} onClick={tracking.reset}>Recalibrate</button></div></div>}
              <div className="call-video-grid" data-recruiter-preview={activeSample&&showRecruiterPreview}>
                <article className="call-video-tile call-agent-tile">
                  <div className="call-agent-mark" data-speaking={speaking} aria-hidden="true">
                    {agentAnimation==='orbital'?<div className="agent-orbital"><i/><i/><i/><b/></div>:<div className="agent-waveform"><i/><i/><i/><i/><i/><i/><i/><i/></div>}
                  </div>
                  <p className="call-tile-center-title">AI interviewer</p>
                  <p className="call-tile-center-subtitle">{voiceStatus || (activeSample ? 'Agent UI preview' : 'Ready to read the question')}</p>
                  <span className="sr-only"><AudioLines size={15} aria-hidden="true"/> Voice interviewer</span>
                </article>
                <article className="call-video-tile call-camera-tile">
                  <video ref={videoRef} autoPlay muted playsInline className={camStatus==='granted'&&!cameraOff?'call-video-feed':'hidden'}/>
                  {(camStatus!=='granted'||cameraOff)&&<div className="call-camera-placeholder"><CandidateAvatar className="call-candidate-avatar" fallback={(user?.name||'Candidate').charAt(0).toUpperCase()}/><p>{cameraOff?'Camera off':activeSample?'Camera preview':'Camera unavailable'}</p></div>}
                  <div className="call-tile-caption"><span>{user?.name||'Candidate'} <small>· You</small></span>{micMuted?<MicOff size={17} aria-label="Microphone muted"/>:<Mic size={17} aria-label="Microphone control"/>}</div>
                </article>
                {activeSample&&showRecruiterPreview&&<article className="call-video-tile call-recruiter-preview" aria-label="Recruiter tile design preview">
                  <div className="call-camera-placeholder"><span className="call-candidate-avatar"><UserRound size={28}/></span><p>Recruiter</p><small>Design preview · No remote video</small></div>
                  <div className="call-tile-caption"><span>Optional HR participant</span><button type="button" className="call-secondary-button" aria-label="Hide recruiter tile" onClick={()=>setShowRecruiterPreview(false)}>Hide</button></div>
                </article>}
              </div>
              {activeSample&&<button type="button" className="call-secondary-button recruiter-preview-toggle" aria-pressed={showRecruiterPreview} onClick={()=>setShowRecruiterPreview(v=>!v)}>{showRecruiterPreview?'Hide recruiter tile preview':'Show recruiter tile preview'}</button>}
              {mediaError&&!activeSample&&<p role="alert" className="call-preview-notice">{mediaError}</p>}
              <div className="call-control-bar" aria-label="Call controls">
                <div className="call-control-group">
                  <button type="button" aria-label={micMuted?'Unmute microphone':'Mute microphone'} aria-pressed={micMuted} onClick={()=>void toggleDevice('audio')} disabled={interactionLocked} data-off={micMuted}><span>{micMuted?<MicOff size={21}/>:<Mic size={21}/>}</span><small>{micMuted?'Unmute':'Mute'}</small></button>
                  <button type="button" aria-label={cameraOff?'Turn camera on':'Turn camera off'} aria-pressed={cameraOff} onClick={()=>void toggleDevice('video')} disabled={interactionLocked} data-off={cameraOff}><span>{cameraOff?<VideoOff size={21}/>:<Video size={21}/>}</span><small>{cameraOff?'Camera on':'Camera off'}</small></button>
                  <button type="button" aria-label={speaking?'Interrupt AI':'Listen to question'} onClick={speaking?stopQuestionAudio:()=>void speakQuestion()} disabled={interactionLocked||readyToComplete||busy}><span><Volume2 size={21}/></span><small>{speaking?'Interrupt':'Listen'}</small></button>
                  <button type="button" aria-label="Text response" aria-pressed={textPanel} disabled={interactionLocked} onClick={()=>setTextPanel(v=>!v)}><span><MessageSquare size={21}/></span><small>Text response</small></button>
                  <button type="button" aria-label="Enter fullscreen" disabled={isFullscreen} onClick={()=>void enterFullscreen()}><span><Maximize2 size={21}/></span><small>Fullscreen</small></button>
                </div>
                <button type="button" className="call-end-button call-hangup" aria-label="Leave call" title="Leave call" onClick={()=>setConfirmLeave(true)}><PhoneOff size={21} aria-hidden="true"/></button>
              </div>
               {!preview&&!readyToComplete&&handsFree?<HandsFree trackAnswer={tracking.trackAnswer} key={sessionId+':'+turns.length} stream={streamRef} token={token||''} id={sessionId} turn={turns.length} speaking={speaking} disabled={busy||interactionLocked||micMuted||confirmLeave} interrupt={stopQuestionAudio} submit={(audio,seconds)=>void submitAnswer('','voice',audio,seconds)} exit={()=>setHandsFree(false)}/>:!preview&&!readyToComplete?<InterviewRecorder trackAnswer={tracking.trackAnswer} liveDisabled={interactionLocked||micMuted||confirmLeave} enableLive={()=>setHandsFree(true)} key={sessionId+':'+turns.length} stream={streamRef} busy={busy} disabled={interactionLocked||speaking||micMuted} submit={(audio,seconds)=>void submitAnswer('','voice',audio,seconds)}/>:<VoiceAnswerControl resetKey={sessionId+':'+questionIndex+':'+livePrompt} disabled={interactionLocked||(!readyToComplete&&(speaking||micMuted))} busy={busy} readyToComplete={readyToComplete} onSubmit={response=>submitAnswer(response,'voice')} onTextRequest={text=>{setAnswer(text);setTextPanel(true)}}/>}
              {!activeSample&&!isFullscreen&&<div className="fullscreen-required-overlay" role="alertdialog" aria-label="Fullscreen required"><section><h2>Fullscreen required</h2><p>Interview controls are locked until you return to fullscreen.</p><button type="button" className="browse-apply-button" onClick={()=>void enterFullscreen()}>Return to fullscreen</button><button type="button" className="call-secondary-button" onClick={()=>setConfirmLeave(true)}>Leave interview</button></section></div>}
              {confirmLeave&&<div role="dialog" aria-modal="true" aria-labelledby="leave-call-title" className="call-leave-overlay"><section className="call-leave-dialog"><h2 id="leave-call-title">Leave the interview?</h2><p>Leaving stops your local camera and microphone. Submitted answers are saved; you can return to your unfinished interview.</p><div><button type="button" className="call-secondary-button" onClick={()=>setConfirmLeave(false)}>Stay in call</button><button type="button" className="call-end-button" onClick={()=>void leaveCall()}>Leave call</button></div></section></div>}
            </section>
            {textPanel&&<aside className="call-question-pane" aria-label="Text response">
              <header><h2>Interview question</h2><span className="call-question-counter">{questionIndex+1} / {totalQuestions||Math.max(1,job.questions.length)}</span><button type="button" className="profile-media-close" aria-label="Close text response" onClick={()=>setTextPanel(false)}><X size={20}/></button></header>
              <progress value={questionIndex+1} max={totalQuestions||Math.max(1,job.questions.length)} aria-label="Interview progress"/>
              <div className="call-question-content"><span className="call-question-kicker">{readyToComplete?'Ready to submit':'Current question'}</span><p>{readyToComplete?'Your responses have been saved. Submit to finish the interview.':livePrompt||job.questions[questionIndex]?.prompt||'Tell us about your relevant experience.'}</p></div>
              <form onSubmit={handleSubmitTurn} className="call-response">
                <label htmlFor="fullscreen-interview-answer">Your response</label>
                <p>{handsFree?'Typing switches to manual mode.':'Enter your response when ready.'}</p>
                <textarea id="fullscreen-interview-answer" rows={6} required={!readyToComplete} disabled={interactionLocked||readyToComplete||busy} value={answer} onChange={e=>{setHandsFree(false);setAnswer(e.target.value)}} placeholder="Type your response…"/>
                <GradientButton disabled={interactionLocked||busy||(!readyToComplete&&!answer.trim())} type="submit" variant="primary" size="md">{busy?"Submitting…":readyToComplete?"Retry final submission":!preview?"Submit response":questionIndex+1<job.questions.length?"Submit & next question":"Finish & submit interview"}</GradientButton>
              </form>
              <footer><ShieldCheck size={17} aria-hidden="true"/><span>{activeSample?'Sample questions only. This is not a connected agent session.':'Keep this interview window active. Browser focus changes may be recorded as attention events.'}</span></footer>
            </aside>}
          </div>
        )}

        {stage === 'completed' && (
          <div className="w-full max-w-md rounded-2xl border border-[#eee5e2] bg-white p-8 text-center space-y-5">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#f8f2f0] text-[#aa2630]">
              <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
            </span>
            <div className="space-y-1.5">
              <h1 className="font-display text-2xl font-bold text-[#281a1c]">
                {activeSample?'Sample interview complete':'Interview submitted'}
              </h1>
              <p className="text-sm text-[#705b5d]">
                {activeSample?'You completed the interactive sample. No interview was submitted to an external service.':<>Your structured interview for <span className="font-semibold text-[#281a1c]">{job.roleTitle}</span> has been scored.</>}
              </p>
            </div>
            {finalScore !== null && (
              <div className="rounded-xl border border-[#eee5e2] bg-[#fcf9f7] py-3 px-4">
                <p className="text-xs text-[#705b5d]">AI Rubric Score</p>
                <p className="font-display text-3xl font-bold text-[#aa2630]">
                  {finalScore}%
                </p>
              </div>
            )}
            <GradientButton
              type="button"
              variant="primary"
              size="md"
              className="w-full"
              onClick={() => navigate('/candidate')}
            >
              Back to Candidate Dashboard
            </GradientButton>
          </div>
        )}
      </main>
    </div>
  );
}

export default InterviewRoomPage;
