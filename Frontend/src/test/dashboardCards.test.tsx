import { render, screen, fireEvent, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { RecruiterDashboardCanvas, makeTrend } from '../components/dashboard/RecruiterDashboardCanvas';
import { SEED_PLATFORM_STATE } from '../data/mockData';

const records = SEED_PLATFORM_STATE.candidates;
const sum = (data: ReturnType<typeof makeTrend>, series: number) => data.reduce((a, b) => a + b.values[series], 0);

describe('Reusable recruiter dashboard canvas', () => {
  it('counts only timestamped events in the selected UTC calendar period', () => {
    const now = Date.parse('2026-12-04T10:00:00Z');
    const trend = makeTrend(records, 7, now);
    expect(trend).toHaveLength(7);
    expect(sum(trend, 0)).toBe(records.filter(r => r.appliedAt >= '2026-11-28' && r.appliedAt < '2026-12-05').length);
    expect(sum(trend, 1)).toBe(records.filter(r => r.interviewedAt && r.interviewedAt >= '2026-11-28' && r.interviewedAt < '2026-12-05').length);
    expect(makeTrend([], 90, now).every(point => point.values.every(n => n === 0))).toBe(true);
  });
  it('renders all four archetypes, updates the period and preserves review actions', () => {
    const onReview = vi.fn(), onViewAll = vi.fn();
    render(<RecruiterDashboardCanvas candidates={records} visibleCandidates={records} requisitions={[]} onReview={onReview} onViewAll={onViewAll} />);
    expect(screen.getAllByRole('article')).toHaveLength(7);
    expect(screen.getByRole('heading', { name: 'Hiring activity' })).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Reporting period'));fireEvent.click(screen.getByRole('option',{name:'Last 7 days'}));
    expect(screen.getByRole('heading', { name: 'Applications' })).toBeInTheDocument();
    expect(screen.getAllByText('Last 7 days', { selector: 'span' })).toHaveLength(3);
    const table = within(screen.getByRole('region', { name: 'Recent candidates table' }));
    expect(table.getAllByRole('row')).toHaveLength(Math.min(records.length, 6) + 1);
    const review = table.getAllByRole('button', { name: /^Review / })[0];
    fireEvent.click(review);
    expect(onReview).toHaveBeenCalledWith([...records].sort((a, b) => Date.parse(b.appliedAt) - Date.parse(a.appliedAt))[0].id);
    fireEvent.click(screen.getByRole('button', { name: 'View all' }));
    expect(onViewAll).toHaveBeenCalledTimes(1);
  });
  it('shows honest empty states instead of invented metrics', () => {
    render(<RecruiterDashboardCanvas candidates={[]} visibleCandidates={[]} requisitions={[]} onReview={() => {}} onViewAll={() => {}} />);
    expect(screen.getByText('No activity in this period')).toBeInTheDocument();
    expect(screen.getByText('No matching candidate applications.')).toBeInTheDocument();
    expect(screen.getByText('No applications')).toBeInTheDocument();
    expect(screen.getByText('open positions')).toBeInTheDocument();
  });
});
