'use strict';
let statusRequest = 0;
function setCode(code) {
  show.showCode = code;
  document.querySelectorAll('[data-show-code]').forEach((el) => (el.textContent = code));
}
function confirmNewCode() {
  const slug = show.slug, previous = show.showCode;
  dialog('Create a new show code?', `<div class="pad"><p>Connected displays will keep working. Share the new code with staff. It replaces the current code for new connections immediately and for staff controls after each display syncs.</p>
    <div class="foot">${btn('close', 'Cancel', '', 'outline')}<button type="button" class="btn primary" id="newCodeConfirm">New code</button></div></div>`);
  $('#newCodeConfirm').onclick = async (event) => {
    event.target.disabled = true;
    try {
      const result = await post('new-code', { slug, previous });
      if (show.slug === slug) setCode(result.showCode);
      notify('Show code updated.');
    } catch (err) {
      notify(err.message);
    } finally {
      closeDialog();
      displayStatus();
    }
  };
}
function changeAccess(slug, d, button) {
  const label = button.textContent, decision = button.dataset.decision;
  const info = decision === 'approved' ? 'Allow this device to reconnect and upload saved visits. This uses one slot.' :
    (decision === 'blocked' ? 'Block this device, even if it has the show code.' :
      'Release this slot. The device will need the current show code to reconnect.') +
    ' An offline device will stop when it reconnects. Sync any pending visits first.';
  dialog(label + ' device ' + d.number + '?', `<div class="pad"><p>${info}</p>
    <div class="foot">${btn('close', 'Cancel', '', 'outline')}<button id="accessConfirm" type="button" class="btn primary">${label} device</button></div></div>`);
  $('#accessConfirm').onclick = async (e) => {
    e.target.disabled = true;
    try {
      await post('access', { slug, number: d.number, previous: d.state, challenge: d.challenge, decision });
    } catch (err) {
      notify(err.message);
    } finally {
      closeDialog();
      displayStatus();
    }
  };
}
async function displayStatus() {
  const panel = $('#panel'), full = page === 'sync', seq = ++statusRequest;
  if (preview || !panel || !show?.slug || !$('.sideCode')) return;
  const slug = show.slug;
  if (full && !panel.hasChildNodes()) panel.innerHTML = '<p>Checking devices…</p>';
  try {
    const { devices, version, serverTime, slots, showCode } = await api(
      './api.php?op=display-status&show=' + encodeURIComponent(slug) + (full ? '' : '&compact=1'),
      { signal: AbortSignal.timeout(7000) },
    );
    if (!panel.isConnected || seq !== statusRequest || slug !== show?.slug) return;
    setCode(showCode);
    const countText = slots.used + ' / ' + slots.limit;
    $('[data-slots]').textContent = countText;
    if (!full) return;
    const stamp = (t) =>
      t ? esc(new Date(t * 1000).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'medium' })) : '—';
    const badge = (s, tone) => `<span class="syncBadge ${tone}">${s}</span>`;
    const rows = devices
      .map((d) => {
        const action = (decision, label, disabled = false) =>
          `<button class="btn outline" data-display="${d.number}" data-decision="${decision}" ${disabled ? 'disabled title="No free slots"' : ''}>${label}</button>`;
        const recent = d.state === 'approved' && d.seen && serverTime - d.seen <= 65;
        const count = d.leads + d.analytics + d.surveys + d.prizes;
        const confirmed = recent && !d.data_error && !count && d.drained && d.drained === d.seen;
        const data = d.data_error ? 'Check upload'
          : count ? count + ' pending'
          : confirmed ? 'Data synced' : 'Unconfirmed';
        const last = d.drained ? 'Server confirmed · ' + stamp(d.drained) : 'No confirmation yet';
        const details = [ [d.leads, 'leads'], [d.analytics, 'analytics and scores'], [d.surveys, 'surveys'], [d.prizes, 'prize claims'] ]
          .filter(([n]) => n).map(([n, label]) => n + ' ' + label).join(' · ');
        const current = d.version === version && d.content === 'ready';
        const state = !d.seen
          ? 'Unknown'
          : d.content === 'failed'
            ? 'Update failed'
            : d.content === 'downloading'
              ? 'Downloading'
              : current
                ? 'Up to date'
                : 'Update pending';
        return `<tr><td><b>Device ${d.number}</b><small>${d.state === 'blocked' ? 'Blocked' : d.state === 'disconnected' ? 'Disconnected' : recent ? 'Online' : d.seen ? 'No recent report' : 'Not reported'}</small></td>
 <td>${badge(data, confirmed ? 'ok' : recent ? 'warn' : '')}${details ? `<small>${details}</small>` : ''}<small>${last}</small>
 <details><summary>Last received</summary><small>Lead · ${stamp(d.last_lead)}</small><small>Analytics · ${stamp(d.last_analytics)}</small><small>Survey · ${stamp(d.last_survey)}</small><small>Prize · ${stamp(d.last_prize)}</small></details></td>
 <td>${badge(state, !recent ? '' : current ? 'ok' : 'warn')}<small>${d.version ? 'Showing v' + d.version + ' · ' : ''}Server v${version}</small></td>
 <td>${stamp(d.seen)}</td><td><div class="deviceActions">${d.state === 'approved' ? action('disconnected','Disconnect') : ''}
 ${d.state === 'blocked' ? action('approved','Unblock', slots.used >= slots.limit) : action('blocked','Block')}</div></td></tr>`;
      })
      .join('');
    const pos = panel.querySelector('.table')?.scrollLeft || 0;
    const opened = [...panel.querySelectorAll('details')].map((d) => d.open);
    panel.innerHTML = `<div class="deviceCode"><div><strong>Devices · ${countText}</strong>
      <small>Offline devices keep their slots.</small></div><b data-show-code>${esc(showCode)}</b>
      ${btn('newCode', 'New code', 'refresh-cw', 'outline')}</div>` + (rows
      ? `<div class="table displayTable"><table><thead><tr><th>Device</th><th>Data uploads</th><th>Content downloads</th><th>Last report</th><th>Access</th></tr></thead><tbody>${rows}</tbody></table></div>
 <p class="hint">Data synced means the server confirmed all uploads at the time shown. Offline devices may have newer records. Refreshes every 10 seconds.</p>`
      : empty(
          'monitor',
          'No displays connected',
          'Enter the show code on each display to see its sync status.',
          btn('page:settings', 'Show settings', 'sliders-horizontal', 'outline'),
        ));
    if (rows) {
      panel.querySelectorAll('[data-display]').forEach((button) => {
        const d = devices.find((x) => String(x.number) === button.dataset.display);
        button.onclick = () => changeAccess(slug, d, button);
      });
      panel.querySelector('.table').scrollLeft = pos;
      panel.querySelectorAll('details').forEach((d, i) => (d.open = !!opened[i]));
    }
  } catch {
    if (full && panel.isConnected && seq === statusRequest)
      panel.innerHTML = empty('refresh-cw', 'Server unavailable', 'Waiting to reconnect.');
  }
}
setInterval(() => {
  if (!document.hidden && !preview) displayStatus();
}, 10000);
window.addEventListener('focus', () => {
  if (!preview) displayStatus();
});
