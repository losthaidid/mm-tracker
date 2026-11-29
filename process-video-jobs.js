/* One account-scoped video export can run independently of the export dialog. */
(function (root) {
  'use strict';
  function install(a) {
    const $ = id => document.getElementById(id);
    let current;
    const canExport = () => a.ready() && !!a.owner() && (!a.can || a.can('processhub', 'export'));
    const generation = () => a.cloud?.()?.generation;
    const allowed = job =>
      canExport() && a.owner() === job.owner && generation() === job.generation;
    const running = job => job?.state === 'recording';
    function message(job) {
      if (job.state === 'ready') return 'Video ready';
      if (job.state === 'error') return job.error;
      if (job.seconds === null) return 'Paused · return to this browser tab to resume';
      return job.seconds === undefined
        ? 'Preparing video…'
        : 'Preparing video · ' + job.seconds + ' s of walkthrough left';
    }
    function downloadLink(job) {
      const link = document.createElement('a');
      link.className = 'ph-download-link';
      link.href = job.url;
      link.download = job.filename;
      link.textContent = 'Download video';
      link.addEventListener('click', event => {
        if (current !== job || !allowed(job)) event.preventDefault();
      });
      return link;
    }
    function form() {
      const target = $('processHubExport');
      return target?.closest('dialog')?.open &&
        target.elements.namedItem('format')?.value === 'video'
        ? target
        : null;
    }
    function paintForm() {
      const target = form();
      if (!target) return;
      const job = current?.processId === target.dataset.process ? current : null;
      const submit = target.querySelector('[type="submit"]');
      const dismiss = target.querySelector('[data-hub="close"]');
      submit.disabled = running(current);
      submit.textContent = job?.state === 'ready' ? 'Record again' : 'Record and download';
      dismiss.textContent = running(current) ? 'Continue in background' : 'Close';
      const status = $('processHubExportStatus');
      status.textContent = job
        ? message(job)
        : running(current)
          ? 'A video export is already running.'
          : '';
      const ready = $('processHubExportReady');
      if (job?.state === 'ready' && ready.querySelector('a')?.href !== job.url)
        ready.replaceChildren(downloadLink(job));
      else if (job?.state !== 'ready' && ready.firstChild) ready.replaceChildren();
    }
    function mount() {
      if (current && !allowed(current)) {
        clear();
        return;
      }
      const toolbar = $('hubToolbar');
      let bar = $('processVideoJob');
      if (!toolbar || !current) {
        bar?.remove();
        paintForm();
        return;
      }
      if (!bar) {
        bar = document.createElement('section');
        bar.id = 'processVideoJob';
        bar.className = 'ph-video-job hub-private-only';
        bar.setAttribute('aria-label', 'Process Hub video export');
        bar.innerHTML =
          '<div class="ph-video-job-text"><strong>Video export</strong><span class="hub-sensitive" data-ph-video-name></span>' +
          '<span role="status" data-ph-video-status></span></div>' +
          '<div class="ph-video-job-actions"><span data-ph-video-file></span><button type="button" data-ph-video-dismiss></button></div>';
        toolbar.after(bar);
        bar.querySelector('[data-ph-video-dismiss]').addEventListener('click', () => clear());
      }
      const name = bar.querySelector('[data-ph-video-name]');
      if (name.textContent !== current.name) name.textContent = current.name;
      const status = bar.querySelector('[data-ph-video-status]');
      const text = message(current);
      if (status.textContent !== text) status.textContent = text;
      const file = bar.querySelector('[data-ph-video-file]');
      if (current.state === 'ready' && file.querySelector('a')?.href !== current.url)
        file.replaceChildren(downloadLink(current));
      else if (current.state !== 'ready' && file.firstChild) file.replaceChildren();
      bar.querySelector('[data-ph-video-dismiss]').textContent = running(current)
        ? 'Cancel export'
        : 'Dismiss';
      paintForm();
    }
    function clear() {
      const job = current;
      current = null;
      if (job) {
        job.controller.abort();
        if (job.url) URL.revokeObjectURL(job.url);
      }
      mount();
    }
    async function start(process, options) {
      if (!canExport()) throw Error('Your account cannot export processes.');
      if (running(current)) return;
      clear();
      const job = {
        processId: process.id,
        name: process.name,
        owner: a.owner(),
        generation: generation(),
        controller: new AbortController(),
        state: 'recording',
      };
      current = job;
      mount();
      const alive = () => current === job && allowed(job) && !job.controller.signal.aborted;
      try {
        const file = await root.WorkHubProcessFiles.export(process, {
          ...options,
          format: 'video',
          signal: job.controller.signal,
          alive,
          progress(seconds) {
            if (!alive()) return;
            job.seconds = seconds;
            mount();
          },
        });
        if (!alive()) return;
        const label = process.name.replace(/[^a-z0-9._-]+/gi, '-').slice(0, 70) || 'Process';
        job.filename = label + '-process.' + (file.type.startsWith('video/mp4') ? 'mp4' : 'webm');
        job.url = URL.createObjectURL(file);
        job.state = 'ready';
        mount();
        const link = downloadLink(job);
        link.hidden = true;
        document.body.append(link);
        try {
          link.click();
        } catch {
          // The ready link remains available when automatic downloads are blocked.
        } finally {
          link.remove();
        }
      } catch (error) {
        if (!alive()) return;
        job.state = 'error';
        job.error = error.message || 'The video export failed.';
        mount();
      }
    }
    root.addEventListener('pagehide', event => {
      if (!event.persisted) clear();
    });
    return { start, mount, paintForm, clear };
  }
  root.WorkHubProcessVideoJobs = { install };
})(window);
