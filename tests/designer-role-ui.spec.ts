import {test,expect} from '@playwright/test';
import {seedState} from '../lib/shop';
test('owner can assign the registered designer role with approved-access guidance and an audit record',async({page})=>{
 const state=seedState();state.profiles.push({id:'designer-candidate',display_name:'Design Candidate',role:'customer'});
 await page.goto('/settings');await page.evaluate(state=>localStorage.setItem('salapang-tailors-shop-v3',JSON.stringify(state)),state);
 await page.goto('/settings#access');await page.reload();
 await expect(page.getByText('Designers can edit assigned design work and generate artwork.',{exact:false})).toBeVisible();
 await page.getByLabel('Role for Design Candidate',{exact:true}).selectOption('designer');
 await page.getByRole('button',{name:'Update role',exact:true}).click();
 await expect(page.getByRole('status')).toContainText('Access updated for Design Candidate.');
 await page.reload();await expect(page.getByLabel('Role for Design Candidate',{exact:true})).toHaveValue('designer');
 const record=await page.evaluate(()=>JSON.parse(localStorage.getItem('salapang-tailors-shop-v3')!));
 expect(record.profiles.find((p:{id:string})=>p.id==='designer-candidate').role).toBe('designer');
 expect(record.audit_logs.some((entry:{action:string})=>entry.action==='profile.role')).toBe(true);
});
