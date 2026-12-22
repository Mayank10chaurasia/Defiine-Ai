import { FilePlus, FileSearch, CalendarCheck, ListChecks, UserRound, Search, Mic, ChartLine, UsersRound, Layers, Scale } from 'lucide-react';

export const HIRING_STEPS = [
  {
    step: '01',
    title: 'Publish a role',
    icon: FilePlus,
    description:
      'Create a job description and share the relevant requirements with applicants.',
  },
  {
    step: '02',
    title: 'Review applications',
    icon: FileSearch,
    description:
      'Review skills, experience and resume analysis. Decide which applicants to shortlist.',
  },
  {
    step: '03',
    title: 'Interview candidates',
    icon: CalendarCheck,
    description:
      'Make interviews available, then review responses and evaluations.',
  },
  {
    step: '04',
    title: 'Make your decision',
    icon: ListChecks,
    description:
      'Compare candidate profiles and track the next step in your pipeline.',
  },
];

export const SEEKER_STEPS = [
  {
    step: '01',
    title: 'Create your profile',
    icon: UserRound,
    description: 'Add your experience and relevant skills.',
  },
  {
    step: '02',
    title: 'Discover roles',
    icon: Search,
    description: 'Browse open jobs and apply to those that suit you.',
  },
  {
    step: '03',
    title: 'Take your interview',
    icon: Mic,
    description:
      'Review invitations and complete the voice or TTS interview when ready.',
  },
  {
    step: '04',
    title: 'Track your progress',
    icon: ChartLine,
    description:
      'Keep track of applications and available interview feedback.',
  },
];

export const APPROACH_PILLARS = [
  {
    title: 'People first',
    icon: UsersRound,
    description:
      'Candidates should know where they stand. Hiring teams should know what needs their attention.',
  },
  {
    title: 'Better context',
    icon: Layers,
    description:
      'Review a candidate’s experience, skills and interview responses together, in one place.',
  },
  {
    title: 'Human judgment',
    icon: Scale,
    description:
      'AI helps organize and review information. The hiring team makes the final decision.',
  },
];

