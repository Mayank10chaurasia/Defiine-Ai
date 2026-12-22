import {expect,test} from '@playwright/test';

test('recover devices, review a recording, retry safely and submit the interview deliberately',async({page})=>{
  await page.addInitScript(()=>{
    localStorage.setItem('defineai_auth_token_v1','interview-fixture-token');
    sessionStorage.setItem('defineai_profile_deferred','test-candidate:candidate');
    let fullscreen=false;
    Object.defineProperty(document,'fullscreenElement',{get:()=>fullscreen?document.documentElement:null});
    HTMLElement.prototype.requestFullscreen=async()=>{
      fullscreen=true;
      document.dispatchEvent(new Event('fullscreenchange'));
    };
    document.exitFullscreen=async()=>{
      fullscreen=false;
      document.dispatchEvent(new Event('fullscreenchange'));
    };

    const controls=window as Window&{setSpeechGain?:(gain:number)=>void;endQuestion?:()=>void};
    Object.defineProperty(window,'Audio',{value:class {
      onended:(()=>void)|null=null;
      onerror:(()=>void)|null=null;
      async play(){ controls.endQuestion=()=>this.onended?.(); }
      pause(){}
      removeAttribute(){}
    }});
    Object.defineProperty(navigator.mediaDevices,'enumerateDevices',{value:async()=>[
      {kind:'videoinput',deviceId:'obs',label:'OBS Virtual Camera'},
      {kind:'videoinput',deviceId:'hd',label:'HD Camera'},
      {kind:'audioinput',deviceId:'mic',label:'Microphone'},
    ]});
    let defaultCameraAttempts=0;
    Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async(constraints:MediaStreamConstraints)=>{
      if(constraints.video===true){
        const first=defaultCameraAttempts++===0;
        throw new DOMException(first?'Camera permission denied':'Device could not start',first?'NotAllowedError':'NotReadableError');
      }
      const ctx=new AudioContext({sampleRate:16000});
      const destination=ctx.createMediaStreamDestination();
      const oscillator=ctx.createOscillator();
      const gain=ctx.createGain();
      gain.gain.value=0;
      oscillator.connect(gain).connect(destination);
      oscillator.start();
      await ctx.resume();
      controls.setSpeechGain=value=>{gain.gain.value=value;};
      if(constraints.video){
        const canvas=document.createElement('canvas');
        canvas.width=320;
        canvas.height=240;
        const painter=canvas.getContext('2d');
        painter?.fillRect(0,0,320,240);
        const track=canvas.captureStream(5).getVideoTracks()[0];
        destination.stream.addTrack(track);
      }
      return destination.stream;
    }});
  });

  const fixtureUser={id:'test-candidate',email:'candidate@example.test',name:'QA Candidate',role:'candidate'};
  const fixtureJob={id:'test-job',roleTitle:'Engineer',department:'Product',questions:[]};
  const prompts=['How would you verify a deployment?','What would you change after a failed test?'];
  const session={id:'test-session',roleId:fixtureJob.id,status:'in_progress',aiPrompt:prompts[0],currentQuestionIndex:0,readyToComplete:false,turns:[] as object[],startedAt:new Date().toISOString()};
  let transcriptRequests=0;
  let responseRequests=0;
  let completed=0;
  let firstAudio='';
  let allowSpeech!:()=>void;
  const delay=new Promise<void>(resolve=>{allowSpeech=resolve});
  await page.route(url=>url.pathname.startsWith('/api/'),async route=>{
    const path=new URL(route.request().url()).pathname;
    const ok=(json:unknown)=>route.fulfill({json});
    const error=(code:string,message:string)=>route.fulfill({status:422,json:{error:{code,message}}});
    if(path==='/api/auth/me')return ok({user:fixtureUser});
    if(path==='/api/templates')return ok({templates:[fixtureJob]});
    if(path==='/api/candidate/applications')return ok({candidates:[]});
    if(path==='/api/profile')return ok({profile:{role:'candidate',completed:true}});
    if(path==='/api/interviews')return ok({interview:session,currentQuestion:{prompt:prompts[0]},questionIndex:0,totalQuestions:2});
    if(path==='/api/interviews/test-session')return ok({interview:session});
    if(path.endsWith('/speech/speak')){
      if(session.turns.length===0)await delay;
      return ok({audio_b64:'AAAA'});
    }
    if(path.endsWith('/speech/transcribe-final')){
      const {audioB64}=route.request().postDataJSON();
      transcriptRequests++;
      if(transcriptRequests===1){firstAudio=audioB64;return error('speech_unavailable','No speech was recognized.');}
      expect(audioB64).toBe(firstAudio);
      return ok({text:prompts[0]});
    }
    if(path.endsWith('/speech/transcribe'))return ok({text:'A draft snippet'});
    if(path.endsWith('/respond')){
      responseRequests++;
      const body=route.request().postDataJSON();
      expect(body.expectedTurn).toBe(session.turns.length);
      expect(body.audioB64).toBeUndefined();
      expect(body.telemetry).toBeUndefined();
      if(responseRequests===1)return error('speech_unavailable','Speech could not be transcribed. Retry or use text.');
      const turn={id:String(session.turns.length),question:session.aiPrompt,candidateAnswer:body.answer,turnScore:82};
      session.turns.push(turn);
      session.currentQuestionIndex=session.turns.length-1;
      session.readyToComplete=session.turns.length===2;
      session.aiPrompt=prompts[1];
      return ok({interview:session,turn,nextAction:session.readyToComplete?'ready_to_complete':'next_question',nextQuestion:{prompt:prompts[1]},nextQuestionIndex:session.turns.length});
    }
    if(path.endsWith('/complete')){
      completed++;
      return ok({interview:{...session,status:'completed'},evaluation:{overallScore:82,scores:{technical:81,communication:82,problemSolving:83,roleAlignment:82}}});
    }
    return ok({});
  });

  await page.goto('/candidate/interview/test-job');
  await page.getByRole('button',{name:'Allow Camera & Microphone'}).click();
  await expect(page.getByText(/camera permission was denied/i)).toBeVisible();
  await page.getByRole('button',{name:'Allow Camera & Microphone'}).click();
  await expect(page.getByText(/selected camera could not start/i)).toBeVisible();
  await page.getByLabel('Camera device').selectOption('hd');
  await page.getByRole('button',{name:'Allow Camera & Microphone'}).click();
  await expect(page.getByText('Camera Ready')).toBeVisible();
  await page.getByRole('button',{name:'Enter Fullscreen & Start Interview'}).click();
  const start=page.getByRole('button',{name:'Start voice response'});
  await expect(start).toBeDisabled();
  await expect(page.getByText('Preparing voice…')).toBeVisible();
  allowSpeech();
  await expect(page.getByText('Speaking · Magpie')).toBeVisible();
  await expect(start).toBeDisabled();
  await page.evaluate(()=>(window as Window&{endQuestion:()=>void}).endQuestion());
  await expect(start).toBeEnabled();
  await page.getByRole('button',{name:'Hands-free recording'}).click();
  await expect(page.getByText('Listening. Speak when ready.')).toBeVisible();
  await page.evaluate(async()=>{
    const setGain=(window as Window&{setSpeechGain:(gain:number)=>void}).setSpeechGain;
    setGain(0.18);
    await new Promise(resolve=>setTimeout(resolve,1000));
    setGain(0);
  });

  await expect(page.getByRole('alert').filter({hasText:/recording is retained/i})).toBeVisible();
  expect(responseRequests).toBe(0);
  await page.getByRole('button',{name:'Retry transcription'}).click();
  await expect(page.getByLabel('Final transcript')).toHaveValue(prompts[0]);
  await expect(page.getByRole('button',{name:'Send reviewed answer'})).toBeDisabled();
  await page.getByLabel('Final transcript').fill('I verified rollback in a staging deployment.');
  await page.getByRole('button',{name:'Send reviewed answer'}).click();
  await expect(page.getByRole('alert').filter({hasText:/could not be transcribed/i})).toBeVisible();
  await expect(page.getByLabel('Final transcript')).toHaveValue('I verified rollback in a staging deployment.');
  await page.getByRole('button',{name:'Send reviewed answer'}).click();
  await expect(page.getByText(prompts[1],{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Interrupt question audio'}).click();
  await page.getByLabel('Your response').fill('I would read the logs and add a regression test.');
  await page.getByRole('button',{name:'Send text response'}).click();

  await expect(page.getByRole('heading',{name:'Review your interview'})).toBeVisible();
  await expect(page.getByText('I verified rollback in a staging deployment.')).toBeVisible();
  expect(completed).toBe(0);
  await expect(page.getByRole('button',{name:'Submit interview',exact:true})).toBeDisabled();
  await page.getByRole('checkbox',{name:/reviewed my answers/}).check();
  await page.getByRole('button',{name:'Submit interview',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Score breakdown'})).toBeVisible();
  await expect(page.getByRole('heading',{name:'Interview transcript'})).toBeVisible();
  expect(completed).toBe(1);
});
