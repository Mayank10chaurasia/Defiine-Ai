import { SelectDropdown } from '../components/ui/SelectDropdown';
import { WideEditorialHero } from '../components/marketing/WideEditorialHero';
import React, { useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ApiError, submitContactMessage } from '../api/client';
import contactSupport from '../assets/editorial/contact-support.webp';
import { editorialAssets } from '../assets/editorialAssets';
import { FormFooter } from '../components/layout/Footer';
import { FormNavbar } from '../components/layout/Navbar';

export function ContactPage() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [topic, setTopic] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!name.trim() || !email.includes('@') || !message.trim()) {
      setError('Please enter your name, a valid email address, and your message.');
      return;
    }
    setSubmitting(true);
    try {
      await submitContactMessage({ name: name.trim(), email: email.trim(), message: topic ? `Topic: ${topic}\n\n${message.trim()}` : message.trim() });
      setSent(true);
      setName('');
      setEmail('');
      setMessage('');
      setTopic('');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Your message could not be sent. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-white">
      <FormNavbar />
      <main className="wide-contact-layout">
        <WideEditorialHero scene="contact" image={editorialAssets.contactEditorial}
          alt="A friendly team member taking a phone call at his desk">
          <div className="space-y-5">
            <p className="login-eyebrow">Contact us</p>
            <h1 className="font-display text-4xl font-bold tracking-tight text-[var(--ink-primary)] sm:text-5xl lg:text-6xl">Let&apos;s start a conversation.</h1>
            <p className="text-lg leading-relaxed text-[var(--ink-secondary)]">Whether you&apos;re hiring, exploring opportunities, or have a question about Define.ai, we&apos;d like to hear from you.</p>
            <ul className="login-highlights">
              <li>Platform questions</li><li>Account access</li><li>Recruitment support</li>
            </ul>
            <a href="#contact-form" className="hero-cta hero-cta-primary">Send a message</a>
          </div>
        </WideEditorialHero>
        <section id="contact-form" className="login-form-panel contact-form-panel" aria-label="Contact form">
          <div className="contact-inquiry-layout">
            <aside className="contact-guidance" aria-labelledby="contact-guidance-title">
              <div className="contact-guidance-intro">
                <h2 id="contact-guidance-title">Talk to us.</h2>
                <p>For questions about your account, an interview or using Define.ai, choose a topic in the form and include the details we need to help.</p>
              </div>
              <div className="contact-guidance-art illustration-paper">
                <img src={contactSupport} alt="A support specialist helping a customer" loading="lazy" decoding="async" />
              </div>
              <div className="contact-guidance-faq">
                <h3>Common questions</h3>
                <p>Find answers about your account, applications and interviews.</p>
                <Link to="/#architecture" className="contact-faq-link">Read the FAQs</Link>
              </div>
            </aside>
            <div className="login-form-content">
              <div className="login-form contact-form">
              <div className="login-intro">
                <h2>Send a message!</h2>
                <p>Tell us a little about yourself and what you need.</p>
              </div>

              {sent ? (
                <div className="contact-success" role="status">
                  <CheckCircle2 size={30} strokeWidth={1.65} aria-hidden="true" />
                  <h3>Message received.</h3>
                  <p>Thanks for reaching out. Our team will follow up shortly.</p>
                  <button type="button" className="login-submit" onClick={() => setSent(false)}>Send another message</button>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="login-fields">
                  <div>
                    <label htmlFor="contact-name" className="login-label">Full name</label>
                    <input id="contact-name" type="text" autoComplete="name" value={name} onChange={e => { setName(e.target.value); setError(null); }} placeholder="Your name" required className="login-input" />
                  </div>
                  <div>
                    <label htmlFor="contact-email" className="login-label">Email address</label>
                    <input id="contact-email" type="email" autoComplete="email" value={email} onChange={e => { setEmail(e.target.value); setError(null); }} placeholder="you@example.com" required className="login-input" />
                  </div>
                  <div>
                    <label htmlFor="contact-topic" className="login-label">Topic <span className="contact-optional">(optional)</span></label>
                    <SelectDropdown id="contact-topic" value={topic} onChange={setTopic} options={['','Platform questions','Account access','Recruitment support','Something else'].map(v=>({value:v,label:v||'Select a topic'}))}/>
                    {topic === 'Account access' && <p className="contact-field-hint">Include your account email, but never share your password.</p>}
                    {topic === 'Recruitment support' && <p className="contact-field-hint">Let us know if you are hiring or applying.</p>}
                  </div>
                  <div>
                    <label htmlFor="contact-message" className="login-label">How can we help?</label>
                    <textarea id="contact-message" rows={5} value={message} onChange={e => { setMessage(e.target.value); setError(null); }} placeholder="Write your message here…" required className="login-input contact-textarea" />
                  </div>
                  {error && <div role="alert" className="login-error">{error}</div>}
                  <button type="submit" disabled={submitting} className="login-submit">{submitting ? 'Sending…' : 'Send message'}</button>
                </form>
              )}
              </div>
            </div>
          </div>
        </section>
      </main>
      <FormFooter />
    </div>
  );
}
export default ContactPage;
