'use strict';
let loopDraft, loopUpload;
function releaseLoop() {
  if (loopUpload) URL.revokeObjectURL(loopDraft.src);
  loopDraft = loopUpload = null;
}
function attractEditor() {
  const cfg = (loopDraft ||= loopFor(show));
  const boardEnabled = hasLeaderboard(show);
  let preferredAfter = cfg.promptAfter || defaultPromptAfter(cfg.seconds);
  const videos = show.media.filter((m) => m.type === 'video');
  $('#panel').innerHTML = `<form id="loopForm"><div class="panel brandControls">
  <fieldset><legend>On inactivity timeout</legend>
    <div class="seg" id="modeChoice">${btn('setIdle:welcome', 'Welcome screen', 'house') + btn('setIdle:video', 'Looping video', 'circle-play') +
      (boardEnabled || cfg.mode === 'leaderboard' ? btn('setIdle:leaderboard', 'Leaderboard', 'chart') : '')}</div>
    <label class="field">Inactivity timeout<div class="delay"><input name="seconds" type="number" min="5" max="86400" step="1" value="${cfg.seconds}" required><span>seconds</span>
    ${btn('delay:90', '90s', '', 'outline') + btn('delay:120', '120s', '', 'outline')}</div></label>
    <label class="tick"><input type="checkbox" name="usePrompt" ${cfg.promptAfter ? 'checked' : ''}>Show “Touch to continue”</label>
    <label id="promptDelay" class="field"><span class="delay">Show after <input name="promptAfter" type="number" required min="1" step="1" value="${preferredAfter}" aria-label="Show prompt after seconds"><span>seconds</span></span></label>
    <p id="promptSummary"></p>
  </fieldset>
  <fieldset id="videoOptions"><legend>Attract video</legend>
    <label class="field">Video source<select class="stationSelect" name="mediaId"><option value="">Upload a dedicated video</option>${videos.length ? `<optgroup label="Media library">${videos.map((m) => `<option value="${m.id}">${esc(m.title)}</option>`).join('')}</optgroup>` : ''}</select></label>
    <div id="clipUpload"><label class="btn outline fontButton">${icon('cloud-upload', 17)}Choose video<input type="file" name="clip" aria-label="Choose video" accept="video/mp4,video/webm"></label>
    <small class="fontNote" id="clipName"></small>${videoUploadTips()}</div>
    <p id="clipNote">If the video is hidden or unavailable, the welcome screen appears instead.</p>
    <label class="tick"><input type="checkbox" name="sound" ${cfg.sound ? 'checked' : ''}>Play sound on the attract loop</label>
    <p class="fontNote">Uses the display’s volume. The small preview stays muted.</p>
    </fieldset>
    <fieldset id="tapOptions"><label class="field">When tapped<select name="tap" class="stationSelect"><option value="welcome">Show welcome screen</option><option value="start">Start visit</option></select></label>
    <label class="field">Tap prompt (optional)<input type="text" name="hint" value="${esc(cfg.hint)}" placeholder="Tap to explore" maxlength="75"></label></fieldset>
    <p role="alert" class="error"></p></div>
    <div class="brandPreview"><div class="sampleHeading"><strong>Idle screen</strong>${icon('monitor')}</div><div class="idleMock" id="idleMock"></div>
    <p id="loopSummary"></p><div class="brandFoot"><small id="loopState" role="status"></small>${btn('resetLoop', 'Reset changes', 'refresh-cw', 'textbtn')}</div></div>
    </form>`;
  const form = $('#loopForm'),
    a = form.elements,
    error = form.querySelector('.error'),
    saveBtn = $('#saveLoop');
  a.mediaId.value = cfg.mediaId;
  a.tap.value = cfg.tap;
  function paint() {
    const enabled = a.usePrompt.checked;
    $('#promptDelay').hidden = !enabled;
    a.promptAfter.disabled = !enabled;
    a.promptAfter.max = Math.max(1, cfg.seconds - 1);
    const summary = $('#promptSummary');
    const invalid = enabled && !a.promptAfter.validity.valid;
    summary.classList.toggle('error', invalid);
    const remaining = cfg.seconds - cfg.promptAfter;
    summary.textContent = invalid
      ? 'Choose a whole number of seconds before the inactivity timeout.'
      : enabled
        ? `Visitors have ${remaining} second${remaining === 1 ? '' : 's'} to continue. A touch restarts the timer.`
        : 'The visit ends without a warning when time runs out.';
    form.querySelectorAll('[data-act^="delay:"]').forEach((el) => {
      const chosen = Number(el.dataset.act.split(':')[1]) === Number(cfg.seconds);
      el.classList.toggle('chosen', chosen);
      el.setAttribute('aria-pressed', String(chosen));
    });
    const video = cfg.mode === 'video';
    const src = loopSource(cfg, videos);
    form.querySelectorAll('[data-act^="setIdle:"]').forEach((el) => {
      const chosen = el.dataset.act === 'setIdle:' + cfg.mode;
      el.classList.toggle('chosen', chosen);
      el.setAttribute('aria-pressed', chosen);
    });
    $('#videoOptions').hidden = !video;
    $('#tapOptions').hidden = !video && cfg.mode !== 'leaderboard';
    a.hint.closest('label').hidden = !video;
    $('#clipUpload').hidden = !!cfg.mediaId;
    $('#clipNote').hidden = !cfg.mediaId;
    $('#clipName').textContent = cfg.filename || 'MP4 or WebM · up to 100 MB';
    const stage = $('#idleMock');
    const board = cfg.mode === 'leaderboard' && boardEnabled;
    if (!video) {
      const mode = board ? 'leaderboard' : 'welcome';
      if (!stage.querySelector('iframe') || stage.dataset.mode !== mode) {
        stage.dataset.mode = mode;
        stage.innerHTML =
          '<div class="mock" inert><iframe title="Welcome preview" tabindex="-1"></iframe></div>';
        const frame = stage.querySelector('iframe');
        frame.onload = () => {
          if (!frame.isConnected || !frame.contentDocument?.body) return;
          const b = brandFor(show);
          frame.title = board ? 'Leaderboard preview' : 'Welcome preview';
          frame.contentDocument.body.innerHTML = board ? boardMarkup(show,b,'idle',true) : visitorScreen(show, b, true);
          const paint = board ? paintBoard : paintBrand;
          paint(frame.contentDocument.body.firstElementChild, b);
        };
        frame.srcdoc =
          '<!DOCTYPE html><html lang="en"><head><link rel="stylesheet" href="./style.css"><style>body{overflow:hidden}</style></head><body></body></html>';
        sampleObserver?.disconnect();
        sampleObserver = new ResizeObserver(
          ([entry]) => (frame.style.transform = 'scale(' + entry.contentRect.width / 1280 + ')'),
        );
        sampleObserver.observe(stage);
      }
    } else if (src) {
      if (stage.querySelector('video')?.getAttribute('src') !== src) {
        stage.innerHTML = `<video ${videoGuard} muted autoplay loop src="${esc(src)}"></video><span></span>`;
        stage.querySelector('video').onerror = () => {
          error.textContent = 'This video cannot play here. Choose another file.';
          saveBtn.disabled = true;
        };
      }
      stage.querySelector('span').textContent = cfg.hint;
    } else {
      stage.innerHTML = `<div>${icon('circle-play', 45)}Select a video to preview it</div>`;
    }
    error.textContent = '';
    $('#loopSummary').textContent = cfg.mode === 'leaderboard'
      ? board ? 'Show live scores after inactivity. Tap anywhere to ' + (cfg.tap === 'start' ? 'start a visit.' : 'open the welcome screen.')
        : 'Enable Leaderboard and Games to show live scores. Until then, the welcome screen appears.'
      : video
      ? (cfg.sound ? 'The video repeats with sound when allowed. ' : 'The video repeats without sound. ') + 'A tap ' +
        (cfg.tap === 'start' ? 'starts a visit using your check-in settings.' : 'opens the welcome screen.')
      : 'Visitors return to the welcome screen after the selected timeout.';
    const dirty = JSON.stringify(loopFor(show)) !== JSON.stringify(cfg);
    $('#loopState').textContent = dirty ? 'Unsaved changes' : 'Using saved settings';
    $('[data-act="resetLoop"]').disabled = !dirty;
    saveBtn.disabled =
      !dirty || !form.checkValidity() || (video && (!src || !!stage.querySelector('video')?.error));
  }
  form.querySelectorAll('[data-act^="setIdle:"]').forEach(
    (el) =>
      (el.onclick = () => {
        cfg.mode = el.dataset.act.split(':')[1];
        if (cfg.mode === 'video' && !cfg.src && !cfg.mediaId && videos.length)
          a.mediaId.value = cfg.mediaId = videos[0].id;
        paint();
      }),
  );
  function setTimeoutSeconds(seconds) {
    cfg.seconds = seconds;
    if (seconds >= 5) {
      const after = preferredAfter > 0 && preferredAfter < seconds ? preferredAfter : defaultPromptAfter(seconds);
      a.promptAfter.value = after;
      cfg.promptAfter = a.usePrompt.checked ? after : 0;
    }
    paint();
  }
  form.querySelectorAll('[data-act^="delay:"]').forEach(
    (el) =>
      (el.onclick = () => {
        a.seconds.value = el.dataset.act.split(':')[1];
        setTimeoutSeconds(Number(a.seconds.value));
      }),
  );
  a.seconds.oninput = () => setTimeoutSeconds(Number(a.seconds.value));
  a.usePrompt.onchange = () => setTimeoutSeconds(Number(a.seconds.value));
  a.promptAfter.oninput = () => {
    preferredAfter = cfg.promptAfter = Number(a.promptAfter.value);
    paint();
  };
  a.mediaId.onchange = () => {
    cfg.mediaId = a.mediaId.value;
    paint();
  };
  a.tap.onchange = () => {
    cfg.tap = a.tap.value;
    paint();
  };
  a.sound.onchange = () => {
    cfg.sound = a.sound.checked;
    paint();
  };
  a.hint.oninput = () => {
    cfg.hint = a.hint.value;
    paint();
  };
  a.clip.onchange = () => {
    const file = a.clip.files[0];
    a.clip.value = '';
    if (!file) return;
    if (!['video/mp4', 'video/webm'].includes(file.type) || file.size > 104857600) {
      error.textContent = 'Choose an MP4 or WebM file up to 100 MB.';
      return;
    }
    if (loopUpload) URL.revokeObjectURL(cfg.src);
    loopUpload = file;
    cfg.src = URL.createObjectURL(file);
    cfg.filename = file.name;
    paint();
  };
  $('[data-act="resetLoop"]').onclick = () => {
    releaseLoop();
    attractEditor();
  };
  form.onsubmit = async (e) => {
    e.preventDefault();
    if (saveBtn.disabled) return;
    const attract = { ...cfg },
      original = show;
    form.inert = true;
    saveBtn.disabled = true;
    try {
      if (loopUpload) {
        const data = new FormData();
        data.append('media', loopUpload);
        const result = await post('upload', data);
        if (result.type !== 'video') throw Error('Please select a video.');
        attract.src = result.src;
      }
      if (form.isConnected && show === original) await save({ ...original, attract }, 'Attract loop saved');
    } catch (err) {
      error.textContent = err.message;
    } finally {
      form.inert = false;
      saveBtn.disabled = false;
    }
  };
  paint();
}
