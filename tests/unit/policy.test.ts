import {test} from 'node:test';
import assert from 'node:assert/strict';
import {academicYearStart,certificateAddress,courseAddress,csvCell,normalizeTitle} from '../../packages/policy/src/policy.ts';
test('exact NFC course identity retains meaningful title distinctions',()=>{
 assert.equal(normalizeTitle('  CLOUD  Computing '),'cloud computing');
 assert.equal(normalizeTitle('Cafe\u0301'),normalizeTitle('Café'));
 assert.notEqual(normalizeTitle('C++'),normalizeTitle('C'));
 assert.notEqual(normalizeTitle('Cloud computing'),normalizeTitle('Advanced Cloud Computing'));
});
test('academic years change on July 1 including leap years',()=>{
 assert.equal(academicYearStart('2024-06-30'),2023);assert.equal(academicYearStart('2024-07-01'),2024);
 assert.equal(academicYearStart('2024-02-29'),2023);assert.throws(()=>academicYearStart('2023-02-29'));
});
test('constructs provider endpoints only from known course IDs',()=>{
 assert.equal(courseAddress('https://onlinecourses.swayam2.ac.in/e-learning/preview/nos26_ge19').id,'nos26_ge19');
 for(const url of ['https://localhost/preview/test','http://onlinecourses.nptel.ac.in/preview/abc','https://user@onlinecourses.nptel.ac.in/preview/abc','https://onlinecourses.nptel.ac.in/preview/abc?redirect=x','https://onlinecourses.nptel.ac.in/preview/%2e%2e/other'])assert.throws(()=>courseAddress(url));
});
test('certificate verification requires an official archive path',()=>{
 const official='https://archive.nptel.ac.in/noc/Ecertificate/test/file.pdf';
 assert.equal(certificateAddress(official),official);
 for(const link of [official.replace('archive.',''),official+'?redirect=x',official.replace('Ecertificate','account')])assert.throws(()=>certificateAddress(link));
});
test('export escapes formula prefixes, separators and embedded quotes',()=>{
 assert.equal(csvCell(' =1+1'),'"\' =1+1"');assert.equal(csvCell('A,"B"'),'"A,""B"""');
});
test('both NPTEL preview formats resolve to the same provider offering',()=>{
 const id='noc24_cs38';
 const a=courseAddress('https://onlinecourses.nptel.ac.in/'+id+'/preview');
 const b=courseAddress('https://onlinecourses.nptel.ac.in/e-learning/preview/'+id);
 assert.deepEqual(a,b);
 assert.equal(a.endpoint,'https://onlinecourses.nptel.ac.in/e-learning/api/coursepreview?course_id='+id);
});
test('countdowns distinguish unknown dates, expiry and the final eligible day',async()=>{
 const {countdown}=await import('../../packages/policy/src/policy.ts');
 assert.equal(countdown(null),'Date not announced');
 assert.equal(countdown(0),'Due today');
 assert.equal(countdown(-1),'1 day overdue');
 assert.equal(countdown(2),'2 days remaining');
});
test('bounded pagination retains the total across final, empty and out-of-range pages',async()=>{
 const {pageOf}=await import('../../packages/policy/src/policy.ts');
 assert.deepEqual(pageOf([1,2,3],2,2),{data:[3],pagination:{page:2,pageSize:2,total:3}});
 assert.deepEqual(pageOf([],1,50).data,[]);
 assert.deepEqual(pageOf([1],3,1).data,[]);
 for(const [page,size] of [[0,1],[1,201],[1.5,3]])assert.throws(()=>pageOf([],page,size),RangeError);
});
