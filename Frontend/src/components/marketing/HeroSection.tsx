import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Play, Square, AudioLines } from 'lucide-react';
import { WideEditorialHero } from './WideEditorialHero';
import {
  heroInterviewStageImg,
} from '../layout/BrandPrimitives';
import { speakText, type SpeakHandle } from '../../utils/tts';

const HERO_VOICE_SAMPLE =
  'Welcome to Define.ai. Walk me through a system decision where you balanced latency, reliability, and team velocity.';

export function HeroSection() {
  const [isPlaying, setIsPlaying] = useState(false);
  const speakHandleRef = useRef<SpeakHandle | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      speakHandleRef.current?.cancel();
      speakHandleRef.current = null;
    };
  }, []);

  const handleTogglePlay = async () => {
    if (isPlaying) {
      speakHandleRef.current?.cancel();
      speakHandleRef.current = null;
      setIsPlaying(false);
      return;
    }

    speakHandleRef.current?.cancel();
    const handle = speakText(
      HERO_VOICE_SAMPLE,
      { voiceName: 'Aria (Warm Studio)', rate: 1.02 },
      {
        onStart: () => {
          if (mountedRef.current) setIsPlaying(true);
        },
        onComplete: () => {
          if (mountedRef.current) setIsPlaying(false);
        },
        onCancel: () => {
          if (mountedRef.current) setIsPlaying(false);
        },
      }
    );

    speakHandleRef.current = handle;
    const result = await handle.promise;
    if (result.cancelled || !mountedRef.current) return;
  };

  return (
    <WideEditorialHero
      scene="home"
      image={heroInterviewStageImg}
      alt="Editorial ink illustration of an interviewer and candidate in conversation"
    >
          <div className="min-w-0 space-y-7">
            <h1 className="font-display text-4xl font-bold tracking-[-0.035em] leading-[1.03] text-[#281a1c] sm:text-5xl lg:text-[3.75rem] xl:text-[4.25rem]">
              Better <span className="hero-hiring-word">hiring</span>.
              <br />
              Built around people.
            </h1>

            <p className="max-w-lg font-sans text-base leading-relaxed text-[#514042] sm:text-lg">
              Discover talent, understand every application and make informed
              decisions. A connected recruitment workspace, built for hiring
              teams and job seekers.
            </p>

            <div className="hero-actions">
              <Link to="/signup?role=company" className="hero-cta hero-cta-primary">
                Start hiring
              </Link>
              <Link to="/signup?role=candidate" className="hero-cta hero-cta-secondary">
                Find a job
              </Link>
            </div>
            <div className="wide-hero-voice">
              <button type="button" className="hero-voice-preview" aria-pressed={isPlaying}
                aria-label={isPlaying ? 'Stop AI Voice' : 'Preview AI Voice'}
                onClick={() => void handleTogglePlay()}>
                <span className="hero-voice-play" aria-hidden="true">
                  {isPlaying ? <Square size={17} fill="currentColor" /> : <Play size={19} fill="currentColor" />}
                </span>
                <span className="hero-voice-copy">
                  <strong>{isPlaying ? 'Stop AI voice' : 'Preview AI voice'}</strong>
                  <span className="hero-voice-caption">{isPlaying ? 'Playing sample…' : 'Sample interview question'}</span>
                </span>
                <AudioLines className="hero-voice-indicator" size={27} strokeWidth={1.5} aria-hidden="true" />
              </button>
            </div>
          </div>
    </WideEditorialHero>
  );
}
