'use strict';
let statusRequest = 0;
async function displayStatus() {
  const panel = $('#panel'),
    seq = ++statusRequest;
  if (page !== 'sync' || preview || !panel) return;
  if (!panel.hasChildNodes()) panel.innerHTML = '<p>Checking displays…</p>';
  try {
    const { devices, version, serverTime } = await api(
      './api.php?op=display-status&show=' + encodeURIComponent(show.slug),
      { signal: AbortSignal.timeout(7000) },
    );
    if (!panel.isConnected || seq !== statusRequest) return;
    const stamp = (t) =>
      t ? esc(new Date(t * 1000).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'medium' })) : '—';
    const badge = (s, tone) => `<span class="syncBadge ${tone}">${s}</span>`;
    const rows = devices
      .map((d) => {
        const expired = d.state === 'pending' && serverTime - d.requested > 600;
        const recent = d.state === 'approved' && d.seen && serverTime - d.seen <= 65;
        const count = d.leads + d.analytics + d.surveys;
        const data = !d.seen
          ? 'Unknown'
          : d.data_error
            ? 'Check upload'
            : count
              ? count + ' pending'
              : 'Queue empty';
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
        return `<tr><td><b>Display ${station(d.number)}</b><small>${d.state === 'blocked' ? 'Blocked' : d.state === 'pending' ? (expired ? 'Expired' : 'Match ID · ' + esc(d.challenge)) : recent ? 'Online' : d.seen ? 'No recent report' : 'Not reported'}</small></td>
 <td>${badge(data, !recent ? '' : d.data_error || count ? 'warn' : 'ok')}<small>${d.seen ? d.leads + ' leads · ' + d.analytics + ' analytics · ' + d.surveys + ' surveys pending' : 'No queue report'}</small>
 <details><summary>Last received</summary><small>Lead · ${stamp(d.last_lead)}</small><small>Analytics · ${stamp(d.last_analytics)}</small><small>Survey · ${stamp(d.last_survey)}</small><small>Queue empty · ${stamp(d.drained)}</small></details></td>
 <td>${badge(state, !recent ? '' : current ? 'ok' : 'warn')}<small>${d.version ? 'Showing v' + d.version + ' · ' : ''}Server v${version}</small></td>
 <td>${stamp(d.seen)}</td><td>${!d.state || expired ? '—' : `<div class="actions"><button class="btn outline" data-display="${d.number}">${d.state === 'pending' ? 'Approve' : d.state === 'blocked' ? 'Unblock' : 'Block'}</button>${d.state === 'pending' ? `<button class="btn outline" data-display="${d.number}" data-reject>Reject</button>` : ''}</div>`}</td></tr>`;
      })
      .join('');
    const pos = panel.querySelector('.table')?.scrollLeft || 0;
    const opened = [...panel.querySelectorAll('details')].map((d) => d.open);
    panel.innerHTML = rows
      ? `<div class="table displayTable"><table><thead><tr><th>Display</th><th>Data uploads</th><th>Content downloads</th><th>Last report</th><th>Access</th></tr></thead><tbody>${rows}</tbody></table></div>
 <p class="hint">Gray rows show the last known state. An offline display can have newer unsent records. Refreshes every 10 seconds.</p>`
      : empty(
          'monitor',
          'No displays connected',
          'Enter the show code on each display to see its sync status.',
          btn('page:settings', 'Show settings', 'sliders-horizontal', 'outline'),
        );
    if (rows) {
      panel.querySelectorAll('[data-display]').forEach(
        (b) =>
          (b.onclick = () => {
            const d = devices.find((x) => String(x.number) === b.dataset.display),
              label = b.textContent,
              slug = show.slug;
            const info = b.hasAttribute('data-reject')
              ? 'Deny access for this request.'
              : d.state === 'pending'
                ? `Only approve if this display shows the same ID. <strong>${esc(d.challenge)}</strong>`
                : d.state === 'approved'
                  ? 'Stop uploads and downloads for this display. The offline app will lock when it next contacts the server.'
                  : 'Allow this display to reconnect and send queued visits.';
            dialog(
              label + ' display ' + station(d.number) + '?',
              `<div class="pad"><p>${info}</p><div class="foot">${btn('close', 'Cancel', '', 'outline')}<button id="accessConfirm" class="btn primary">${label} display</button></div></div>`,
            );
            $('#accessConfirm').onclick = async (e) => {
              e.target.disabled = true;
              try {
                await post('access', {
                  slug,
                  number: d.number,
                  previous: d.state,
                  challenge: d.challenge,
                  decision: b.hasAttribute('data-reject') || d.state === 'approved' ? 'blocked' : 'approved',
                });
                closeDialog();
                await displayStatus();
              } catch (err) {
                closeDialog();
                notify(err.message);
              }
            };
          }),
      );

      panel.querySelector('.table').scrollLeft = pos;
      panel.querySelectorAll('details').forEach((d, i) => (d.open = !!opened[i]));
    }
  } catch {
    if (panel.isConnected && seq === statusRequest)
      panel.innerHTML = empty('refresh-cw', 'Server unavailable', 'Waiting to reconnect.');
  }
}
setInterval(() => {
  if (!document.hidden && page === 'sync' && !preview) displayStatus();
}, 10000);
window.addEventListener('focus', () => {
  if (page === 'sync' && !preview) displayStatus();
});
