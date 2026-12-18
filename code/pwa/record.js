'use strict';
let device = null,
  key = '',
  pendingInstall = null;
let syncing = false,
  pending = { leads: 0, analytics: 0, surveys: 0 },
  online = true,
  localError = false,
  uploadError = false;
async function flush() {
  if (!key || preview || syncing || !device) return;
  syncing = true;
  try {
    pending = await BoothSync.queue(key);
    syncState();
    if (!navigator.onLine) return;
    await BoothSync.flush();
    uploadError = false;
  } catch {
    uploadError = true;
  } finally {
    try {
      pending = await BoothSync.queue(key);
    } catch {
      localError = true;
    }
    syncing = false;
    syncState();
    scheduleReport();
  }
}
async function queueSurvey(id, revision, answers) {
  await BoothSync.save([
    { id, revision, answers, slug: key, device: device.uuid, kind: 'survey', ts: Date.now() },
  ]);
  flush();
}
async function record(visit = session, analyticsID = statsID) {
  if (!key || preview || !visit) return true;
  const rows = [];
  visit.ts = Math.max(Date.now(), visit.ts + 1);
  const basic = { slug: key, device: device.uuid, booth: show.booth, ts: visit.ts, start: visit.start };
  if (show.modules.analytics)
    rows.push({
      ...basic,
      id: analyticsID,
      kind: 'analytics',
      tracking: true,
      views: visit.views,
      productViews: visit.productViews,
      games: visit.games,
      requestSources: visit.requested.map(
        (item) =>
          sources.get((item.kind === 'product' ? '@' : '') + item.id) || {
            collectionId: '',
            collectionName: 'All media',
          },
      ),
      requested: [],
    });
  if (visit.email || visit.badge || visit.phoneRef)
    rows.push({
      ...visit,
      ...basic,
      kind: 'contact',
      badgeRevision: visit.badge ? show.badgeProfile?.revision : undefined,
      badgeOffset:
        visit.badge && show.badgeProfile?.provider === 'xpress'
          ? new Date(visit.start).getTimezoneOffset()
          : undefined,
      games: undefined,
      productViews: visit.tracking ? visit.productViews : [],
      views: visit.tracking ? visit.views : [],
    });
  if (!rows.length) return true;
  try {
    await BoothSync.save(rows);
    localError = false;
    flush();
    return true;
  } catch {
    localError = true;
    notify('Device storage is unavailable. Please contact booth staff.');
    return false;
  }
}
window.addEventListener('pagehide', () => {
  if (session) {
    closeDialog();
    record();
  }
});
