import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { VerificationPreviewPage } from '../pages/VerificationPreviewPage';

describe('Account verification design preview', () => {
  it('allows six-digit sample verification, with error, loading and success states', async () => {
    render(<MemoryRouter><VerificationPreviewPage /></MemoryRouter>);
    const field = screen.getByLabelText('Verification code');
    const verify = screen.getByRole('button', { name: 'Verify email', exact: true });
    expect(verify).toBeDisabled();
    fireEvent.change(field, { target: { value: '123456' } });
    fireEvent.click(verify);
    expect(screen.getByRole('alert')).toHaveTextContent('does not match');
    fireEvent.change(field, { target: { value: '482713' } });
    fireEvent.click(verify);
    expect(screen.getByRole('heading', { name: 'Verifying your email.' })).toBeTruthy();
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Email verified.' })).toBeTruthy(), { timeout: 2000 });
  });

  it('shows expiry, resend and one combined verification email', () => {
    render(<MemoryRouter><VerificationPreviewPage /></MemoryRouter>);
    fireEvent.click(screen.getByRole('button', { name: 'Expired', exact: true }));
    expect(screen.getByRole('heading', { name: 'Verification expired.' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Request a new code' }));
    expect(screen.getByRole('status')).toHaveTextContent('No email has been sent');
    const tabs = within(screen.getByRole('group', { name: 'Verification preview type' }));
    fireEvent.click(tabs.getByRole('button', { name: 'Verification email' }));
    const email = screen.getByRole('article', { name: 'Verification email preview' });
    expect(within(email).getByRole('heading', { name: 'Verify your email address' })).toBeTruthy();
    const digits = within(email).getByText('482 713');
    const linkButton = within(email).getByRole('button', { name: 'Verify email address' });
    expect(digits.compareDocumentPosition(linkButton) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(email).getByText('2 hours.')).toBeTruthy();
    fireEvent.click(within(email).getByRole('button', { name: 'Verify email address' }));
    expect(screen.getByRole('heading', { name: 'Verifying your email.' })).toBeTruthy();
  });
});
