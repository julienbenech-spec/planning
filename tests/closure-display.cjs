const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const assert = require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({headless:true});const page=await browser.newPage();
 const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
 const snapshot=JSON.parse(fs.readFileSync(path.join(__dirname,'../data/planning-data.json'),'utf8'));
 let writes=0;
 await page.route('https://planning.test/**',r=>r.fulfill({contentType:'text/html',body:html}));
 await page.route('**/snapshot',r=>{if(r.request().method()!=='GET'){writes++;return r.abort();}return r.fulfill({json:snapshot});});
 await page.goto('https://planning.test/');await page.waitForFunction(()=>S.ready&&Store.mode==='team');
 const result=await page.evaluate(()=>{
  const e=S.employees.find(e=>e.active!==false);e.startDate='2020-01-01';e.endDate='';
  const r=restoById(e.restaurantId);r.fermetures=[{du:'2026-12-25',au:'2026-12-25'},{du:'2027-01-01',au:'2027-01-01'}];
  const result=[];
  for(const date of ['2026-12-25','2027-01-01','2026-12-26']){
   const day={kind:'absence',absenceType:'CP',validated:true,actual:0,services:[]};
   S.months[date.slice(0,7)]??={};S.months[date.slice(0,7)][e.id]??={days:{}};S.months[date.slice(0,7)][e.id].days[date]=day;
   const before=JSON.stringify(Store.snapshot().data);
   const week=planCell(e,date,day,r);
   const code=dayCode(day,r.id,date);
   S.ficheMonth=date.slice(0,7);
   const fiche=viewFicheSalarie(e);
   const ficheCell=[...fiche.querySelectorAll('.fichecal-cell')].find(c=>c.querySelector('.fichecal-num')?.textContent===String(Number(date.slice(-2)))&&!c.classList.contains('hors-mois'));
   const wrap=el('div');grillePlan(wrap,[date],{});
   result.push({date,week:week.textContent,code:code.txt,fiche:ficheCell.textContent,
     unchanged:before===JSON.stringify(Store.snapshot().data),
     gridAbs:wrap.querySelectorAll('.mcell.abs').length,
     gridClosed:wrap.querySelectorAll('.mcell.jferme').length});
  }
  return result;
 });
 for(const row of result){
  const closed=row.date!=='2026-12-26';
  assert.equal(row.week.includes('Fermé'),closed);assert.equal(row.week.includes('Absence'),!closed);
  assert.equal(row.code,closed?'F':'ABS');
  assert.equal(row.fiche.includes('Fermé'),closed);
  assert.equal(row.unchanged,true,'render must preserve payroll data');
  if(closed){assert.equal(row.gridAbs,0);assert.ok(row.gridClosed>0);}
 }
 assert.equal(writes,0);console.log('PASS: closed days replace absence in weekly/monthly/individual views; open-day absences and payroll data preserved');
 await browser.close();
})().catch(err=>{console.error(err);process.exit(1);});
