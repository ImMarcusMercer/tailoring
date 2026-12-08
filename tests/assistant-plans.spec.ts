import {test,expect} from '@playwright/test';
import {mkdir} from 'node:fs/promises';
test('AI help answers subscription prices and discounts without denying existing plans',async({page})=>{
 await page.goto('/dashboard');await page.getByRole('button',{name:'AI help',exact:true}).click();
 const chat=page.getByRole('region',{name:'Quijada Tailors AI help',exact:true});
 await expect(chat).toContainText('design slots and demo subscription plans');
 await chat.getByRole('button',{name:'How much is Permanent Unlimited?',exact:true}).click();
 await expect(chat.locator('.assistant-message.assistant').last()).toContainText('PHP 999.00 once');
 await expect(chat.locator('.assistant-message.assistant').last()).toContainText('no payment is processed');
 await expect(chat.locator('.assistant-message.assistant').last()).not.toContainText('do not offer subscriptions');
 await chat.getByLabel('Ask the AI assistant').fill('What are the yearly subscription discounts?');await chat.getByRole('button',{name:'Send',exact:true}).click();
 await expect(chat.locator('.assistant-message.assistant').last()).toContainText('PHP 2691.00');await expect(chat.locator('.assistant-message.assistant').last()).toContainText('PHP 4491.00');await expect(chat.locator('.assistant-message.assistant').last()).toContainText('25% OFF');
 await chat.getByLabel('Ask the AI assistant').fill('How many designs can I save for free?');await chat.getByRole('button',{name:'Send',exact:true}).click();
 await expect(chat.locator('.assistant-message.assistant').last()).toContainText('four saved Studio design slots');
 await mkdir('artifacts/assistant-help',{recursive:true});await chat.screenshot({path:'artifacts/assistant-help/updated-plans.png'});
});
