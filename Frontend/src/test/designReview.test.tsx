import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { DesignReviewPage } from '../pages/DesignReviewPage';

describe('Design comparison', () => {
  it('shows eight separately selectable layouts for each section and both process roles', () => {
    render(<MemoryRouter initialEntries={['/design-review']}><DesignReviewPage /></MemoryRouter>);
    const options = () => within(screen.getByRole('group', { name: 'Design version' })).getAllByRole('button');
    expect(options()).toHaveLength(8);
    for (let i = 0; i < 8; i++) {
      fireEvent.click(options()[i]);
      expect(options()[i]).toHaveAttribute('aria-pressed', 'true');
      expect(within(screen.getByRole('list', { name: 'Process steps' })).getAllByRole('listitem')).toHaveLength(4);
    }
    fireEvent.click(screen.getByRole('button', { name: 'Hiring teams', exact: true }));
    expect(screen.getByRole('heading', { name: 'Publish a role' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Our approach', exact: true }));
    expect(screen.getByRole('heading', { name: 'Intelligence with purpose.' })).toBeTruthy();
    for (let i = 0; i < 8; i++) {
      fireEvent.click(options()[i]);
      expect(options()[i]).toHaveAttribute('aria-pressed', 'true');
      expect(within(screen.getByRole('list', { name: 'Approach principles' })).getAllByRole('listitem')).toHaveLength(3);
    }
    expect(screen.queryByRole('group', { name: 'Choose path' })).toBeNull();
  });
});
