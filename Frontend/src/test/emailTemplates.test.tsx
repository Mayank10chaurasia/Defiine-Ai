import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { EmailTemplatesPage } from '../pages/EmailTemplatesPage';
import { emailTemplates } from '../data/emailTemplates';

describe('Email template library', () => {
  it('restores the earlier 13 types with verification code and link combined in one of 12 templates', () => {
    render(<MemoryRouter initialEntries={['/email-templates']}><EmailTemplatesPage /></MemoryRouter>);
    const list = within(screen.getByRole('navigation', { name: 'Email templates' }));
    expect(list.getAllByRole('link')).toHaveLength(12);
    for (const template of emailTemplates) {
      fireEvent.click(list.getByRole('link', { name: template.label, exact: true }));
      const article = screen.getByRole('article');
      expect(within(article).getByRole('heading', { name: template.title, exact: true })).toBeTruthy();
      expect(within(article).getByRole('button', { name: template.action })).toBeTruthy();
      expect(within(screen.getByLabelText('Email message details')).getByText(template.subject, { exact: true })).toBeTruthy();
    }
    fireEvent.click(list.getByRole('link', { name: 'Forgot password', exact: true }));
    fireEvent.click(within(screen.getByRole('article')).getByRole('button', { name: 'Reset password' }));
    expect(screen.getByRole('status')).toHaveTextContent('No account data was accessed and no email was sent');
  });
  it('supports a direct URL to the interview invitation', () => {
    render(<MemoryRouter initialEntries={['/email-templates?email=interview']}><EmailTemplatesPage /></MemoryRouter>);
    expect(screen.getByRole('heading', { name: 'You are invited to an interview' })).toBeTruthy();
    expect(screen.getByText('11:00 AM IST')).toBeTruthy();
  });
});
