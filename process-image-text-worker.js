/* Local English text-line recognition. Only model assets are fetched. */
importScripts('./vendor/process-ocr/ort.wasm.min.js');

const asset = name => new URL('./vendor/process-ocr/' + name, self.location.href);
const inputHeight = 48;
let recognition;

async function fetchAsset(name) {
  const response = await fetch(asset(name));
  if (!response.ok) throw Error('Missing text recognition asset.');
  return response;
}

async function unpack(base, count) {
  const chunks = await Promise.all(
    Array.from({ length: count }, (_, i) =>
      fetchAsset(base + '.gz.part' + i).then(response => response.arrayBuffer())
    )
  );
  const stream = new Blob(chunks).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).arrayBuffer();
}

async function initialize() {
  const [wasm, model, dictionary] = await Promise.all([
    unpack('runtime.wasm', 2),
    unpack('english.onnx', 3),
    fetchAsset('english-dict.txt').then(response => response.text()),
  ]);
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.wasmPaths = { mjs: asset('ort-wasm-simd-threaded.mjs').href };
  ort.env.wasm.wasmBinary = wasm;
  const session = await ort.InferenceSession.create(model, { executionProviders: ['wasm'] });
  const chars = ['', ...dictionary.replace(/\r/g, '').replace(/\n$/, '').split('\n'), ' '];
  return { session, chars };
}

function decode(output, chars, index) {
  const [, time, classes] = output.dims;
  let text = '',
    previous = -1,
    count = 0,
    score = 0;
  for (let column = 0; column < time; column++) {
    const offset = (index * time + column) * classes;
    let best = 0;
    for (let c = 1; c < classes; c++)
      if (output.data[offset + c] > output.data[offset + best]) best = c;
    if (best && best !== previous) {
      text += chars[best] || '';
      score += output.data[offset + best];
      count++;
    }
    previous = best;
  }
  return {
    text: text.trim(),
    confidence: count ? Math.min(100, Math.round((100 * score) / count)) : 0,
  };
}

async function infer(lines, { session, chars }) {
  if (!lines.length) return [];
  const results = [];
  for (let start = 0; start < lines.length; start += 8) {
    const batch = lines.slice(start, start + 8);
    const width = Math.max(64, Math.ceil(Math.max(...batch.map(row => row.width)) / 16) * 16);
    const stride = width * inputHeight;
    const pixels = new Float32Array(batch.length * 3 * stride);
    batch.forEach(({ data, width: lineWidth }, index) => {
      for (let y = 0; y < inputHeight; y++)
        for (let x = 0; x < lineWidth; x++) {
          const position = index * 3 * stride + y * width + x;
          const value = data[y * lineWidth + x] / 127.5 - 1;
          pixels[position] = pixels[position + stride] = pixels[position + stride * 2] = value;
        }
    });
    const tensor = new ort.Tensor('float32', pixels, [batch.length, 3, inputHeight, width]);
    let output;
    try {
      const result = await session.run({ [session.inputNames[0]]: tensor });
      output = result[session.outputNames[0]];
      batch.forEach((_, index) => results.push(decode(output, chars, index)));
    } finally {
      output?.dispose();
      tensor.dispose();
    }
  }
  return results;
}

self.onmessage = async ({ data: { id, lines } }) => {
  try {
    recognition ||= initialize();
    const runtime = await recognition;
    self.postMessage({ id, results: lines ? await infer(lines, runtime) : null });
  } catch (error) {
    self.postMessage({ id, error: String(error.message || error) });
  }
};
