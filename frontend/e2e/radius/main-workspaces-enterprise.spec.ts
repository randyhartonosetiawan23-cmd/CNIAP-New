import { test, expect, type Page } from '@playwright/test';
import { setupMainWorkspaces, mainUser } from '../fixtures/main-workspaces';

const views = [
  ['nas','/radius/nas/'],['nas-detail','/radius/nas/1/'],['dashboard','/radius/'],['sessions','/radius/sessions/'],['users','/radius/users/'],['user-detail','/radius/users/campus.operator/'],['guests','/radius/guests/'],['profiles','/radius/profiles/'],['qos','/radius/profiles/'],['profile-detail','/radius/profiles/Staff/'],['policy','/policy/'],['router-bandwidth','/monitoring/router-bandwidth/'],
] as const;
async function openView(page:Page, name:string, path:string) {
  await page.goto('/cniap' + path);
  if (name === 'qos') await page.getByRole('tab',{name:'QoS Templates'}).click();
  if (name === 'nas-detail') { await expect(page.getByRole('dialog')).toBeVisible(); await expect(page.getByRole('button',{name:'Close NAS details'})).toBeVisible(); }
  else if (name === 'nas') await expect(page.getByText('Core-Router',{exact:true})).toBeVisible();
  else if (name === 'dashboard') await expect(page.getByRole('button',{name:'Core-Router',exact:true})).toBeVisible();
  else if (name === 'users' || name === 'guests') await expect(page.getByRole('button',{name:`Inspect ${name === 'users' ? mainUser.username : 'guest_fixture'}`,exact:true})).toBeVisible();
  else if (name === 'user-detail') await expect(page.getByText('10 Mbps',{exact:true})).toBeVisible();
  else if (name === 'profile-detail') await expect(page.getByText('campus-staff',{exact:true})).toBeVisible();
  else if (name === 'router-bandwidth') await expect(page.locator('[data-interface-chart="ether1"]')).toBeVisible();
  else if (name === 'sessions') await expect(page.getByRole('heading',{name:'RADIUS Session & Audit Center',exact:true})).toBeVisible();
  else await expect(page.locator('tbody tr').first()).toBeVisible();
}

