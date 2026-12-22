import { useEffect, type ReactNode } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useProfile } from '../../context/ProfileContext';
import type { UserRole } from '../../types/domain';
import { DefineLogo } from '../layout/BrandPrimitives';
import { FormFooter } from '../layout/Footer';
import { AccountProfileEditor } from './AccountProfileEditor';
import { useWorkspaceAppearance, WorkspaceThemeToggle } from '../dashboard/WorkspaceNavigation';

export function ProfileGate({role,children}:{role:UserRole;children:ReactNode}) {
  const {user,isAuthenticated,isAuthLoading,logout}=useAuth();
  const {profile,loading,error,deferred,defer,reload}=useProfile();
  const navigate=useNavigate();
  const {dark,toggleTheme}=useWorkspaceAppearance();
  useEffect(()=>{if(profile?.completed&&!deferred)defer();},[profile?.completed,deferred,defer]);
  if(isAuthLoading||(!isAuthenticated||!user))return <main className="min-h-screen grid place-items-center" role="status">Loading your workspace…</main>;
  if(user.role!==role)return <Navigate to={user.role==='recruiter'?'/company':'/candidate'} replace/>;
  if(!loading&&(deferred||profile?.completed))return <>{children}</>;
  return <div className="profile-setup-shell first-login-setup" data-theme={dark?'dark':'light'}>
    <header className="site-header"><nav className="profile-setup-nav"><DefineLogo/><div className="setup-header-actions"><WorkspaceThemeToggle dark={dark} toggleTheme={toggleTheme}/><button type="button" className="form-home-link" onClick={async()=>{await logout();navigate('/login',{replace:true});}}>Sign out</button></div></nav></header>
    <main className="profile-setup-main">
      <div className="profile-setup-heading"><h1>{role==='recruiter'?'Company setup':'Candidate setup'}</h1><p>{role==='recruiter'?'Review your recruiter account, add company details, and upload a logo.':'Add your details in a few steps. You can return to them in Settings.'}</p></div>
      {loading?<div className="profile-section" role="status">Loading your profile…</div>:error?<div className="profile-section"><h2>Profile service unavailable</h2><p role="alert">{error}</p><div className="profile-actions"><button onClick={reload} className="profile-outline-button">Retry</button><button className="hero-cta hero-cta-primary" onClick={defer}>Continue without setup</button></div></div>:profile?<AccountProfileEditor onboarding/>:<div className="profile-section" role="status">Preparing your profile… <button type="button" className="profile-outline-button" onClick={reload}>Retry</button></div>}
    </main>
    <FormFooter/>
  </div>;
}
