Process Hub loads these same-origin assets only when a diagram is imported.

- ONNX Runtime Web 1.23.2 supplies the WASM-only browser runtime and its module loader. See the MIT license and bundled dependency notices.
- PaddleOCR en_PP-OCRv5_mobile_rec supplies the English line recognizer. The Apache-2.0 ONNX conversion and dictionary are pinned to monkt/paddleocr-onnx revision 2642e188dee4f840ba5a52a18d0f9365f116f610. The original ONNX file has SHA-256 4e16deb22c4da6468bdca539b2cd3c8687825538b67109177c47d359ab994cd7.
- The numbered chunks reassemble gzip streams for the unmodified model and WASM binaries.
