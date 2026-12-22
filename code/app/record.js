'use strict';
let device = null,
  key = '';
let syncing = false,
  flushAgain = false,
  pending = { leads: 0, analytics: 0, surveys: 0, prizes: 0, scores: 0 },
  online = true,
  localError = false,
  uploadError = false;
async function updatePending(slug) {
  pending = await BoothSync.queue(slug);
  // The worker may have received the acknowledgement while the page lost
  // its connection. Clear only the upload error, never a storage failure.
  if (!uploadCount(pending)) uploadError = false;
}
async function flush() {
  if (!key || preview || syncing || !device) return;
  syncing = true;
  try {
    await updatePending(key);
    syncState();
    if (!navigator.onLine) return;
    await BoothSync.flush(key);
    uploadError = false;
  } catch {
    uploadError = true;
  } finally {
    try {
      await updatePending(key);
    } catch {
      localError = true;
    }
    syncing = false;
    syncState();
    scheduleReport();
    if (flushAgain) {
      flushAgain = false;
      flush();
    }
  }
}
async function queuePrize(row) {
  await BoothSync.save([{ ...row, slug: key, device: device.uuid, kind: 'prize', ts: Date.now() }]);
  flush();
}
async function queueSurvey(id, revision, answers) {
  await BoothSync.save([
    { id, revision, answers, slug: key, device: device.uuid, kind: 'survey', ts: Date.now() },
  ]);
  flush();
}
// Keep the latest anonymous snapshot locally until the visit ends. Contacts
// and other submissions have independent IDs and can still sync immediately.
async function record(visit = session, analyticsID = statsID, finished = false) {
  if (!key || preview || !visit) return true;
  const rows = [];
  visit.ts = Math.max(Date.now(), visit.ts + 1);
  const basic = { slug: key, device: device.uuid, booth: show.booth, ts: visit.ts, start: visit.start };
  if (show.modules.analytics)
    rows.push({
      ...basic,
      id: analyticsID,
      kind: 'analytics',
      finished,
      tracking: true,
      views: visit.views,
      productViews: visit.productViews,
      games: visit.games,
      moduleOpens: visit.moduleOpens,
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
      moduleOpens: undefined,
      productViews: visit.tracking ? visit.productViews : [],
      views: visit.tracking ? visit.views : [],
    });
  if (!rows.length) return true;
  try {
    await BoothSync.save(rows);
    localError = false;
    if (rows.some((row) => row.finished !== false)) {
      if (syncing) flushAgain = true;
      else flush();
    }
    return true;
  } catch {
    localError = true;
    notify('Device storage is unavailable. Please contact booth staff.');
    return false;
  }
}
