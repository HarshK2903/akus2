import type {FullConfig,FullResult,Reporter,Suite} from '@playwright/test/reporter';

export default class NativeAcceptanceReporter implements Reporter{
 private suite?:Suite;
 onBegin(_config:FullConfig,suite:Suite){this.suite=suite;}
 onEnd(result:FullResult){
  const cases=this.suite?.allTests()??[];
  const skipped=cases.filter(t=>t.outcome()==='skipped'||!t.results.length);
  if(!cases.length||skipped.length){
   console.error('Native acceptance requires all selected cases to execute.',skipped.map(t=>t.title).join(', '));
   return Promise.resolve({status:'failed' as const});
  }
  return Promise.resolve({status:result.status});
 }
}
