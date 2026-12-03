import {test as base} from '@playwright/test';
import {studioTutorialKey} from '../lib/studio-tutorial';
export {expect,type Page} from '@playwright/test';

// Editing regressions represent returning users. First-visit/replay behavior is
// exercised separately by studio-tutorial.spec.ts without this fixture.
export const test=base.extend({
  context:async({context},run)=>{
    await context.addInitScript(key=>{try{localStorage.setItem(key,'seen');}catch{}},studioTutorialKey('demo-owner'));
    await run(context);
  },
});
