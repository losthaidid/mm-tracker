/* Encode the shared Process Hub scene off the page's repaint schedule. */
'use strict';
self.window = self;
importScripts(
  './rehearsal-engine.js?v=20261208-drafts-1',
  './process-canvas-art.js?v=20261208-drafts-1',
  './process-hub-files.js?v=20261208-drafts-1'
);

const unsigned = (value, length = Math.max(1, Math.ceil(Math.log2(value + 1) / 8))) => {
  const bytes = new Uint8Array(length);
  for (let i = length - 1; i >= 0; i--) {
    bytes[i] = value % 256;
    value = Math.floor(value / 256);
  }
  return bytes;
};
const utf8 = new TextEncoder();
function element(id, ...parts) {
  const body = new Blob(parts);
  let width = 1;
  while (body.size >= 128 ** width - 1) width++;
  return new Blob([unsigned(id), unsigned(128 ** width + body.size, width), body]);
}
const integer = (id, value) => element(id, unsigned(value));
const string = (id, value) => element(id, utf8.encode(value));
function double(id, value) {
  const bytes = new Uint8Array(8);
  new DataView(bytes.buffer).setFloat64(0, value);
  return element(id, bytes);
}

// A single VP8 track. Each key frame starts a cluster and receives a cue, so
// players can seek to later steps without decoding from the beginning.
function webm({ width, height, frameRate, maxBytes }) {
  const clusters = [];
  let current,
    payloadBytes = 0;
  function append(chunk) {
    const time = Math.round(chunk.timestamp / 1000);
    if (!current || chunk.type === 'key') {
      current = { time, parts: [integer(0xe7, time)] };
      clusters.push(current);
    }
    const relative = time - current.time;
    const bytes = new Uint8Array(chunk.byteLength);
    chunk.copyTo(bytes);
    payloadBytes += bytes.byteLength;
    if (payloadBytes > maxBytes)
      throw Error('This video is too large. Choose a shorter route or faster playback speed.');
    current.parts.push(
      element(
        0xa3,
        new Uint8Array([0x81, relative >> 8, relative & 255, chunk.type === 'key' ? 0x80 : 0]),
        bytes
      )
    );
  }
  function finish(duration) {
    if (!clusters.length) throw Error('No video frames were encoded.');
    const header = element(
      0x1a45dfa3,
      integer(0x4286, 1),
      integer(0x42f7, 1),
      integer(0x42f2, 4),
      integer(0x42f3, 8),
      string(0x4282, 'webm'),
      integer(0x4287, 2),
      integer(0x4285, 2)
    );
    const info = element(
      0x1549a966,
      integer(0x2ad7b1, 1000000),
      double(0x4489, duration),
      string(0x4d80, 'WorkHub'),
      string(0x5741, 'WorkHub')
    );
    const tracks = element(
      0x1654ae6b,
      element(
        0xae,
        integer(0xd7, 1),
        integer(0x73c5, 1),
        integer(0x83, 1),
        integer(0x9c, 0),
        string(0x86, 'V_VP8'),
        integer(0x23e383, Math.round(1e9 / frameRate)),
        element(0xe0, integer(0xb0, width), integer(0xba, height))
      )
    );
    const seekCues = position =>
      element(
        0x114d9b74,
        element(
          0x4dbb,
          element(0x53ab, unsigned(0x1c53bb6b)),
          element(0x53ac, unsigned(position, 8))
        )
      );
    let offset = seekCues(0).size + info.size + tracks.size;
    const cues = [];
    const blocks = clusters.map(({ time, parts }) => {
      const cluster = element(0x1f43b675, ...parts);
      cues.push(
        element(0xbb, integer(0xb3, time), element(0xb7, integer(0xf7, 1), integer(0xf1, offset)))
      );
      offset += cluster.size;
      return cluster;
    });
    const file = new Blob(
      [
        header,
        element(
          0x18538067,
          seekCues(offset),
          info,
          tracks,
          ...blocks,
          element(0x1c53bb6b, ...cues)
        ),
      ],
      { type: 'video/webm' }
    );
    if (file.size > maxBytes) throw Error('This video exceeds the export size limit.');
    return file;
  }
  return { append, finish };
}

async function encode({ process, options }) {
  if (
    typeof VideoEncoder !== 'function' ||
    typeof VideoFrame !== 'function' ||
    typeof OffscreenCanvas !== 'function'
  ) {
    postMessage({ type: 'unsupported' });
    return;
  }
  const files = self.WorkHubProcessFiles;
  const { width, height, frameRate } = files.videoSettings;
  const canvas = new OffscreenCanvas(width, height);
  const scene = files.videoScene(process, canvas, {
    ...options,
    images: await files.loadScreens(process),
  });
  const config = {
    codec: 'vp8',
    width,
    height,
    bitrate: scene.bitrate,
    framerate: frameRate,
    latencyMode: 'quality',
  };
  const supported = await VideoEncoder.isConfigSupported(config).catch(() => null);
  if (!supported?.supported) {
    postMessage({ type: 'unsupported' });
    return;
  }
  const writer = webm(files.videoSettings);
  let failure;
  const encoder = new VideoEncoder({
    output(chunk) {
      if (failure) return;
      try {
        writer.append(chunk);
      } catch (error) {
        failure = error;
      }
    },
    error(error) {
      failure = error;
    },
  });
  try {
    encoder.configure(config);
    const count = Math.ceil((scene.total * frameRate) / 1000);
    let reported = -1;
    for (let i = 0; i < count; i++) {
      if (failure) throw failure;
      const time = (i * 1000) / frameRate;
      const start = Math.round(time * 1000);
      const end = Math.round(((i + 1) * 1e6) / frameRate);
      scene.draw(time);
      const frame = new VideoFrame(canvas, { timestamp: start, duration: end - start });
      try {
        encoder.encode(frame, { keyFrame: i % (frameRate * 2) === 0 });
      } finally {
        frame.close();
      }
      // Limit pending frames so long recordings do not accumulate unencoded canvases.
      if (encoder.encodeQueueSize >= 5) await encoder.flush();
      const seconds = Math.ceil((scene.total - time) / 1000);
      if (seconds !== reported) {
        reported = seconds;
        postMessage({ type: 'progress', seconds });
      }
    }
    await encoder.flush();
    if (failure) throw failure;
    postMessage({ type: 'done', file: writer.finish((count * 1000) / frameRate) });
  } finally {
    if (encoder.state !== 'closed') encoder.close();
  }
}
self.onmessage = ({ data }) => {
  void encode(data).catch(error =>
    postMessage({
      type: 'error',
      message: error.message || 'The browser could not encode the video.',
    })
  );
};
