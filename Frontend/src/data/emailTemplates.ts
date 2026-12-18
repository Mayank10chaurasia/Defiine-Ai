export type EmailGroup = 'Account' | 'Job seeker' | 'Hiring team' | 'Support';
export interface EmailTemplate {
  id: string;
  label: string;
  group: EmailGroup;
  subject: string;
  title: string;
  body: string;
  action: string;
  notice?: string;
  footer: string;
  details?: [string, string][];
  verification?: boolean;
}

export const SAMPLE_VERIFICATION_CODE = '482713';

// Sample content for the design review, not production notification payloads.
export const emailTemplates: EmailTemplate[] = [
  { id: 'verify', label: 'Email verification', group: 'Account', subject: 'Verify your Define.ai email address',
    title: 'Verify your email address', body: 'Thanks for signing up for Define.ai. Enter the six-digit code below to finish setting up your account.',
    action: 'Verify email address', verification: true,
    notice: 'Both the code and link expire in 2 hours. Do not share them with anyone.',
    footer: 'If you did not sign up for Define.ai, you can ignore this email.' },
  { id: 'welcome', label: 'Welcome email', group: 'Account', subject: 'Welcome to Define.ai',
    title: 'Welcome to Define.ai', body: 'Your account is ready. Sign in to complete your profile and get started with your workspace.',
    action: 'Open your workspace', footer: 'You received this email because you created a Define.ai account.' },
  { id: 'reset', label: 'Forgot password', group: 'Account', subject: 'Reset your Define.ai password',
    title: 'Reset your password', body: 'We received a request to reset the password for your Define.ai account. Use the link below to choose a new password.',
    action: 'Reset password', notice: 'This sample reset link expires in 30 minutes.',
    footer: 'If you did not request a password reset, you can ignore this email. Your password will not change.' },
  { id: 'changed', label: 'Password changed', group: 'Account', subject: 'Your Define.ai password was changed',
    title: 'Your password has been changed', body: 'The password for your Define.ai account was updated successfully.',
    details: [['Account','alex@example.com']], action: 'Manage your account',
    notice: 'If you did not make this change, contact support immediately.',
    footer: 'This is a security notification for your Define.ai account.' },
  { id: 'applied', label: 'Application submitted', group: 'Job seeker', subject: 'Application received — Frontend Developer',
    title: 'Your application has been received', body: 'You applied to Northstar Technologies. The hiring team can now review your application.',
    details: [['Position','Frontend Developer'],['Company','Northstar Technologies'],['Status','Submitted']],
    action: 'View application', footer: 'You received this email because you submitted an application through Define.ai.' },
  { id: 'shortlisted', label: 'Candidate shortlisted', group: 'Job seeker', subject: 'You have been shortlisted — Frontend Developer',
    title: 'You have been shortlisted', body: 'Northstar Technologies has shortlisted your application for the Frontend Developer role. Check your candidate workspace for any next steps.',
    details: [['Position','Frontend Developer'],['Company','Northstar Technologies'],['Status','Shortlisted']],
    action: 'View application', footer: 'This is an update to your application on Define.ai.' },
  { id: 'interview', label: 'Interview invitation', group: 'Job seeker', subject: 'Interview invitation — Frontend Developer',
    title: 'You are invited to an interview', body: 'Northstar Technologies has invited you to an interview for the Frontend Developer role. Review the details here and in your candidate workspace.',
    details: [['Position','Frontend Developer'],['Date','12 December 2026'],['Time','11:00 AM IST'],['Format','Online interview']],
    action: 'View interview', notice: 'Check your microphone and connection before the interview.',
    footer: 'This invitation was shared with you through Define.ai.' },
  { id: 'reminder', label: 'Interview reminder', group: 'Job seeker', subject: 'Reminder: your interview is tomorrow',
    title: 'Your interview is tomorrow', body: 'Your interview with Northstar Technologies is scheduled for tomorrow. Here are the details for your session.',
    details: [['Position','Frontend Developer'],['Date','12 December 2026'],['Time','11:00 AM IST'],['Format','Online interview']],
    action: 'Review interview details', notice: 'Please be ready a few minutes before the scheduled start.',
    footer: 'You received this reminder for an upcoming interview on Define.ai.' },
  { id: 'selected', label: 'Candidate selected', group: 'Job seeker', subject: 'You have been selected — Frontend Developer',
    title: 'You have been selected', body: 'Northstar Technologies has selected you for the Frontend Developer role. Congratulations. Check your candidate workspace for further details.',
    details: [['Position','Frontend Developer'],['Company','Northstar Technologies'],['Status','Selected']],
    action: 'View next steps', footer: 'This is an update to your application on Define.ai.' },
  { id: 'rejected', label: 'Application unsuccessful', group: 'Job seeker', subject: 'An update on your application — Frontend Developer',
    title: 'An update on your application', body: 'Thank you for applying to Northstar Technologies. The hiring team has decided to move forward with other candidates for this role.',
    details: [['Position','Frontend Developer'],['Company','Northstar Technologies'],['Status','Not selected']],
    action: 'Browse other roles', footer: 'This is an update to your application on Define.ai.' },
  { id: 'applicant', label: 'New applicant', group: 'Hiring team', subject: 'New application — Frontend Developer',
    title: 'You have a new applicant', body: 'A candidate has applied to one of your open positions. Review their profile and application in your hiring workspace.',
    details: [['Candidate','Alex Morgan'],['Position','Frontend Developer'],['Status','New application']],
    action: 'Review applicant', footer: 'You received this notification because you manage this job in Define.ai.' },
  { id: 'contact', label: 'Contact acknowledgement', group: 'Support', subject: 'We received your Define.ai message',
    title: 'We have received your message', body: 'Thank you for contacting Define.ai. Your message has been received by our support team.',
    details: [['Reference','DA-1042'],['Status','Received']],
    action: 'Return to Define.ai', footer: 'Keep the reference number if you need to follow up on your enquiry.' },
];

export const emailGroups: EmailGroup[] = ['Account', 'Job seeker', 'Hiring team', 'Support'];
