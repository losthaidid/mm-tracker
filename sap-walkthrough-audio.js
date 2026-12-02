/* Instrumental listening for the SAP walkthrough player. */
(function (root) {
  'use strict';

  const tracks = {
    lofi: 'Soft lo-fi · Paper lanterns',
    piano: 'Quiet electric piano',
    ambient: 'Ambient pads · Moonlit tide',
  };
  function install(changed) {
    let context,
      voice,
      output,
      track,
      starting,
      generation = 0,
      error = '';
    function volume(value) {
      if (output)
        output.gain.setTargetAtTime((Number(value) / 100) * 0.5, context.currentTime, 0.06);
    }
    function stop() {
      generation++;
      starting = false;
      try {
        voice?.stop();
      } catch {}
      voice?.disconnect();
      output?.disconnect();
      if (context && context.state !== 'closed') void context.close().catch(() => {});
      context = voice = output = track = null;
      changed();
    }
    async function start(id, level) {
      if (!Object.hasOwn(tracks, id)) return;
      stop();
      error = '';
      starting = true;
      const token = generation;
      changed();
      try {
        const Audio = root.AudioContext || root.webkitAudioContext;
        if (!Audio) throw Error('Audio is unavailable in this browser.');
        context = new Audio();
        // Resume immediately while the click or select still carries user activation.
        await context.resume();
        if (token !== generation) return;
        voice = context.createBufferSource();
        voice.buffer =
          id === 'ambient'
            ? root.WorkHubRestAudio.createBuffer(context, 'tide')
            : root.WorkHubLofi.createBuffer(
                context,
                id === 'piano' ? 'bluehour' : 'lantern',
                id === 'piano'
              );
        output = context.createGain();
        output.gain.value = 0;
        voice.loop = true;
        voice.connect(output);
        output.connect(context.destination);
        track = id;
        voice.start();
        volume(level);
      } catch (err) {
        if (token !== generation) return;
        error = err.message || 'Music could not play. Try pressing Play music again.';
        stop();
      } finally {
        if (token === generation) {
          starting = false;
          changed();
        }
      }
    }
    return {
      start,
      stop,
      volume,
      pause(value) {
        if (!voice || !context) return;
        if (value && context.state === 'running') void context.suspend().catch(() => {});
        else if (!value && context.state === 'suspended') void context.resume().catch(() => {});
      },
      status: () => ({ track, starting, error }),
      clearError() {
        error = '';
      },
    };
  }
  root.WorkHubSapWalkthroughAudio = { tracks, install };
})(window);
