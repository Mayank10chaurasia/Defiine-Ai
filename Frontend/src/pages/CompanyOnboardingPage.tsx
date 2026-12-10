import React, { useEffect, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { CheckCircle2, Upload } from 'lucide-react';
import { AuthSplitLayout } from '../components/auth/AuthSplitLayout';
import {
  GradientButton,
  companyOnboardingBannerImg,
} from '../components/layout/BrandPrimitives';
import { SelectDropdown, type SelectOption } from '../components/ui/SelectDropdown';
import { ALL_COUNTRIES } from '../data/countries';
import { useAuth } from '../context/AuthContext';

const INDUSTRY_OPTIONS: SelectOption[] = [
  { value: 'IT & Software', label: 'IT & Software' },
  { value: 'FinTech', label: 'FinTech' },
  { value: 'Healthcare', label: 'Healthcare' },
  { value: 'E-commerce', label: 'E-commerce' },
  { value: 'EdTech', label: 'EdTech' },
  { value: 'Manufacturing', label: 'Manufacturing' },
  { value: 'Consulting', label: 'Consulting' },
  { value: 'Banking', label: 'Banking' },
  { value: 'Telecommunications', label: 'Telecommunications' },
  { value: 'AI & Data Science', label: 'AI & Data Science' },
  { value: 'Other', label: 'Other' },
];

const COMPANY_SIZE_OPTIONS: SelectOption[] = [
  { value: '1-10 employees', label: '1-10 employees' },
  { value: '11-50 employees', label: '11-50 employees' },
  { value: '51-200 employees', label: '51-200 employees' },
  { value: '201-500 employees', label: '201-500 employees' },
  { value: '501-1000 employees', label: '501-1000 employees' },
  { value: '1000+ employees', label: '1000+ employees' },
];

const COUNTRY_OPTIONS: SelectOption[] = ALL_COUNTRIES.map((country) => ({
  value: country.name,
  label: country.name,
  icon: (
    <img
      src={`https://flagcdn.com/w40/${country.code}.png`}
      alt=""
      loading="lazy"
      className="h-3.5 w-5 shrink-0 rounded-[2px] object-cover border border-[#1b141c]/10"
      aria-hidden="true"
    />
  ),
}));

const inputClassName =
  'w-full rounded-full border border-[#bb8dc1]/45 bg-[#f7f3f7] px-4 py-3 text-sm text-[#1b141c] placeholder:text-[#68586a]/70 focus:border-[#c81e1e] focus:bg-white focus:outline-none';

const selectTriggerClassName =
  'flex w-full items-center justify-between gap-2 rounded-full border border-[#bb8dc1]/45 bg-[#f7f3f7] px-4 py-3 text-sm transition-colors hover:border-[#bb8dc1] focus:border-[#c81e1e] focus:bg-white focus:outline-none cursor-pointer';

export function CompanyOnboardingPage() {
  const { user, isAuthenticated, isAuthLoading, saveCompanyProfile } = useAuth();
  const navigate = useNavigate();

  const [companyName, setCompanyName] = useState('');
  const [companySize, setCompanySize] = useState('');
  const [hasGst, setHasGst] = useState<'yes' | 'no' | ''>('');
  const [gstNumber, setGstNumber] = useState('');
  const [companyEmail, setCompanyEmail] = useState('');
  const [contactNumber, setContactNumber] = useState('');
  const [addressLine1, setAddressLine1] = useState('');
  const [addressLine2, setAddressLine2] = useState('');
  const [country, setCountry] = useState('');
  const [officialWebsite, setOfficialWebsite] = useState('');
  const [companyLogo, setCompanyLogo] = useState('');
  const [logoFileName, setLogoFileName] = useState('');
  const [industryType, setIndustryType] = useState('');
  const [foundedYear, setFoundedYear] = useState('');
  const [linkedinProfile, setLinkedinProfile] = useState('');
  const [companyDescription, setCompanyDescription] = useState('');

  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (user?.company && !companyName) {
      setCompanyName(user.company);
    }
    if (user?.email && !companyEmail) {
      setCompanyEmail(user.email);
    }
  }, [user, companyName, companyEmail]);

  if (isAuthLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white text-[#4c3f4e] text-sm">
        Loading your account...
      </div>
    );
  }

  if (!isAuthenticated || !user) {
    return <Navigate to="/login" replace />;
  }

  if (user.role !== 'recruiter') {
    return <Navigate to="/candidate" replace />;
  }

  if (user.companyProfile?.completedAt) {
    return <Navigate to="/company" replace />;
  }

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setError('Please upload a valid image file (PNG, JPG, SVG, or WebP) for the company logo.');
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      setError('Company logo image must be 2MB or smaller.');
      return;
    }

    setError(null);
    setLogoFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCompanyLogo(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (
      !companyName.trim() ||
      !companySize.trim() ||
      hasGst === '' ||
      (hasGst === 'yes' && !gstNumber.trim()) ||
      !companyEmail.trim() ||
      !contactNumber.trim() ||
      !addressLine1.trim() ||
      !country.trim() ||
      !officialWebsite.trim() ||
      !companyLogo.trim() ||
      !industryType.trim() ||
      !foundedYear.trim() ||
      !linkedinProfile.trim() ||
      !companyDescription.trim()
    ) {
      setError('Please complete all required company details before continuing.');
      return;
    }

    const combinedAddress = addressLine2.trim()
      ? `${addressLine1.trim()}, ${addressLine2.trim()}`
      : addressLine1.trim();

    setIsSubmitting(true);
    try {
      await saveCompanyProfile({
        companyName: companyName.trim(),
        companySize: companySize.trim(),
        hasGst: hasGst === 'yes',
        gstNumber: hasGst === 'yes' ? gstNumber.trim() : '',
        companyEmail: companyEmail.trim(),
        contactNumber: contactNumber.trim(),
        addressLine1: addressLine1.trim(),
        addressLine2: addressLine2.trim(),
        address: combinedAddress,
        country: country.trim(),
        officialWebsite: officialWebsite.trim(),
        companyLogo,
        industryType: industryType.trim(),
        foundedYear: foundedYear.trim(),
        linkedinProfile: linkedinProfile.trim(),
        companyDescription: companyDescription.trim(),
      });
      navigate('/company', { replace: true });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to save company profile. Please try again.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AuthSplitLayout
      eyebrow="For Hiring Teams & HR"
      headline="Set up your company. Hire with clarity."
      accentPhrase="your company."
      subheadline="Complete your company profile once to unlock your hiring workspace, role templates, and structured AI interviews."
      highlights={['Structured rubrics', 'AI voice screening', 'Team shortlists']}
      bannerImage={companyOnboardingBannerImg}
      bannerAlt="Define.ai company onboarding and global hiring workspace"
      bannerKey="recruiter"
    >
      <div className="space-y-6">
        <div>
          <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#1b141c]">
            Tell us about your company
          </h2>
          <p className="mt-1.5 text-sm text-[#4c3f4e]">
            Complete your company details to activate your hiring workspace.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="company-name"
                className="block text-sm font-medium text-[#1b141c] mb-1.5"
              >
                Company name <span className="text-[#c81e1e]">*</span>
              </label>
              <input
                id="company-name"
                type="text"
                required
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                placeholder="Acme Technologies Pvt. Ltd."
                className={inputClassName}
              />
            </div>

            <div>
              <label
                htmlFor="company-size"
                className="block text-sm font-medium text-[#1b141c] mb-1.5"
              >
                Company size <span className="text-[#c81e1e]">*</span>
              </label>
              <SelectDropdown
                id="company-size"
                value={companySize}
                options={COMPANY_SIZE_OPTIONS}
                onChange={setCompanySize}
                placeholder="Select company size"
                triggerClassName={selectTriggerClassName}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
            <div>
              <span className="block text-sm font-medium text-[#1b141c] mb-1.5">
                Do you have GST? <span className="text-[#c81e1e]">*</span>
              </span>
              <div
                role="radiogroup"
                aria-label="Do you have GST"
                className="grid grid-cols-2 rounded-full border border-[#bb8dc1]/35 bg-[#f7f3f7] p-1"
              >
                <button
                  type="button"
                  role="radio"
                  aria-checked={hasGst === 'yes'}
                  onClick={() => setHasGst('yes')}
                  className={`rounded-full py-2.5 text-sm font-semibold transition-all cursor-pointer ${
                    hasGst === 'yes'
                      ? 'bg-white text-[#1b141c] shadow-xs'
                      : 'text-[#4c3f4e] hover:text-[#1b141c]'
                  }`}
                >
                  Yes
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={hasGst === 'no'}
                  onClick={() => {
                    setHasGst('no');
                    setGstNumber('');
                  }}
                  className={`rounded-full py-2.5 text-sm font-semibold transition-all cursor-pointer ${
                    hasGst === 'no'
                      ? 'bg-white text-[#1b141c] shadow-xs'
                      : 'text-[#4c3f4e] hover:text-[#1b141c]'
                  }`}
                >
                  No
                </button>
              </div>
            </div>

            {hasGst === 'yes' && (
              <div>
                <label
                  htmlFor="gst-number"
                  className="block text-sm font-medium text-[#1b141c] mb-1.5"
                >
                  GST number <span className="text-[#c81e1e]">*</span>
                </label>
                <input
                  id="gst-number"
                  type="text"
                  required
                  value={gstNumber}
                  onChange={(e) => setGstNumber(e.target.value.toUpperCase())}
                  placeholder="22AAAAA0000A1Z5"
                  className={inputClassName}
                />
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="company-email"
                className="block text-sm font-medium text-[#1b141c] mb-1.5"
              >
                Company email ID <span className="text-[#c81e1e]">*</span>
              </label>
              <input
                id="company-email"
                type="email"
                required
                value={companyEmail}
                onChange={(e) => setCompanyEmail(e.target.value)}
                placeholder="hr@company.com"
                className={inputClassName}
              />
            </div>

            <div>
              <label
                htmlFor="contact-number"
                className="block text-sm font-medium text-[#1b141c] mb-1.5"
              >
                Company contact number <span className="text-[#c81e1e]">*</span>
              </label>
              <input
                id="contact-number"
                type="tel"
                required
                value={contactNumber}
                onChange={(e) => setContactNumber(e.target.value)}
                placeholder="+91 98765 43210"
                className={inputClassName}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="address-line-1"
                className="block text-sm font-medium text-[#1b141c] mb-1.5"
              >
                Address line 1 <span className="text-[#c81e1e]">*</span>
              </label>
              <input
                id="address-line-1"
                type="text"
                required
                value={addressLine1}
                onChange={(e) => setAddressLine1(e.target.value)}
                placeholder="123 Tech Park, Outer Ring Road"
                className={inputClassName}
              />
            </div>

            <div>
              <label
                htmlFor="address-line-2"
                className="block text-sm font-medium text-[#1b141c] mb-1.5"
              >
                Address line 2
              </label>
              <input
                id="address-line-2"
                type="text"
                value={addressLine2}
                onChange={(e) => setAddressLine2(e.target.value)}
                placeholder="Floor 4, Suite 402, Bengaluru"
                className={inputClassName}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="company-country"
                className="block text-sm font-medium text-[#1b141c] mb-1.5"
              >
                Country <span className="text-[#c81e1e]">*</span>
              </label>
              <SelectDropdown
                id="company-country"
                value={country}
                options={COUNTRY_OPTIONS}
                onChange={setCountry}
                placeholder="Select country"
                searchable
                searchPlaceholder="Search country..."
                triggerClassName={selectTriggerClassName}
              />
            </div>

            <div>
              <label
                htmlFor="industry-type"
                className="block text-sm font-medium text-[#1b141c] mb-1.5"
              >
                Industry type <span className="text-[#c81e1e]">*</span>
              </label>
              <SelectDropdown
                id="industry-type"
                value={industryType}
                options={INDUSTRY_OPTIONS}
                onChange={setIndustryType}
                placeholder="Select industry"
                searchable
                searchPlaceholder="Search industry..."
                triggerClassName={selectTriggerClassName}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="official-website"
                className="block text-sm font-medium text-[#1b141c] mb-1.5"
              >
                Official website <span className="text-[#c81e1e]">*</span>
              </label>
              <input
                id="official-website"
                type="url"
                required
                value={officialWebsite}
                onChange={(e) => setOfficialWebsite(e.target.value)}
                placeholder="https://company.com"
                className={inputClassName}
              />
            </div>

            <div>
              <label
                htmlFor="founded-year"
                className="block text-sm font-medium text-[#1b141c] mb-1.5"
              >
                Founded year <span className="text-[#c81e1e]">*</span>
              </label>
              <input
                id="founded-year"
                type="number"
                min="1800"
                max={new Date().getFullYear()}
                required
                value={foundedYear}
                onChange={(e) => setFoundedYear(e.target.value)}
                placeholder="2020"
                className={inputClassName}
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="linkedin-profile"
              className="block text-sm font-medium text-[#1b141c] mb-1.5"
            >
              LinkedIn profile <span className="text-[#c81e1e]">*</span>
            </label>
            <input
              id="linkedin-profile"
              type="url"
              required
              value={linkedinProfile}
              onChange={(e) => setLinkedinProfile(e.target.value)}
              placeholder="https://www.linkedin.com/company/acme"
              className={inputClassName}
            />
          </div>

          <div>
            <label
              htmlFor="company-logo"
              className="block text-sm font-medium text-[#1b141c] mb-1.5"
            >
              Company logo (image upload) <span className="text-[#c81e1e]">*</span>
            </label>
            <div className="flex flex-wrap items-center gap-4">
              <label
                htmlFor="company-logo"
                className="inline-flex items-center gap-2 rounded-full border border-[#bb8dc1]/45 bg-[#f7f3f7] px-4 py-2.5 text-sm font-medium text-[#1b141c] hover:border-[#c81e1e] hover:bg-white cursor-pointer transition"
              >
                <Upload className="w-4 h-4 text-[#c81e1e]" aria-hidden="true" />
                <span>{logoFileName ? 'Change logo' : 'Upload logo'}</span>
                <input
                  id="company-logo"
                  type="file"
                  accept="image/*"
                  onChange={handleLogoUpload}
                  className="hidden"
                />
              </label>

              {companyLogo ? (
                <div className="flex items-center gap-3">
                  <img
                    src={companyLogo}
                    alt="Company logo preview"
                    className="w-11 h-11 rounded-xl object-cover border border-[#bb8dc1]/45 bg-white"
                  />
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1b141c]">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#c81e1e]" aria-hidden="true" />
                    {logoFileName || 'Logo uploaded'}
                  </span>
                </div>
              ) : (
                <span className="text-xs text-[#68586a]">PNG, JPG, SVG, or WebP (max 2MB)</span>
              )}
            </div>
          </div>

          <div>
            <label
              htmlFor="company-description"
              className="block text-sm font-medium text-[#1b141c] mb-1.5"
            >
              Company description <span className="text-[#c81e1e]">*</span>
            </label>
            <textarea
              id="company-description"
              rows={3}
              required
              value={companyDescription}
              onChange={(e) => setCompanyDescription(e.target.value)}
              placeholder="Briefly describe what your company builds, your mission, and the teams you are hiring for..."
              className="w-full rounded-2xl border border-[#bb8dc1]/45 bg-[#f7f3f7] px-4 py-3 text-sm text-[#1b141c] placeholder:text-[#68586a]/70 focus:border-[#c81e1e] focus:bg-white focus:outline-none"
            />
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-2xl border border-[#c81e1e]/35 bg-[#c81e1e]/8 px-4 py-2.5 text-xs font-medium text-[#c81e1e]"
            >
              {error}
            </div>
          )}

          <GradientButton
            type="submit"
            variant="primary"
            size="lg"
            disabled={isSubmitting}
            className="w-full"
          >
            {isSubmitting ? 'Saving company profile...' : 'Complete onboarding & continue'}
          </GradientButton>
        </form>
      </div>
    </AuthSplitLayout>
  );
}

export default CompanyOnboardingPage;
