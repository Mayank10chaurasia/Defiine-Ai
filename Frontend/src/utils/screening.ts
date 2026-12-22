import type { CandidateRecord } from '../types/domain';

export function passedScreening(record: CandidateRecord) {
  return record.atsDecision === 'accepted' && (record.atsScore ?? 0) >= 75;
}

export function screeningLabel(record?: CandidateRecord) {
  if (record?.status !== 'New') return '';
  if (record.atsDecision === 'pending') return 'ATS processing';
  if (record.atsDecision === 'delayed') return 'Scoring delayed';
  return '';
}
