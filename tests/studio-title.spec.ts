import {test,expect} from './studio-test';

test('renaming through blank and one-character titles keeps the editor working',async({page})=>{
  test.setTimeout(90000);
  const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
  await page.goto('/designs/studio/editor');
  await page.getByRole('button',{name:'Start customizing',exact:true}).click();
  const title=page.getByLabel('Studio design name',{exact:true});
  await title.fill('');
  await expect(title).toBeVisible();
  await title.fill('A');
  await expect(title).toHaveValue('A');
  await page.locator('.su-header').getByRole('button',{name:'Save draft',exact:true}).click();
  await expect(page.getByText('Give your design a name with at least two characters before saving.',{exact:true})).toBeVisible();
  await title.fill('Renamed jersey');
  await page.locator('.su-header').getByRole('button',{name:'Save draft',exact:true}).click();
  await expect(page.getByRole('status').filter({hasText:'Revision 1 saved.'})).toBeVisible();
  await page.reload();
  await expect(title).toHaveValue('Renamed jersey');
  expect(errors).toEqual([]);
});

test('browser recovery keeps artwork when the title is left blank',async({page})=>{
  test.setTimeout(90000);
  await page.goto('/designs/studio/editor');
  await page.getByRole('button',{name:'Start customizing',exact:true}).click();
  await page.getByRole('button',{name:'Text tool',exact:true}).click();
  await page.getByRole('button',{name:'Add text / number',exact:true}).click();
  await page.getByLabel('Layer text',{exact:true}).fill('KEEP MY ARTWORK');
  await page.getByLabel('Studio design name',{exact:true}).fill('');
  await expect(page.getByLabel('Design save status')).toContainText('browser recovery ready');
  await page.reload();
  await expect(page.getByLabel('Studio design name',{exact:true})).toHaveValue('Untitled design');
  await page.getByRole('button',{name:'Show layers',exact:true}).click();
  await expect(page.locator('.studio-layer-row')).toHaveCount(1);
  await page.locator('.studio-layer-row').first().getByRole('button').first().click();
  await page.locator('.su-inspector').getByRole('button',{name:'Edit',exact:true}).click();
  await expect(page.getByLabel('Layer text',{exact:true})).toHaveValue('KEEP MY ARTWORK');
});
