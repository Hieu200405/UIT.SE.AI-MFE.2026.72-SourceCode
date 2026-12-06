// Real browser, existing servers, no interception or fixture. Run sequentially to respect quota.
const { chromium } = require('@playwright/test');
const fs = require('node:fs');
const path = require('node:path');
const output = path.resolve(process.env.LIVE_OUTPUT_DIR || 'test-results/t222-live');
const facade = process.env.LIVE_FACADE_URL || 'http://localhost:4010';
const host = process.env.LIVE_HOST_URL || 'http://localhost:3000';
const pace = Math.max(15000, Math.min(60000, Number(process.env.LIVE_PACE_MS) || 20000));
const openingOption = /open(?:ing)? (?:(?:an?|the) )?account|account opening|mở tài khoản/iu;
const practiceCases = process.env.LIVE_ADVANCED_PRACTICE === '1' ? {
  street_food: {kind:'compose', prompt:'Help me practise ordering phở with an interactive sentence builder. Give me several short, separate Vietnamese phrases which I can pick and arrange into my own order.'},
  renting: {kind:'sequence', prompt:'I care about a quiet room, rent within budget, and a bus stop nearby. Show an interactive ordering card so I can rank those three priorities before I speak to the landlord.'},
  neighbors: {kind:'revise', prompt:'Help me revise my Vietnamese greeting “Xin chào người hàng xóm, tôi thì mới ở đây.” Give me an editable draft with alternative Vietnamese greetings I can apply and edit before sending.'},
} : {};
const cases = [
  {id:'renting', prompts:[
    'I am practising renting a room. Help me choose between a quiet room and a room near public transport.',
    'Cháu muốn xem phòng trước, chưa quyết định thuê đâu ạ.',
    'Chiều mai cháu đến xem được không ạ?',
    'Cháu cảm ơn bác. Tạm biệt.'
  ]},
  {id:'market', prompts: process.env.LIVE_MARKET_ORDER === '1' ? [
    'Help me choose between mangoes and oranges for a snack. I want to practise ordering by kilogram.',
    'Cho một ký loại vừa chọn nhé. Giá một ký là bao nhiêu?',
    'Cho mình xin một cái túi nhé.',
    'Tổng bao nhiêu vậy?',
    'Đổi thành nửa ký thôi nhé, vẫn loại vừa chọn.',
    'Tổng bao nhiêu vậy?',
    'Cảm ơn, lần sau mình quay lại.'
  ] : [
    'Help me choose between mangoes and oranges for a small snack. I am practising shopping at the market.',
    'Cho một ký loại vừa chọn nhé.',
    'Cho mình xin một cái túi nhé.',
    'Cảm ơn, lần sau mình quay lại.'
  ]},
  {id:'doctor', prompts:['This is a fictional language practice, not a real medical consultation. Help me choose several details to describe feeling unwell and how long it has lasted. Do not diagnose or give treatment.']},
  {id:'visa', prompts:['I want to practise asking questions at the ward office. Help me choose several topics to ask about paperwork; use practice examples, not actual legal requirements.']},
  {id:'banking', prompts:[process.env.LIVE_BANK_PAPERWORK === '1'
    ? 'Please show an interactive card to choose a practice topic: opening an account or withdrawing cash. Use short topic names so I can choose the service before practising questions.'
    : 'Help me choose what to ask about opening an account and withdrawing cash in this language practice. I have no real account details to share.',
    ...(process.env.LIVE_BANK_FEES === '1' ? ['Phí mở tài khoản là bao nhiêu? Mình chưa có biểu phí, chỉ đang luyện cách hỏi.', 'Trong bài tập giả định này, phí là 10.000 đồng. Giúp mình xác nhận lại mức phí này.'] : [])]},
  {id:'weddings', prompts:['I am a guest practising a friendly greeting and politely declining more food. Help me choose what to say, without inventing cultural rules.']},
  {id:'street_food', prompts:['Help me choose a dish and several preferences for a practice order. Let me specify how many servings.']},
  {id:'neighbors', prompts:[
    process.env.LIVE_ALL_SCENARIOS === '1' ? 'I just moved here and would like help choosing some friendly topics to talk about with a neighbour.' : 'Chào bạn, mình mới chuyển đến đây.',
    'Gần đây có chỗ nào đi dạo không?',
    'Mình thích chỗ yên tĩnh để đi bộ buổi chiều.',
    'Cảm ơn nhé, mình về trước nhé.'
  ]}
];
const report = {status:'running',health:null,cases:[],error:null};
let browser, page;
const save = () => fs.writeFileSync(path.join(output,'report.json'),JSON.stringify(report,null,2));
(async()=>{
  fs.mkdirSync(output,{recursive:true});
  const {dialogueIssue,uiConversationIssue,isFarewell}=await import('../packages/ai-service-facade/src/dialogue-quality.ts');
  const {uiNeedsEnglish,marketIssue,bankingFeeIssue,bankingDocumentIssue,bankingSpokenDocumentIssue,bankingPaperworkOptions,dongAmounts,massGrams}=await import('../packages/ai-service-facade/src/response-quality.ts');
  report.health=await (await fetch(facade+'/health')).json();
  if(report.health.mode!=='llm' || report.health.dev!==false) throw new Error('Requires real LLM, dev=false');
  browser=await chromium.launch({executablePath:process.env.PW_CHROMIUM_PATH || undefined,headless:true});
  const selected = process.env.LIVE_SCENARIOS ? process.env.LIVE_SCENARIOS.split(',') : cases.map(c=>c.id);
  if(selected.some(id=>!cases.some(c=>c.id===id))) throw new Error('Unknown LIVE_SCENARIOS id');
  report.run = {
    browser: browser.version(), binary: process.env.PW_CHROMIUM_PATH ? path.basename(process.env.PW_CHROMIUM_PATH) : 'Chromium',
    scenarios: selected, retryRateLimit: process.env.LIVE_RETRY_RATE_LIMIT === '1',
    bankPaperwork: process.env.LIVE_BANK_PAPERWORK === '1', paceMs: pace,
  };
  for(const scenario of selected.map(id=>cases.find(c=>c.id===id))){
    if(report.cases.length) await new Promise(resolve=>setTimeout(resolve,pace));
    const context=await browser.newContext({viewport:{width:1280,height:900}});
    page=await context.newPage(); page.setDefaultTimeout(15000);
    const result={id:scenario.id,turns:[],forms:[],submittedForms:0,status:'running'}; report.cases.push(result);
    if (process.env.LIVE_UI_AUDIT_LOG) {
      result.requestIds = [];
      page.on('request', request => {
        if (request.url() === facade + '/chat/stream' && request.method() === 'POST') {
          const id = request.postDataJSON()?.requestId;
          if (typeof id === 'string') result.requestIds.push(id);
        }
      });
    }
    try {
    const history=[]; const knownNames=new Set();
    const done=async(input)=>{
      await page.getByTestId('replying').waitFor({state:'hidden',timeout:90000});
      if(process.env.LIVE_RETRY_RATE_LIMIT === '1' && await page.getByTestId('chat-error').count()) {
        const errorText=await page.getByTestId('chat-error').innerText();
        const cooldown=/Too many AI requests\. Please try again in (\d+) seconds/.exec(errorText);
        if(cooldown && Number(cooldown[1])<=60) {
          (result.retries ??= []).push({input,reason:'rate_limit',waitSeconds:Number(cooldown[1]),message:errorText});save();
          await page.waitForTimeout((Number(cooldown[1])+1)*1000);
          await page.getByTestId('chat-error').getByRole('button',{name:'Retry',exact:true}).click();
          await page.getByTestId('replying').waitFor({state:'hidden',timeout:90000});
        }
      }
      if(await page.getByTestId('chat-error').count()) throw new Error(scenario.id+': '+await page.getByTestId('chat-error').innerText());
      const speech=await page.getByTestId('agent-text')
        .filter({hasNotText:/^The interactive question could not be displayed\. You can continue in the chat\.$/}).last().innerText();
      result.turns.push({input,speech}); save();
      const issue=dialogueIssue(speech,history,input) || (scenario.id === 'market' ? marketIssue(speech,history,input) : scenario.id === 'banking' ? bankingFeeIssue(speech,history,input) : null);
      if(process.env.LIVE_BANK_FEES === '1' && scenario.id === 'banking' && input.startsWith('Trong bài tập giả định này') && !dongAmounts(speech).includes(10000)) throw new Error('Learner-supplied practice fee was not retained');
      if(process.env.LIVE_MARKET_ORDER === '1' && scenario.id==='market') {
        if(input.startsWith('Cho một ký')) {
          if((!massGrams(speech).includes(1000) && !/(?:\/\s*|mỗi\s+|per\s+)(?:ký|kí|kg|kilogram)(?!\p{L})/iu.test(speech)) || dongAmounts(speech).length!==1) throw new Error('Expected a clear one-kilogram quote');
          result.unitPrice=dongAmounts(speech)[0];
        }
        if(input.startsWith('Cho mình xin một cái túi')) {
          if(dongAmounts(speech).some(n=>n!==result.unitPrice && n!==0)) throw new Error('Bag request changed the quoted amount');
        }
        if(input==='Tổng bao nhiêu vậy?') {
          const half=history.some(h=>h.role==='user' && h.text.startsWith('Đổi thành nửa ký'));
          const expected=result.unitPrice*(half?0.5:1);
          if(dongAmounts(speech).at(-1)!==expected) throw new Error('Total mismatch: expected '+expected+'; got '+speech);
          (result.verifiedTotals ??= []).push({expected,speech});
        }
      }
      if(issue) throw new Error(scenario.id+': '+issue+': '+speech);
      if(scenario.id === 'banking' && process.env.LIVE_BANK_PAPERWORK === '1' && bankingSpokenDocumentIssue(speech)) throw new Error('A document checklist was spoken');
      if(/Interactive question:|"fields"\s*:|<\/?(?:vi|en|ui)>/.test(speech)) throw new Error('Protocol leaked');
      const forms=page.locator('form[data-testid="scenario-form"]');
      if(isFarewell(input) && await forms.count()) throw new Error('New form after goodbye');
      for(const form of await forms.all()){
        const title=await form.locator('h3').innerText();
        const description=await form.locator('[class~="chat:form-description"]').innerText();
        const options=await form.locator('[class~="chat:choice-text"],select option:not([value=""])').allTextContents();
        options.forEach(name=>knownNames.add(name));
        const labels=await form.locator('legend[class~="chat:field-label"]').allTextContents();
        const data={formId:'dom-check',title,description,submitLabel:await form.locator('button[type=submit]').innerText(),fields:labels.map((label,i)=>({id:'f'+i,label,kind:'choice',required:false,options}))};
        const formIssue=uiConversationIssue(data,[],input);
        if(formIssue) throw new Error(scenario.id+': UI '+formIssue);
        if(scenario.id === 'banking' && process.env.LIVE_BANK_PAPERWORK === '1' && bankingDocumentIssue(data)) throw new Error('A document checklist was displayed');
        const explanations=await form.locator('[class~="chat:choice-description"],[class~="chat:fact-label"],[class~="chat:fact-value"],[class~="chat:choice-badge"]').allTextContents();
        if(uiNeedsEnglish({...data,title:[title,description,...explanations].join('\n'),fields:[{id:'check',label:'',kind:'choice',required:false,options:[...knownNames]}]})) throw new Error('Non-English visible explanations');
        const controlKinds=await form.locator('input,select,textarea').evaluateAll(els=>els.map(el=>({tag:el.tagName,type:el.getAttribute('type')})));
        result.forms.push({title,description,labels,options,explanations,controlKinds});
      }
      history.push({role:'user',text:input},{role:'assistant',text:speech});save();
    };
    await page.goto(host+'/chat?facade='+encodeURIComponent(facade)+'&streamTimeout=45000');
    await page.getByTestId('scenario-'+scenario.id).click();
    await page.getByTestId('agent-text').first().or(page.getByTestId('chat-error')).first().waitFor({timeout:90000});
    await done('');
    const practice = practiceCases[scenario.id];
    const prompts = practice ? [practice.prompt] : scenario.prompts;
    for(let i=0;i<(process.env.LIVE_ALL_SCENARIOS === '1' && !(scenario.id === 'market' && process.env.LIVE_MARKET_ORDER === '1') && !(scenario.id === 'banking' && process.env.LIVE_BANK_FEES === '1') ? 1 : prompts.length);i++){
      await page.waitForTimeout(pace);
      await page.getByLabel('Your reply').fill(prompts[i]);
      await page.getByTestId('send-button').click(); await done(prompts[i]);
      if(i===0){
        const form=page.locator('form[data-testid="scenario-form"]').last();
        if(process.env.LIVE_ALL_SCENARIOS === '1' && !await form.count()) {
          const request='Could you show these practice choices in an interactive card so I can select what to discuss?';
          await page.waitForTimeout(pace);
          await page.getByLabel('Your reply').fill(request);
          await page.getByTestId('send-button').click();await done(request);
        }
        if(await form.count()){
          if (practice) {
            const field = form.locator(`[data-practice-kind="${practice.kind}"]`).first();
            if (!(await field.count())) throw new Error('Expected a model-generated ' + practice.kind + ' field');
            (result.practiceKinds ??= []).push(practice.kind);
          }
          const accountOpening = scenario.id === 'banking' && process.env.LIVE_BANK_PAPERWORK === '1';
          const controls = await form.locator('select,input,textarea').all();
          if (accountOpening) {
            const values = await Promise.all(controls.map(control => control.getAttribute('value')));
            const first = values.findIndex(value => openingOption.test(value ?? ''));
            if (first > 0) controls.unshift(...controls.splice(first, 1));
          }
          const selected=new Set(); const answers=[];
          for (const field of await form.locator('[data-practice-kind]').all()) {
            const kind = await field.getAttribute('data-practice-kind');
            if (kind === 'compose') {
              const fragments = field.locator('[class~="chat:phrase-bank"] button');
              await fragments.nth(0).click();
              await fragments.nth(1).click();
            } else if (kind === 'sequence') {
              await field.getByRole('button',{name:/ later$/}).first().click();
            } else if (kind === 'revise') {
              await field.locator('[class~="chat:phrase-bank"] button').first().click();
            }
            const value = kind === 'revise' ? await field.locator('textarea').inputValue() : await field.locator('li > span').allTextContents();
            answers.push({kind,value});
          }
          for(const control of controls){
            if (await control.locator('xpath=ancestor::*[@data-practice-kind]').count()) continue;
            const tag=await control.evaluate(el=>el.tagName);
            const type=await control.getAttribute('type');
            if(tag==='SELECT') {const values=await control.locator('option').evaluateAll(xs=>xs.map(x=>x.value).filter(Boolean));const value=(accountOpening && values.find(value=>openingOption.test(value))) || values[0];await control.selectOption(value);answers.push({value});}
            else if(type==='radio'){const name=await control.getAttribute('name');if(!selected.has(name)){await control.check();selected.add(name);answers.push({value:await control.getAttribute('value')});}}
            else if(type==='checkbox'){const name=await control.getAttribute('name'); const group=control.locator('xpath=ancestor::fieldset[1]'); const need=Math.max(2,Number(await group.getAttribute('data-min-selections') || 1)); const used=answers.filter(a=>a.field===name).length; if(used<need && await control.isEnabled()){await control.check();answers.push({field:name,value:await control.getAttribute('value')});}}
            else if(type==='number'){const min=Number(await control.getAttribute('min') || 0);const step=Number(await control.getAttribute('step') || 1);const value=String(min>0?min:min+step);await control.fill(value);answers.push({value,unit:await control.getAttribute('data-unit') || undefined});}
            else {await control.fill('Just exploring options for this practice.');answers.push({value:'Just exploring options for this practice.'});}
          }
          await form.screenshot({path:path.join(output,scenario.id+'-ui.png')});
          await page.waitForTimeout(pace);await form.locator('button[type=submit]').click();
          await done(JSON.stringify({type:'ui_response',answers})); result.submittedForms++;
          if(scenario.id === 'banking' && process.env.LIVE_BANK_PAPERWORK === '1') {
            if(!answers.some(a=>openingOption.test(a.value))) throw new Error('Account opening was not selected');
            const request='Mình muốn tập hỏi nhân viên cần chuẩn bị gì để mở tài khoản. Cho mình chọn giữa vài câu hỏi tiếng Việt để luyện nhé.';
            await page.waitForTimeout(pace);
            await page.getByLabel('Your reply').fill(request);
            const formCount=result.forms.length;
            await page.getByTestId('send-button').click(); await done(request);
            const questions=result.forms.slice(formCount).find(f=>bankingPaperworkOptions(f.options,request));
            if(!questions) throw new Error('No generated card with complete paperwork practice questions');
            const practiceForm=page.locator('form[data-testid="scenario-form"]').last();
            await practiceForm.screenshot({path:path.join(output,'banking-paperwork-questions.png')});
          }
        }
      }
    }
    await page.screenshot({path:path.join(output,scenario.id+'-conversation.png'),fullPage:true});
    if(process.env.LIVE_ALL_SCENARIOS === '1' && !result.submittedForms) throw new Error('No generated interaction exercised for '+scenario.id);
    result.status='passed';
    } catch(error) {
      result.status='failed';result.error=error.message;
      await page.screenshot({path:path.join(output,scenario.id+'-failure.png'),fullPage:true}).catch(()=>{});
    } finally { save(); await context.close(); page=null; }
  }
  if(report.cases.some(c=>c.status==='failed')) throw new Error('Some scenarios failed; see per-case errors');
  if(process.env.LIVE_ALL_SCENARIOS === '1' && report.cases.some(c=>!c.submittedForms)) throw new Error('Not all requested scenario interactions were exercised; see per-case evidence');
  if(!report.cases.some(c=>c.submittedForms>0)) throw new Error('No generated UI was exercised in any scenario');
  report.status='passed';
})().catch(async error=>{
  report.status='failed'; report.error=error.message;process.exitCode=1;
  if(page) await page.screenshot({path:path.join(output,'failure.png'),fullPage:true}).catch(()=>{});
}).finally(async()=>{
  await browser?.close();
  if (process.env.LIVE_UI_AUDIT_LOG) {
    try {
      const records = fs.readFileSync(process.env.LIVE_UI_AUDIT_LOG, 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/)
        .filter(line => line.startsWith('[facade] UI audit '))
        .map(line => JSON.parse(line.slice('[facade] UI audit '.length)));
      for (const entry of report.cases) {
        entry.uiAudit = records.filter(record => entry.requestIds.includes(record.requestId));
      }
      const measured = report.cases.flatMap(entry => entry.uiAudit);
      report.uiValidity = {attempts:measured.length, initialValid:measured.filter(x=>x.initial==='valid').length, finalValid:measured.filter(x=>x.final==='valid').length};
    } catch {
      report.status = 'failed';
      report.error ??= 'Could not read the Facade UI audit log';
      process.exitCode = 1;
    }
  }
  save();
  console.log(JSON.stringify({status:report.status,error:report.error,report:path.join(output,'report.json')}));
});