for (const theme of ['midnight','dawn']) test.describe(`Main workspace enterprise — ${theme}`,()=>{
  test('all twelve workspaces have NAS-sized titles and responsive operational controls',async({page})=>{
    test.setTimeout(150000); await setupMainWorkspaces(page,theme); const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
    for(const[name,path]of views){
      await openView(page,name,path); const header=page.locator('[data-ui-contract="page-header"]').first();
      await expect(header).toBeVisible(); expect(await page.locator('h1').first().evaluate(element=>getComputedStyle(element).fontSize)).toBe('18px');
      expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width+1);
      if(name!=='nas-detail'){await header.scrollIntoViewIfNeeded();for(const button of await header.locator('button:visible').all())await expect(button).toBeInViewport({ratio:1});}
    }
    expect(errors).toEqual([]);
  });

  test('profile drilldown and configuration links preserve exact profile and QoS view context',async({page})=>{
    const state=await setupMainWorkspaces(page,theme); await page.goto('/cniap/radius/profiles/');
    await page.getByRole('button',{name:'Staff',exact:true}).click();await expect(page).toHaveURL(/\/radius\/profiles\/Staff/);
    await expect(page.getByRole('heading',{name:'Profile: Staff'})).toBeVisible();
    await expect(page.getByText('+4.2%',{exact:true})).toHaveCount(0);await expect(page.getByText('65% Avg Consumption',{exact:true})).toHaveCount(0);
    expect(state.requests.some(request=>request.path.includes('/stats/network/trends'))).toBe(false);
    await page.getByRole('tab',{name:'Members',exact:true}).click();await expect(page.getByRole('button',{name:mainUser.username,exact:true})).toBeVisible();
    await page.getByRole('button',{name:'View configuration',exact:true}).click();await expect(page.getByRole('searchbox',{name:'Search service profiles'})).toHaveValue('Staff');
    await page.goto('/cniap/radius/profiles/Staff/');await page.getByRole('button',{name:'View QoS templates',exact:true}).click();await expect(page.getByRole('tab',{name:'QoS Templates'})).toHaveAttribute('aria-selected','true');
  });

  test('user failure is retryable and absent quota/device telemetry never becomes zero or unlimited',async({page})=>{
    await setupMainWorkspaces(page,theme);
    await page.route('**/api/v1/radius/quotas/campus.operator',route=>route.fulfill({status:503,json:{detail:'Quota source unavailable'}}));
    await page.goto('/cniap/radius/users/campus.operator/');
    await expect(page.getByRole('heading',{name:'User: campus.operator'})).toBeVisible();
    await expect(page.getByRole('alert')).toContainText('Quota observations could not');
    await expect(page.getByText('10 Mbps',{exact:true})).toBeVisible();await expect(page.getByText('Unlimited',{exact:true})).toHaveCount(0);
    await page.route('**/api/v1/radius/users/campus.operator',route=>route.fulfill({status:404,json:{detail:'Account not found'}}));
    await page.reload();await expect(page.getByRole('button',{name:'Retry account'})).toBeVisible();await expect(page.getByText('Account unavailable',{exact:true})).toBeVisible();
  });

  test('read-only details hide disconnect and dashboard mutation actions',async({page})=>{
    const state=await setupMainWorkspaces(page,theme,['radius:read','monitoring:read','policy:read']);
    await page.goto('/cniap/radius/users/campus.operator/');await expect(page.getByRole('heading',{name:'User: campus.operator'})).toBeVisible();await expect(page.getByRole('button',{name:'Disconnect all'})).toHaveCount(0);
    await page.getByRole('tab',{name:'Open sessions'}).click();await expect(page.getByRole('button',{name:/Disconnect campus-session/})).toHaveCount(0);
    await page.goto('/cniap/radius/');await expect(page.getByRole('heading',{name:'RADIUS Dashboard',exact:true})).toBeVisible();await expect(page.getByRole('button',{name:'Request quota enforcement'})).toHaveCount(0);
    expect(state.requests.filter(request=>request.method!=='GET'&&request.path.startsWith('/api/v1/radius/'))).toEqual([]);
  });

  test('session disconnect uses confirmation, retains rejection and blocks pending dismissal',async({page},info)=>{
    await setupMainWorkspaces(page,theme);await page.goto('/cniap/radius/users/campus.operator/');await page.getByRole('tab',{name:'Open sessions'}).click();
    let release!:()=>void,calls=0;
    await page.route('**/api/v1/radius/sessions/disconnect',async route=>{calls++;await new Promise<void>(resolve=>{release=resolve;});await route.fulfill({status:503,json:{detail:'NAS did not acknowledge'}});});
    await page.getByRole('button',{name:'Disconnect campus-session-1',exact:true}).click();const dialog=page.getByRole('dialog');
    expect(calls).toBe(0);await expect(dialog.getByRole('button',{name:'Request disconnect'})).toBeInViewport({ratio:1});
    await dialog.getByRole('button',{name:'Request disconnect'}).click();await expect(dialog.getByRole('button',{name:'Close editor'})).toBeDisabled();await page.keyboard.press('Escape');await expect(dialog).toBeVisible();
    await expect.poll(()=>typeof release).toBe('function');release();await expect(dialog.getByRole('alert')).toContainText('NAS did not acknowledge');expect(calls).toBe(1);
    await page.screenshot({path:info.outputPath(`disconnect-${theme}.png`)});
  });

  test('account history stays username-scoped and missing domain endpoint is explained',async({page})=>{
    const state=await setupMainWorkspaces(page,theme);await page.goto('/cniap/radius/users/campus.operator/');
    expect(state.requests.some(request=>request.path.endsWith('/radius/accounting'))).toBe(false);
    await page.getByRole('tab',{name:'Accounting history'}).click();await expect(page.getByText('old-session',{exact:true})).toBeVisible();
    expect(state.requests.some(request=>request.path.includes('/stats/network/trends'))).toBe(false);
    await page.route('**/api/v1/radius/diagnostic/domains/campus.operator?*',route=>route.fulfill({status:404,json:{detail:'Endpoint unavailable'}}));
    await page.getByRole('tab',{name:'Domain activity'}).click();await expect(page.getByText('Domain telemetry unavailable',{exact:true})).toBeVisible();await expect(page.getByText(/does not prove zero activity/)).toBeVisible();
  });

  test('dashboard refresh covers SLA, health and metrics and keeps good snapshots on partial failure',async({page})=>{
    const state=await setupMainWorkspaces(page,theme);await page.goto('/cniap/radius/');await expect(page.getByRole('button',{name:'Core-Router',exact:true})).toBeVisible();
    await expect(page.getByText('99.994%',{exact:true}).first()).toBeVisible();await expect(page.getByText('99.8%',{exact:true})).toHaveCount(0);
    const before=state.requests.filter(request=>request.path.endsWith('/nas/outages/summary')).length;
    await page.route('**/api/v1/radius/nas/outages/summary',route=>route.fulfill({status:503,json:{detail:'Summary unavailable'}}));
    await page.getByRole('button',{name:'Refresh radius dashboard'}).click();await expect(page.getByRole('button',{name:'Retry nas sla summary'})).toBeVisible();
    await expect(page.getByRole('button',{name:'Core-Router',exact:true})).toBeVisible();
    expect(before).toBe(1);expect(state.requests.filter(request=>request.path.endsWith('/radius/nas/health')).length).toBeGreaterThan(1);
  });

  test('dashboard maintenance requires confirmation and scopes reconciliation to the real threshold',async({page})=>{
    await setupMainWorkspaces(page,theme);await page.goto('/cniap/radius/');let calls=0;
    await page.route('**/api/v1/radius/quotas/reconcile-stale?*',route=>{calls++;expect(new URL(route.request().url()).searchParams.get('threshold_minutes')).toBe('60');return route.fulfill({json:{status:'success',data:{count:2}}});});
    await page.getByRole('button',{name:'Reconcile stale accounting',exact:true}).click();expect(calls).toBe(0);await page.getByRole('dialog').getByRole('button',{name:'Reconcile accounting',exact:true}).click();await expect(page.getByRole('dialog')).not.toBeVisible();expect(calls).toBe(1);
  });

  test('router refresh reloads the current report and supports multiple source hosts with units',async({page})=>{
    await setupMainWorkspaces(page,theme);let reports=0;
    await page.route('**/advanced-bandwidth-analytics?*',route=>{reports++;return route.fallback();});
    await page.goto('/cniap/monitoring/router-bandwidth/');await expect(page.locator('[data-interface-chart="ether1"]')).toContainText('2 Mbps');
    await expect(page.locator('[data-ui-contract="operational-chart"]')).toHaveAttribute('data-chart-theme',theme);
    await page.getByRole('button',{name:'Refresh router bandwidth'}).click();await expect.poll(()=>reports).toBe(2);
    await page.getByRole('button',{name:'Filter',exact:true}).click();await page.getByRole('combobox',{name:'Source host'}).click();await page.getByRole('option',{name:'Access router',exact:true}).click();await page.getByRole('button',{name:'Done',exact:true}).click();
    await expect(page.getByText(/Access router · host 1002/)).toBeVisible();await expect.poll(()=>reports).toBe(3);
    if(page.viewportSize()!.width>=1024)await expect(page.locator('aside').first()).toBeVisible();
  });

  test('host changes never display late responses from the previous router',async({page})=>{
    await setupMainWorkspaces(page,theme);let complete!:()=>void;
    await page.route('**/zabbix/hosts/1001/advanced-bandwidth-analytics?*',async route=>{await new Promise<void>(resolve=>{complete=resolve;});try{await route.fulfill({json:{period:'24h',host_id:'1001',physical:[{name:'old-router-interface',in:[],out:[]}],vlan:[]}});}catch{/* The query intentionally aborts this superseded request. */}});
    await page.goto('/cniap/monitoring/router-bandwidth/');await page.getByRole('button',{name:'Filter',exact:true}).click();await page.getByRole('combobox',{name:'Source host'}).click();await page.getByRole('option',{name:'Access router',exact:true}).click();await page.getByRole('button',{name:'Done',exact:true}).click();
    await expect(page.locator('[data-interface-chart="ether1"]')).toBeVisible();await expect.poll(()=>typeof complete).toBe('function');complete();await expect(page.getByText('old-router-interface',{exact:true})).toHaveCount(0);
  });

  test('NAS deep links reach the canonical seven-section dialog and invalid IDs are explicit',async({page})=>{
    await setupMainWorkspaces(page,theme);await page.goto('/cniap/radius/nas/1/');await expect(page).toHaveURL(/radius\/nas\?detail=1/);
    const dialog=page.getByRole('dialog');for(const name of ['Overview','Interfaces','Analytics','DNS','Inventory','Logs','Audit & SLA'])await expect(dialog.getByRole('tab',{name,exact:true})).toBeVisible();
    await page.goto('/cniap/radius/nas/not-an-id/');await expect(page.getByRole('alert')).toContainText('valid NAS identifier');
  });

  test('captures all twelve workspaces at six widths in the reference theme',async({page},info)=>{
    test.skip(!!info.project.use.isMobile,'The desktop project captures the explicit mobile width too.');test.setTimeout(480000);await setupMainWorkspaces(page,theme);
    for(const width of [1920,1440,1280,1024,768,390]){
      await page.setViewportSize({width,height:width<768?844:1080});
      for(const[name,path]of views){await openView(page,name,path);await page.screenshot({path:info.outputPath(`${name}-${theme}-${width}.png`),fullPage:true});expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width+1);}
    }
  });
});
