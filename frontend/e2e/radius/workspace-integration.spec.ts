import { test,expect,type Page } from '@playwright/test';
import { setupMainWorkspaces } from '../fixtures/main-workspaces';

async function sameRouteNavigate(page:Page,path:string){await page.evaluate(path=>{history.pushState({},'',path);dispatchEvent(new PopStateEvent('popstate'));},'/cniap'+path);}
async function expectTabRelationships(page:Page){
 const links=await page.locator('[role="tab"]').evaluateAll(tabs=>tabs.map(tab=>({name:tab.textContent,panel:tab.getAttribute('aria-controls'),exists:!!document.getElementById(tab.getAttribute('aria-controls')||'')})));
 for(const link of links){expect(link.panel,link.name||'tab').toBeTruthy();expect(link.exists,link.name||'tab').toBe(true);}
}

for(const theme of['midnight','dawn'])test.describe(`Workspace contract integration — ${theme}`,()=>{
 test('radius-only dashboard avoids audit requests and keeps available data healthy',async({page})=>{
  const state=await setupMainWorkspaces(page,theme,['radius:read']);await page.goto('/cniap/radius/');await expect(page.getByRole('button',{name:'Core-Router',exact:true})).toBeVisible();
  await expect(page.getByText('CoA metrics require audit access')).toBeVisible();
  await page.getByRole('button',{name:'Refresh radius dashboard'}).click();
  await expect.poll(()=>state.requests.filter(request=>request.path.endsWith('/radius/nas/health')).length).toBeGreaterThan(1);
  expect(state.requests.some(request=>request.path.includes('/coa-metrics'))).toBe(false);expect(state.requests.some(request=>request.path.includes('/coa-logs'))).toBe(false);
  if(page.viewportSize()!.width>=640)await expect(page.getByText('API active',{exact:true})).toBeVisible();
 });

 test('accounting uses real pagination metadata and labels the unfiltered date scope',async({page})=>{
  await setupMainWorkspaces(page,theme);let observed:URL|undefined;
  await page.route('**/api/v1/radius/accounting?*',route=>{observed=new URL(route.request().url());return route.fallback();});
  await page.goto('/cniap/radius/users/campus.operator/');await page.getByRole('tab',{name:'Accounting history'}).click();await expect(page.getByText('old-session',{exact:true})).toBeVisible();
  await expect(page.getByText(/Newest accounting records · all dates · 1 loaded \/ 1 reported records/)).toBeVisible();
  expect(observed?.searchParams.get('username')).toBe('campus.operator');expect(observed?.searchParams.has('start_date')).toBe(false);
  const download=page.waitForEvent('download');await page.getByRole('button',{name:'Export loaded records'}).click();expect((await download).suggestedFilename()).toContain('all-dates');
 });

 test('all operational tabs reference a real panel and preserve keyboard navigation',async({page})=>{
  await setupMainWorkspaces(page,theme);await page.goto('/cniap/radius/users/campus.operator/');await expect(page.getByText('10 Mbps',{exact:true})).toBeVisible();await expectTabRelationships(page);
  await page.getByRole('tab',{name:'Overview',exact:true}).focus();await page.keyboard.press('ArrowRight');await expect(page.getByRole('tab',{name:'Open sessions'})).toBeFocused();await expect(page.getByRole('tabpanel')).toHaveAccessibleName('Open sessions');
  await page.goto('/cniap/radius/profiles/');await page.getByRole('button',{name:'Edit Staff',exact:true}).click();await expectTabRelationships(page);
  await page.getByRole('dialog').getByRole('tab',{name:'Identity',exact:true}).focus();await page.keyboard.press('End');await expect(page.getByRole('dialog').getByRole('tab',{name:'RADIUS attributes'})).toBeFocused();await expect(page.getByRole('dialog').getByRole('tabpanel')).toHaveAccessibleName('RADIUS attributes');
 });

 test('same-route profile URL changes restore view and search without a remount',async({page})=>{
  await setupMainWorkspaces(page,theme);await page.goto('/cniap/radius/profiles/');await expect(page.getByRole('button',{name:'Inspect Staff',exact:true})).toBeVisible();
  await sameRouteNavigate(page,'/radius/profiles?view=qos&search=Staff-Advanced');await expect(page.getByRole('tab',{name:'QoS Templates'})).toHaveAttribute('aria-selected','true');await expect(page.getByRole('searchbox',{name:'Search QoS templates'})).toHaveValue('Staff-Advanced');
  await sameRouteNavigate(page,'/radius/profiles?search=Staff');await expect(page.getByRole('tab',{name:'Service Policies'})).toHaveAttribute('aria-selected','true');await expect(page.getByRole('searchbox',{name:'Search service profiles'})).toHaveValue('Staff');
  await page.getByRole('searchbox',{name:'Search service profiles'}).fill('Profile-02');await expect(page).toHaveURL(/search=Profile-02/);await expect(page.getByRole('button',{name:'Inspect Profile-02',exact:true})).toBeVisible();
 });

 test('router URLs drive host, period, view and search and remain shareable',async({page})=>{
  await setupMainWorkspaces(page,theme);const reports:URL[]=[];await page.route('**/advanced-bandwidth-analytics?*',route=>{reports.push(new URL(route.request().url()));return route.fallback();});
  await page.goto('/cniap/monitoring/router-bandwidth/?host=1002&period=7d&view=vlan');await expect(page.getByText(/Access router · host 1002 · 7d/)).toBeVisible();await expect(page.getByRole('tab',{name:'VLAN / virtual interfaces'})).toHaveAttribute('aria-selected','true');expect(reports[0].searchParams.get('period')).toBe('7d');
  await sameRouteNavigate(page,'/monitoring/router-bandwidth?host=1001&period=1h&view=physical&search=ether1');await expect(page.locator('[data-interface-chart="ether1"]')).toBeVisible();await expect(page.getByRole('searchbox',{name:'Search router interfaces'})).toHaveValue('ether1');await expect(page.getByText(/Core router · host 1001 · 1h/)).toBeVisible();
  await expectTabRelationships(page);
 });

 test('dashboard same-route NAS/time-window links update only scoped traffic requests',async({page})=>{
  await setupMainWorkspaces(page,theme);const requests:URL[]=[];await page.route('**/stats/network/trends?*',route=>{requests.push(new URL(route.request().url()));return route.fallback();});
  await page.goto('/cniap/radius/');await expect(page.getByRole('button',{name:'Core-Router',exact:true})).toBeVisible();await sameRouteNavigate(page,'/radius?nas=192.0.2.2&days=7');
  await expect.poll(()=>requests.some(url=>url.searchParams.get('nas_ip')==='192.0.2.2'&&url.searchParams.get('limit')==='7')).toBe(true);
  await expect(page.getByText('26',{exact:true}).first()).toBeVisible();
 });

  test('sidebar and global search expose allowed workspaces and omit denied policy links',async({page})=>{
  await setupMainWorkspaces(page,theme,['radius:read']);await page.goto('/cniap/radius/');
  if(page.viewportSize()!.width<1024)await page.getByRole('button',{name:'Toggle Navigation'}).click();
  const sidebar=page.locator('aside').first();await expect(sidebar.getByRole('link',{name:'NAS Inventory',exact:true})).toBeVisible();await expect(sidebar.getByRole('link',{name:'RADIUS Profiles',exact:true})).toBeVisible();await expect(sidebar.getByRole('link',{name:'Policy Engine',exact:true})).toHaveCount(0);
  if(page.viewportSize()!.width>=1024){const search=page.getByPlaceholder('Search pages...');await search.fill('NAS');await expect(page.getByText('Search "NAS" in NAS Inventory',{exact:true})).toBeVisible();}
  });
  test('nested NAS analytics honors audit permission, theme and basename-aware drilldown',async({page})=>{
    const state=await setupMainWorkspaces(page,theme,['radius:read']);await page.goto('/cniap/radius/nas/1/');
    const dialog=page.getByRole('dialog');await dialog.getByRole('tab',{name:'Analytics',exact:true}).click();
    await expect(dialog.getByText('Audit access required',{exact:true})).toHaveCount(2);expect(state.requests.some(request=>request.path.endsWith('/coa-metrics'))).toBe(false);
    await expect(dialog.locator('[data-ui-contract="operational-chart"]')).toHaveAttribute('data-chart-theme',theme);
    const link=dialog.getByRole('link',{name:'NAS Traffic Overview'});await expect(link).toHaveAttribute('href',/\/cniap\/radius\?nas=192\.0\.2\.1/);
    await link.click();await expect(page.getByRole('heading',{name:'RADIUS Dashboard',exact:true})).toBeVisible();await expect(page.getByText(/192\.0\.2\.1 · last 30 days/)).toBeVisible();
  });
});
