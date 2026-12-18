import type { ReactNode } from 'react';
import { DefineLogo } from '../layout/BrandPrimitives';
import { FormNavbar } from '../layout/Navbar';
import { FormFooter } from '../layout/Footer';
import emailSecurity from '../../assets/editorial/step-profile.webp';
import './account-security.css';

export function AccountSecurityLayout({children,onSignOut}:{children:ReactNode;onSignOut?:()=>void}) {
 const dark=(()=>{try{return localStorage.getItem('defineai_workspace_theme')==='dark';}catch{return false;}})();
 return <div className="profile-setup-shell account-security-shell" data-theme={dark?'dark':'light'}>
   {onSignOut?<header className="site-header"><nav className="profile-setup-nav"><DefineLogo/><button type="button" className="form-home-link" onClick={onSignOut}>Sign out</button></nav></header>:<FormNavbar/>}
   <main className="profile-setup-main verify-live-main account-security-main">
     <aside className="verify-editorial"><div><h2>One more step.</h2><p>Keep your account secure and your workspace yours.</p></div><img src={emailSecurity} alt=""/></aside>
     <section className="verify-live-card account-security-card">{children}</section>
   </main>
   <FormFooter/>
 </div>;
}
export function SecurityHeading({icon,children}:{icon:ReactNode;children:ReactNode}) {
 return <div className="account-security-heading">{icon}<h1>{children}</h1></div>;
}
