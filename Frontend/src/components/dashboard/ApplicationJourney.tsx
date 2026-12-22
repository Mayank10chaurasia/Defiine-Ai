import { Check } from "lucide-react";
import type { ApplicationEvent, CandidateRecord, CompetencyScores } from "../../types/domain";
import {
  applicationEvents,
  applicationEventLabel,
  eventDate,
} from "../../utils/applicationEvents";
import "./application-journey.css";

const COMPETENCIES: Array<{ key: keyof CompetencyScores; label: string }> = [
  { key: "technical", label: "Technical depth" },
  { key: "communication", label: "Communication" },
  { key: "problemSolving", label: "Problem solving" },
  { key: "roleAlignment", label: "Role alignment" },
];

export function AtsScreeningCard({ record }: { record: CandidateRecord }) {
  const score = typeof record.atsScore === "number" ? Math.round(record.atsScore) : null;
  const expectsAts =
    record.atsDecision === "accepted" ||
    record.atsDecision === "rejected" ||
    record.status === "Screening passed";
  if (score === null && !expectsAts) return null;
  const outcome =
    record.atsDecision === "accepted"
      ? "Accepted for interview"
      : record.atsDecision === "rejected"
        ? "Not shortlisted — minimum 75 required."
        : "Screening result";
  return (
    <section className="application-screening-summary" data-decision={record.atsDecision}>
      <header>
        <div>
          <h3>ATS screening</h3>
          <p>{outcome}</p>
        </div>
        {score !== null ? (
          <strong>
            {score}
            <small>/100</small>
          </strong>
        ) : (
          <strong data-unavailable="true">Not available</strong>
        )}
      </header>
      {score !== null && (
        <div
          className="application-screening-track"
          role="meter"
          aria-label="ATS screening score"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={score}
        >
          <i style={{ width: Math.min(100, Math.max(0, score)) + "%" }} />
        </div>
      )}
      {record.atsMatchedSkills?.length ? (
        <p>
          <b>Matched skills:</b> {record.atsMatchedSkills.join(", ")}
        </p>
      ) : null}
      {record.atsMissingSkills?.length ? (
        <p>
          <b>Skills to strengthen:</b> {record.atsMissingSkills.join(", ")}
        </p>
      ) : null}
      {record.atsRecommendations?.length ? (
        <p>
          <b>Recommendations:</b> {record.atsRecommendations.join(" ")}
        </p>
      ) : null}
    </section>
  );
}

function isScreeningOutcomeEvent(
  record: CandidateRecord,
  event: ApplicationEvent | undefined,
  events: ApplicationEvent[],
): boolean {
  if (!event || event.kind !== "status") return false;
  if (event.status === "Screening passed") return true;
  if (event.at && record.atsScreenedAt && event.at === record.atsScreenedAt) {
    return true;
  }
  const targetStatus =
    record.atsDecision === "accepted"
      ? "Shortlisted"
      : record.atsDecision === "rejected"
        ? "Rejected"
        : undefined;
  if (!targetStatus || event.status !== targetStatus) return false;
  const firstMatch = events.find(
    (e) => e.kind === "status" && e.status === targetStatus,
  );
  return firstMatch === event;
}

