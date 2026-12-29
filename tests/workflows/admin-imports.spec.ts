import {test,expect} from '@playwright/test';
import {randomUUID} from 'node:crypto';
import fs from 'node:fs';
import * as XLSX from 'xlsx';
import {choose,withPages} from './sessions.ts';

const kinds:Record<string,string>={departments:'Departments',roster:'Staff',teaching:'Teaching',appointments:'Role appointments'};

test('Admin imports a roster workbook, teaching allocation and appointment, and corrects source records',async({browser,baseURL})=>{
 const file=process.env.AKUS_E2E_PROVISIONING_CASE;
 if(!file)throw Error('Provide the isolated institutional provisioning case.');
 const {joiningDate,year}=JSON.parse(fs.readFileSync(file,'utf8'));
 await withPages(browser,baseURL,[process.env.AKUS_E2E_ADMIN_STATE],async(page)=>{
  await page.goto('/app/home');
  await expect(page).toHaveURL(/\/admin\/overview(?:\?|$)/);
  await expect(page.getByRole('heading',{level:1,name:'Administration'})).toBeVisible();
  await expect(page).toHaveTitle('Administration · AKUS');
  const sidebar=page.getByRole('navigation',{name:'Workspace',exact:true});
  await expect(sidebar.getByRole('link',{name:'Find a course',exact:true})).toHaveCount(0);
  await expect(sidebar.getByRole('link',{name:'My tasks',exact:true})).toHaveCount(0);
  await expect(page.getByRole('progressbar',{name:'Institutional setup progress'})).toBeVisible();
  await sidebar.getByRole('link',{name:'Institution settings'}).click();
  await expect(page.getByRole('heading',{level:1,name:'Institution settings'})).toBeVisible();
  await page.goto('/app/settings/profile');
  await expect(page.getByRole('heading',{name:'My profile'})).toBeVisible();
  await expect(page.getByLabel('Teaching skills')).toHaveCount(0);
  await page.goto('/admin');
  await expect(page.getByRole('heading',{level:1,name:'Administration'})).toBeVisible();
  const unique=randomUUID().slice(0,8),dept='D'+unique,employee='E'+unique,subject='S'+unique;
  const source='Isolated browser import acceptance';
  async function preview(kind:string,rows:string[][],workbook=false){
   await page.goto('/admin/imports/new');
   await choose(page,kinds[kind]);
   const [template]=await Promise.all([page.waitForEvent('download'),page.getByRole('link',{name:'Download CSV template'}).click()]);
   expect(template.suggestedFilename()).toBe(kind+'-template.csv');
   expect(fs.readFileSync((await template.path())!,'utf8').trimEnd()).toBe(rows[0].join(','));
   const book=XLSX.utils.book_new();
   XLSX.utils.book_append_sheet(book,XLSX.utils.aoa_to_sheet(rows),'Official records');
   const buffer=workbook?XLSX.write(book,{type:'buffer',bookType:'xlsx'}):Buffer.from(rows.map(row=>row.join(',')).join('\r\n'));
   await page.getByLabel('Institutional record file').setInputFiles({name:kind+(workbook?'.xlsx':'.csv'),buffer,mimeType:workbook?'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet':'text/csv'});
   await page.getByRole('button',{name:'Check the file'}).click();
   await expect(page.getByText('Import preview',{exact:true})).toBeVisible();
  }
  async function commit(){
   await expect(page.getByText('The row is correct.')).toBeVisible();
   await page.getByRole('button',{name:'Confirm and save'}).click();
   await expect(page.getByText('Import results',{exact:true})).toBeVisible();
   await expect(page.getByText('These records are saved.')).toBeVisible();
  }
  const departments=[['code','name'],[dept,'Isolated imports department']];
  await preview('departments',[...departments,departments[1]]);
  const [errorFile]=await Promise.all([page.waitForEvent('download'),page.getByRole('link',{name:'Download row errors'}).click()]);
  expect(errorFile.suggestedFilename()).toBe('import-errors.csv');
  const errorSheet=XLSX.read(fs.readFileSync((await errorFile.path())!),{type:'buffer',raw:true});
  expect(XLSX.utils.sheet_to_json(errorSheet.Sheets[errorSheet.SheetNames[0]],{header:1})).toEqual([['File row','Error'],['3','Duplicate row in this file.']]);
  await expect(page.getByRole('button',{name:'Confirm and save'})).toHaveCount(0);
  await preview('departments',departments);await commit();
  await page.goto('/admin/subjects/new');
  await page.getByLabel('Subject code').fill(subject);
  await page.getByLabel('Official subject name').fill('Isolated import subject');
  await page.getByRole('button',{name:'Save subject'}).click();
  await expect(page.getByLabel('Official name',{exact:true})).toBeVisible();
  await page.getByLabel('Official name',{exact:true}).fill('Revised isolated import subject');
  await page.getByLabel('Reason for change').fill(source);
  await page.getByRole('button',{name:'Update record'}).click();
  await expect(page.getByRole('heading',{name:'Revised isolated import subject'})).toBeVisible();
  await preview('roster',[['employeeId','name','email','designation','departmentCode','joiningDate','role','source'],
   [employee,'Isolated import holder',employee.toLowerCase()+'@cmrit.ac.in','Faculty',dept,joiningDate,'FACULTY',source]],true);
  await commit();
  const yearResponse=await page.request.get('/api/v1/academic-years/'+year);
  expect(yearResponse.status()).toBe(200);
  const {data:academicYear}=await yearResponse.json();
  await preview('teaching',[['employeeId','subjectCode','departmentCode','yearStart','startDate','source'],
   [employee,subject,dept,academicYear.start_date,joiningDate,source]]);
  await commit();
  await preview('appointments',[['employeeId','departmentCode','role','startDate','endDate','source'],
   [employee,dept,'HOD',joiningDate,'',source]]);
  await commit();
  await page.goto('/admin/departments');
  const header=page.getByRole('columnheader',{name:'Department',exact:true});
  await header.getByRole('button').click();
  await expect(header).toHaveAttribute('aria-sort','ascending');
  await header.getByRole('button').click();
  await expect(header).toHaveAttribute('aria-sort','descending');
  await page.getByRole('searchbox',{name:'Search records'}).fill(dept);
  await page.getByRole('row').filter({hasText:dept}).getByRole('link').click();
  await page.getByLabel('Official name',{exact:true}).fill('Revised isolated imports department');
  await page.getByLabel('Reason for change').fill(source);
  await page.getByRole('button',{name:'Update record'}).click();
  await expect(page.getByRole('heading',{name:'Revised isolated imports department'})).toBeVisible();
  await page.goto('/admin/staff');
  // The directory opens on departments. Searching finds one person anywhere in the college.
  await page.getByRole('searchbox',{name:'Search everyone'}).fill(employee);
  await page.locator('main a[href*="/admin/staff/"]').filter({hasText:employee}).click();
  await page.getByRole('link',{name:'Correct this record'}).click();
  await page.getByLabel('Designation',{exact:true}).fill('Revised isolated designation');
  await page.getByLabel('Reason and official source').fill(source);
  await page.getByRole('button',{name:'Apply official correction'}).click();
  await expect(page.getByText('Official record corrected.',{exact:true})).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Designation',{exact:true})).toHaveValue('Revised isolated designation');
  const staffId=new URL(page.url()).pathname.split('/').at(-2);
  await page.goto('/admin/identity-links/'+staffId);
  await expect(page.locator('main')).toContainText(employee);
  await expect(page.getByText('No Google account is linked yet.')).toBeVisible();
  await expect(page.getByRole('button',{name:'Unlink Google account'})).toHaveCount(0);
  await page.goto('/admin/operations/reconciliation');
  await page.getByLabel('Reason for this check').fill(source);
  await page.getByRole('button',{name:'Run check'}).click();
  await expect(page.getByText(/Result: /)).toBeVisible();
 });
});
