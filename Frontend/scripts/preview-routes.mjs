import { readFile, copyFile, mkdir, writeFile } from 'node:fs/promises';
const routes=['features','about','how-it-works','design-review','contact','login','signup','forgot-password','reset-password','verify-email','verify-email-link','form-comparison','email-templates','verification-preview','company','candidate','privacy','terms'];
const data=await readFile(new URL('../src/data/mockData.ts',import.meta.url),'utf8');
for (const m of data.matchAll(/id:\s*'(tpl-[a-z0-9-]+)'/g)) routes.push('candidate/interview/'+m[1]);
for(const route of routes) {
  await mkdir(new URL('../dist/'+route+'/',import.meta.url),{recursive:true});
  await copyFile(new URL('../dist/index.html',import.meta.url),new URL('../dist/'+route+'/index.html',import.meta.url));
}

await copyFile(new URL('../dist/index.html', import.meta.url), new URL('../dist/email-templates.html', import.meta.url));

// The original pre-React loading screen, without the application script, is
// available for visual review. This does not add a delay to real navigation.
const loaderSource = await readFile(new URL('../index.html', import.meta.url), 'utf8');
const loaderPreview = loaderSource
  .replace(/<script type="module" src="\/src\/main\.tsx"><\/script>/, '')
  .replace('<title>Define.ai — Better connections, better hiring</title>', '<title>Define.ai — Loading screen preview</title>')
  .replace('</body>', '<a href="/" style="position:fixed;bottom:24px;left:50%;transform:translateX(-50%);font:14px Arial,sans-serif;color:#c8c8c8;text-underline-offset:4px">Back to website</a></body>');
await mkdir(new URL('../dist/loading-preview/', import.meta.url), { recursive: true });
await writeFile(new URL('../dist/loading-preview/index.html', import.meta.url), loaderPreview);

// Public review index, separate from the real auth flow.
await mkdir(new URL('../dist/workspace-preview/', import.meta.url), { recursive: true });
await copyFile(new URL('./review.html', import.meta.url), new URL('../dist/workspace-preview/index.html', import.meta.url));

// Each review link selects a demo role in this tab only.
for (const [slug, role, destination] of [
  ['dashboard','recruiter','/company?tab=dashboard'],
  ['candidate-dashboard','candidate','/candidate?tab=dashboard'],
  ['candidate-profile','candidate','/candidate?tab=profile'],
  ['recruiter-profile','recruiter','/company?tab=profile'],
  ['candidate-settings','candidate','/candidate?tab=settings'],
  ['recruiter-settings','recruiter','/company?tab=settings'],
  ['candidate-notifications','candidate','/candidate?tab=notifications'],
  ['recruiter-notifications','recruiter','/company?tab=notifications'],
  ['company-setup','recruiter','/company?tab=settings'],
  ['candidate-setup','candidate','/candidate?tab=settings'],
  ['candidates','recruiter','/company?tab=candidates'],
  ['pipeline-list','recruiter','/company?tab=shortlisted&layout=list'],
  ['pipeline-cards','recruiter','/company?tab=shortlisted&layout=cards'],
  ['interviews','recruiter','/company?tab=interviews'],
  ['device-check','candidate','/candidate/interview/tpl-staff-go-platform'],
  ['device-check-stacked','candidate','/candidate/interview/tpl-staff-go-platform'],
  ['live-call','candidate','/candidate/interview/tpl-staff-go-platform?preview=live'],
  ['live-call-focus','candidate','/candidate/interview/tpl-staff-go-platform?preview=live&layout=focus']
]) {
  const directory = new URL('../dist/preview/' + slug + '/', import.meta.url);
  await mkdir(directory,{recursive:true});
  const setup = slug.endsWith('-setup') ? 'sessionStorage.removeItem("defineai_profile_deferred");' :
    'sessionStorage.setItem("defineai_profile_deferred","usr-demo-'+role+':'+role+'");';
  await writeFile(new URL('index.html',directory),
    '<!doctype html><title>Define.ai preview</title><script>'+setup+'sessionStorage.setItem("defineai_auth_token_v1","preview-'+role+'");location.replace("'+destination+'")</script>');
}
