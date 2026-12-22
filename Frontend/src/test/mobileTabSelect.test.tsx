import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { MobileTabSelect } from '../components/ui/MobileTabSelect';

describe('mobile section selector', () => {
  it('uses navigation styling and preserves keyboard selection and focus', () => {
    const onChange = vi.fn();
    render(<MobileTabSelect label="Candidate review sections" value="history"
      options={[{ value: 'applications', label: 'Applications' }, { value: 'history', label: 'Interview history' }, { value: 'notes', label: 'Recruiter notes' }]}
      onChange={onChange}/>);
    const trigger = screen.getByRole('button', { name: 'Candidate review sections' });
    expect(trigger.getAttribute('data-variant')).toBe('section');
    fireEvent.click(trigger);
    expect(screen.getByRole('listbox')).toBeTruthy();
    expect(screen.getByRole('option', { name: 'Interview history' }).getAttribute('aria-selected')).toBe('true');
    fireEvent.keyDown(screen.getByRole('option', { name: 'Interview history' }), { key: 'ArrowDown' });
    const notes = screen.getByRole('option', { name: 'Recruiter notes' });
    expect(document.activeElement).toBe(notes);
    fireEvent.click(notes);
    expect(onChange).toHaveBeenCalledWith('notes');
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });
});
