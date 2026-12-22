import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowLeftRight, ChevronDown, LayoutDashboard, LifeBuoy, LogOut, Menu, Moon, Settings, Sun, UserRound } from 'lucide-react';

export function useWorkspaceAppearance() {
  const [dark, setDark] = useState(() => localStorage.getItem('defineai_workspace_theme') === 'dark');
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('defineai_workspace_sidebar') === 'collapsed');
  useEffect(() => { localStorage.setItem('defineai_workspace_theme', dark ? 'dark' : 'light'); }, [dark]);
  useEffect(() => { localStorage.setItem('defineai_workspace_sidebar', collapsed ? 'collapsed' : 'expanded'); }, [collapsed]);
  return { dark, collapsed, toggleTheme: () => setDark(v => !v), toggleSidebar: () => setCollapsed(v => !v) };
}

export function WorkspaceMenuToggle({ collapsed, toggleSidebar, mobileOpen, onOpenMobile }: Pick<ReturnType<typeof useWorkspaceAppearance>, 'collapsed' | 'toggleSidebar'> & { mobileOpen: boolean; onOpenMobile: () => void }) {
  const label = collapsed ? 'Expand sidebar' : 'Collapse sidebar';
  return <>
    <button type="button" className="workspace-menu-toggle hidden lg:inline-flex" onClick={toggleSidebar} aria-label={label} aria-expanded={!collapsed} aria-controls="workspace-desktop-sidebar" title={label}>
      <Menu size={24} strokeWidth={2} aria-hidden="true" />
    </button>
    <button type="button" className="workspace-menu-toggle inline-flex lg:hidden" onClick={onOpenMobile} aria-label="Open navigation menu" aria-expanded={mobileOpen}>
      <Menu size={24} strokeWidth={2} aria-hidden="true" />
    </button>
  </>;
}

export function AccountMenu({ children, name, previewToken, onDashboard, onProfile, onSettings, onLogout }: { children:ReactNode; name:string;previewToken?:string|null;onDashboard:()=>void;onProfile:()=>void;onSettings:()=>void;onLogout:()=>void }) {
  const [open,setOpen] = useState(false);
  const root=useRef<HTMLDivElement>(null);
  const trigger=useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if(!open)return;
    function outside(e:PointerEvent){if(!root.current?.contains(e.target as Node))setOpen(false);}
    function escape(e:KeyboardEvent){if(e.key==='Escape'){setOpen(false);trigger.current?.focus();}}
    document.addEventListener('pointerdown',outside);document.addEventListener('keydown',escape);
    return()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',escape);};
  },[open]);
  const isPreview=import.meta.env.VITE_APPROVED_PREVIEW==='true' && (previewToken==='preview-recruiter'||previewToken==='preview-candidate');
  const otherRole=previewToken==='preview-recruiter'?'candidate':'recruiter';
  const switchRole=()=>{sessionStorage.setItem('defineai_auth_token_v1','preview-'+otherRole);sessionStorage.setItem('defineai_profile_deferred',otherRole==='candidate'?'usr-demo-candidate:candidate':'usr-demo-recruiter:recruiter');window.location.assign(otherRole==='candidate'?'/candidate?tab=dashboard':'/company?tab=dashboard');};
  const links = [{label:'Dashboard',Icon:LayoutDashboard,action:onDashboard},{label:'Profile',Icon:UserRound,action:onProfile},{label:'Settings',Icon:Settings,action:onSettings},...(isPreview?[{label:otherRole==='candidate'?'Switch to candidate preview':'Switch to HR preview',Icon:ArrowLeftRight,action:switchRole}]:[]),{label:'Log out',Icon:LogOut,action:onLogout}];
  return <div className="workspace-account-wrap" ref={root}>
    <button ref={trigger} type="button" data-testid="auth-user-badge" className="workspace-account-trigger" aria-label={name+' account menu'} aria-expanded={open} aria-controls="workspace-account-panel" onClick={()=>setOpen(v=>!v)}>{children}<ChevronDown size={15} aria-hidden="true"/></button>
    {open&&<div id="workspace-account-panel" className="workspace-account-panel" aria-label="Account actions">{links.map(({label,Icon,action})=><button type="button" key={label} onClick={()=>{setOpen(false);action();}}><Icon size={16} aria-hidden="true"/>{label}</button>)}</div>}
  </div>;
}

/** Display the same theme preference in the global header and the sidebar. */
export function WorkspaceThemeToggle({dark,toggleTheme}: Pick<ReturnType<typeof useWorkspaceAppearance>,'dark'|'toggleTheme'>) {
  const label=dark?'Switch to light mode':'Switch to dark mode';
  return <button type="button" className="workspace-theme-toggle" onClick={toggleTheme} aria-label={label} title={label} aria-pressed={dark}>{dark?<Sun size={19} strokeWidth={1.8}/>:<Moon size={19} strokeWidth={1.8}/>}</button>;
}

/** Shared footer for both roles; the primary action stays accessible when the rail collapses. */
export function WorkspaceSidebarControls({ dark, toggleTheme, supportActive, onSupport }: Pick<ReturnType<typeof useWorkspaceAppearance>, 'dark'|'toggleTheme'> & {supportActive:boolean;onSupport:()=>void}) {
  return <div className="workspace-sidebar-footer workspace-controls" aria-label="Workspace utilities">
    <button type="button" aria-label="Support" title="Support" aria-current={supportActive?'page':undefined} onClick={onSupport}><span className="workspace-nav-icon" aria-hidden="true"><LifeBuoy size={18} strokeWidth={1.7}/></span><span>Support</span></button>
    <button type="button" aria-label={dark?'Switch to light mode':'Switch to dark mode'} title={dark?'Switch to light mode':'Switch to dark mode'} aria-pressed={dark} onClick={toggleTheme}><span className="workspace-nav-icon" aria-hidden="true">{dark?<Sun size={18}/>:<Moon size={18}/>}</span><span>{dark?'Light mode':'Dark mode'}</span><i className="workspace-switch" data-on={dark} aria-hidden="true"/></button>
  </div>;
}
