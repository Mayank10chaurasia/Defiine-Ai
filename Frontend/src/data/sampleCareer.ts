import type { CareerProfile } from '../types/profile';

export const sampleCareer: CareerProfile = {
  headline: 'Backend engineer · Distributed systems',
  about: 'I build APIs and internal tools for teams that need reliable data and predictable deployments.',
  location: 'Mumbai, India',
  experience: [
    { id: 'sample-role-1', title: 'Backend Engineer', company: 'Northbridge Labs', startMonth: '2024-06', endMonth: '', description: 'Maintains the team’s API services and improves the reliability of background jobs.' },
  ],
  certifications: [
    { id: 'sample-credential-1', name: 'Cloud Fundamentals', issuer: 'Northbridge Learning', issuedMonth: '2025-03', url: '' },
  ],
};