/** Shared permanently expanded status + associated result card for selected timeline event. */
export function ApplicationEventDetails({
  record,
  event,
  isLatest,
  fallbackStatus,
  fallbackDate,
  audience = "candidate",
}: {
  record: CandidateRecord;
  event?: ApplicationEvent;
  isLatest: boolean;
  fallbackStatus?: string;
  fallbackDate?: string;
  audience?: "candidate" | "recruiter";
}) {
  const events = applicationEvents(record);
  const title = event
    ? isLatest && fallbackStatus
      ? fallbackStatus
      : applicationEventLabel(event)
    : fallbackStatus || record.status;
  const stageAttr =
    event?.kind === "status"
      ? event.status
      : title === record.status
        ? record.status
        : undefined;
  const dateStr = event?.at || fallbackDate || record.appliedAt;

  const matchedRound =
    event?.kind === "completed"
      ? record.previousRounds?.find((r) => r.round === event.round) ??
        ((event.round === undefined ||
          event.round === (record.interviewRound ?? 1)) &&
        record.interviewedAt
          ? {
              round: record.interviewRound ?? 1,
              overallScore: record.overallScore,
              completedAt: record.interviewedAt,
              scores: record.scores,
              summary: record.summary,
            }
          : undefined)
      : undefined;

  const description = (() => {
    if (!event) return "Application is progressing through the recruitment process.";
    switch (event.kind) {
      case "applied":
        return "Application received and saved for review.";
      case "scheduled":
        return "Video interview scheduled.";
      case "rescheduled":
        return "Video interview rescheduled.";
      case "terminated":
        return "Interview ended by the recruiter.";
      case "completed":
        return audience === "candidate"
          ? "The hiring team is reviewing your application."
          : matchedRound
            ? "Evaluation recorded for this interview session."
            : "Interview session completed.";
      case "status":
        if (event.status === "Screening passed")
          return "Application passed initial ATS screening.";
        if (event.status === "Shortlisted")
          return "Application was shortlisted for further review.";
        if (event.status === "Advanced")
          return "Candidate advanced to the next stage of the hiring process.";
        if (event.status === "Hired")
          return "The hiring team has marked this application as hired.";
        if (event.status === "Rejected")
          return "This application did not progress to the next stage for this role.";
        return `Application status updated to ${event.status || record.status}.`;
    }
  })();

  const metaLines: Array<{ label: string; value: string }> = [];
  if (event?.kind === "scheduled" || event?.kind === "rescheduled") {
    if (event.startsAt) {
      metaLines.push({ label: "Scheduled", value: eventDate(event.startsAt) });
    }
    if (
      record.interviewSchedule?.startsAt === event.startsAt &&
      record.interviewSchedule?.durationMinutes
    ) {
      metaLines.push({
        label: "Duration",
        value: `${record.interviewSchedule.durationMinutes} min`,
      });
    }
  }

  // Always show ATS card on latest event (preserving original working behavior, including
  // backend applyScreening() outcomes like Shortlisted/Rejected) and on the screening event
  // itself; hide it on unrelated historical events (e.g., Application submitted).
  const hasAts = typeof record.atsScore === "number";
  const expectsAts =
    record.atsDecision === "accepted" ||
    record.atsDecision === "rejected" ||
    record.status === "Screening passed";
  const showAtsCard =
    (hasAts || expectsAts) &&
    (isLatest || isScreeningOutcomeEvent(record, event, events));

  return (
    <>
      <section className="application-status-summary">
        <div className="application-status-summary-head">
          <div>
            <span>{isLatest ? "Current status" : "Status at this stage"}</span>
            <h3 data-stage={stageAttr}>{title}</h3>
          </div>
          {dateStr && <time>{eventDate(dateStr)}</time>}
        </div>
        <p>{description}</p>
        {metaLines.length > 0 && (
          <div className="application-status-meta">
            {metaLines.map((m) => (
              <span key={m.label}>
                <strong>{m.label}:</strong> {m.value}
              </span>
            ))}
          </div>
        )}
      </section>

      {showAtsCard && <AtsScreeningCard record={record} />}

      {matchedRound && (
        <section className="application-screening-summary" data-decision="accepted">
          <header>
            <div>
              <h3>Round {matchedRound.round} interview result</h3>
              <p>
                {audience === "recruiter" && matchedRound.summary
                  ? matchedRound.summary
                  : `Completed ${eventDate(matchedRound.completedAt)}`}
              </p>
            </div>
            <strong>
              {Math.round(matchedRound.overallScore)}
              <small>/100</small>
            </strong>
          </header>
          <div
            className="application-screening-track"
            role="meter"
            aria-label="Interview score"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(matchedRound.overallScore)}
          >
            <i
              style={{
                width: Math.min(100, Math.max(0, matchedRound.overallScore)) + "%",
              }}
            />
          </div>
          {audience === "recruiter" && matchedRound.scores && (
            <div className="grid gap-2 mt-3">
              {COMPETENCIES.map(({ key, label }) => {
                const val = Math.round(matchedRound.scores![key]);
                return (
                  <div
                    key={key}
                    className="grid grid-cols-[120px_minmax(0,1fr)_52px] items-center gap-3 text-[13px]"
                  >
                    <span className="text-[var(--ws-muted)]">{label}</span>
                    <span className="application-screening-track m-0!">
                      <i style={{ width: Math.min(100, Math.max(0, val)) + "%" }} />
                    </span>
                    <strong className="text-right tabular-nums text-[#087047] dark:text-[#81dfb2]">
                      {val}
                      <small className="text-[11px] font-medium">/100</small>
                    </strong>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}
    </>
  );
}

export function ApplicationJourney({
  record,
  showCurrentStatus = true,
  selectedIndex,
  onSelectEvent,
}: {
  record: CandidateRecord;
  showCurrentStatus?: boolean;
  selectedIndex?: number;
  onSelectEvent?: (event: ApplicationEvent, index: number) => void;
  audience?: "candidate" | "recruiter";
}) {
  const events = applicationEvents(record);
  const selectable = typeof onSelectEvent === "function";
  const activeIdx =
    selectedIndex !== undefined ? selectedIndex : Math.max(0, events.length - 1);

  return (
    <section className="application-journey">
      <header>
        <h3>Application timeline</h3>
        {showCurrentStatus && (
          <span>
            Current status:{" "}
            <strong data-stage={record.status}>{record.status}</strong>
          </span>
        )}
      </header>
      {events.length ? (
        <ol>
          {events.map((event, i) => {
            const isSelected = i === activeIdx;
            const isLatest = i === events.length - 1;
            const content = (
              <>
                <span className="journey-marker" aria-hidden="true">
                  <Check size={14} />
                </span>
                <div>
                  <strong
                    data-stage={event.kind === "status" ? event.status : undefined}
                  >
                    {applicationEventLabel(event)}
                  </strong>
                  {event.startsAt && (
                    <p>Interview: {eventDate(event.startsAt)}</p>
                  )}
                </div>
                {event.at && (
                  <time dateTime={event.at}>{eventDate(event.at)}</time>
                )}
              </>
            );
            return (
              <li
                key={i}
                className={selectable ? "journey-selectable" : undefined}
                data-latest={isLatest ? "true" : "false"}
                data-selectable={selectable ? "true" : undefined}
                data-selected={selectable && isSelected ? "true" : undefined}
              >
                {selectable ? (
                  <button
                    type="button"
                    className="journey-event-btn"
                    aria-pressed={isSelected}
                    onClick={() => onSelectEvent(event, i)}
                  >
                    {content}
                  </button>
                ) : (
                  content
                )}
              </li>
            );
          })}
        </ol>
      ) : (
        <p>No application events available.</p>
      )}
    </section>
  );
}
