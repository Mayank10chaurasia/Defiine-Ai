import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ArchitectureFaqSection } from '../components/marketing/ArchitectureFaqSection';

describe('Marketing FAQ', () => {
  it('shows the dedicated FAQ artwork and keeps a single answer expanded', () => {
    render(
      <MemoryRouter>
        <ArchitectureFaqSection />
      </MemoryRouter>
    );
    expect(screen.getByRole('heading', { name: 'Frequently asked questions.' })).toBeTruthy();
    expect(screen.getByRole('img', { name: /reference handbook/ })).toBeTruthy();
    const contact = screen.getByRole('link', { name: 'Contact us' });
    expect(contact).toHaveAttribute('href', '/contact');
    expect(contact).not.toHaveClass('action-underline');

    const first = screen.getByRole('button', { name: 'Who is Define.ai for?' });
    const second = screen.getByRole('button', { name: 'What can hiring teams manage?' });
    expect(first).toHaveAttribute('aria-expanded', 'true');
    expect(second).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(second);
    expect(first).toHaveAttribute('aria-expanded', 'false');
    expect(second).toHaveAttribute('aria-expanded', 'true');
    expect(document.getElementById(second.getAttribute('aria-controls')!)).toHaveAttribute('aria-hidden', 'false');

    fireEvent.click(second);
    expect(second).toHaveAttribute('aria-expanded', 'false');
    expect(document.getElementById(second.getAttribute('aria-controls')!)).toHaveAttribute('aria-hidden', 'true');
  });
});
