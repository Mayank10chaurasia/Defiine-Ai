import {test,expect,type Page} from '@playwright/test';

const password='BrowserQA2026!'; // isolated test fixture only
async function login(page:Page,email:string,role:'candidate'|'company'){
 await page.goto('/login');
 await expect(page.getByRole('heading',{name:'Welcome back!'})).toBeVisible();
 await expect(page.getByRole('radiogroup')).toHaveCount(0);
 await page.locator('#login-email').fill(email);
 await page.locator('#login-password').fill(password);
 await page.getByRole('button',{name:'Sign in',exact:true}).click();
 await expect(page).toHaveURL(new RegExp('/'+role+'(?:\\?|$)'));
 const defer=page.getByRole('button',{name:'Set up later',exact:true});
 await expect(defer).toBeVisible();
 await defer.click();
 await expect(page.getByTestId('auth-user-badge')).toBeVisible();
}
async function bearer(page:Page){
 const token=await page.evaluate(()=>localStorage.getItem('defineai_auth_token_v1'));
 expect(token).toBeTruthy();
 return {Authorization:'Bearer '+token};
}

test('candidate uses shared login, retains session, reviews and submits an application',async({page},info)=>{
 await login(page,'browser-'+info.project.name+'@example.test','candidate');
 await page.goto('/candidate?tab=browse');
 await expect(page.getByRole('heading',{name:'Browse jobs',exact:true})).toBeVisible();
 await expect(page.getByTestId('auth-user-badge')).toBeVisible();
 const headers=await bearer(page);
 const templates=await page.request.get('/api/templates',{headers});
 expect(templates.ok()).toBeTruthy();
 const {templates:jobs}=await templates.json();
 const title='Browser QA Engineer '+info.project.name;
 const job=jobs.find((j:{roleTitle:string})=>j.roleTitle===title);
 expect(job).toBeTruthy();
 expect(job.questions).toEqual([]);
 const forbidden=await page.request.get('/api/recruiter/templates',{headers});
 expect(forbidden.status()).toBe(403);
 await page.locator('.browse-job-select').filter({hasText:title}).click();
 await page.getByRole('button',{name:'Apply Now',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Review your application'})).toBeVisible();
 await page.getByRole('button',{name:'Submit application',exact:true}).click();
 await expect.poll(async()=>{
  const res=await page.request.get('/api/candidate/applications',{headers});
  if(!res.ok())return false;
  const data=await res.json();
  return data.candidates.some((r:{roleId:string})=>r.roleId===job.id);
 }).toBe(true);
 await page.goto('/company');
 await expect(page).toHaveURL(/\/candidate(?:\?|$)/);
 await page.goto('/about');
 await expect(page).toHaveURL(/\/candidate(?:\?|$)/);
});

test('recruiter uses shared login and accesses reports and security settings',async({page})=>{
 await login(page,'browser-hr@example.test','company');
 await page.goto('/company?tab=reports');
 await expect(page.getByRole('heading',{name:'Reports & insights'})).toBeVisible();
 await expect(page.getByRole('heading',{name:'Completed interview rounds'})).toBeVisible();
 await page.goto('/company?tab=settings&section=security');
 await expect(page.getByRole('heading',{name:'Connected accounts'})).toBeVisible();
 await expect(page.getByRole('button',{name:'Connect GitHub'})).toBeVisible();
 await page.goto('/candidate');
 await expect(page).toHaveURL(/\/company(?:\?|$)/);
 const headers=await bearer(page);
 const forbidden=await page.request.get('/api/candidate/applications',{headers});
 expect(forbidden.status()).toBe(403);
});
