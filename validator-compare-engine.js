/** Standalone, positional comparison of two independently uploaded files. */
(function (root) {
  'use strict';
  const text = value => String(value ?? '');
  function sheet(book, sheetIndex = 0, headerRow = 1) {
    const current = book?.sheets?.[sheetIndex];
    if (!current) throw Error('Choose a worksheet.');
    if (!Number.isInteger(headerRow) || headerRow < 1 || headerRow > current.rows.length)
      throw Error('Choose a header row within this worksheet.');
    const header = current.rows[headerRow - 1] || [];
    if (!header.some(value => text(value) !== '')) throw Error('The selected header row is empty.');
    let end = current.rows.length,
      width = header.length;
    while (end > headerRow && !(current.rows[end - 1] || []).some(value => text(value) !== ''))
      end--;
    const rows = current.rows.slice(headerRow, end);
    for (const row of rows) width = Math.max(width, row.length);
    while (
      width &&
      text(header[width - 1]) === '' &&
      !rows.some(row => text(row[width - 1]) !== '')
    )
      width--;
    const limits = root.WorkHubValidatorEngine.LIMITS;
    if (width > limits.columns || rows.length > limits.rows || rows.length * width > limits.cells)
      throw Error('Use up to 200 columns, 25,000 data rows and 5,000,000 cells per file.');
    return {
      sheet: current.name,
      headerRow,
      headers: Array.from({ length: width }, (_, i) => text(header[i])),
      rows,
    };
  }
  function selected(source, settings = {}) {
    const width = source.headers.length;
    let skipped;
    if ((settings.mode || 'count') === 'count') {
      const count = Number(settings.count ?? 0);
      if (settings.count === '' || !Number.isInteger(count) || count < 0 || count >= width)
        throw Error(
          'Enter a whole skip count from 0 to ' + (width - 1) + '. Keep at least one column.'
        );
      skipped = new Set(Array.from({ length: count }, (_, i) => i));
    } else if (settings.mode === 'checkboxes') {
      skipped = new Set(settings.skipped || []);
      if ([...skipped].some(i => !Number.isInteger(i) || i < 0 || i >= width))
        throw Error('Choose columns from the current worksheet.');
    } else throw Error('Choose a skip method.');
    const columns = Array.from({ length: width }, (_, i) => i).filter(i => !skipped.has(i));
    if (!columns.length) throw Error('Keep at least one column to compare.');
    return {
      ...source,
      columns,
      skipMode: settings.mode || 'count',
      skipped: [...skipped].sort((a, b) => a - b),
    };
  }
  function cell(report, row, column) {
    const pair = report.columns[column];
    if (!pair || !Number.isInteger(row) || row < 0 || row >= report.rowCount)
      throw Error('Choose a record and column from this comparison.');
    const hasA = row < report.a.rows.length && pair.a !== null,
      hasB = row < report.b.rows.length && pair.b !== null,
      a = hasA ? text(report.a.rows[row][pair.a]) : '',
      b = hasB ? text(report.b.rows[row][pair.b]) : '';
    return { a, b, hasA, hasB, match: hasA && hasB && a === b };
  }
  async function compare(a, b, { pause = () => Promise.resolve(), cancelled = () => false } = {}) {
    if (!a?.columns?.length || !b?.columns?.length)
      throw Error('Choose columns in both files first.');
    const columns = Array.from({ length: Math.max(a.columns.length, b.columns.length) }, (_, i) => {
      const ai = a.columns[i] ?? null,
        bi = b.columns[i] ?? null;
      return {
        a: ai,
        b: bi,
        aHeader: ai === null ? '' : a.headers[ai],
        bHeader: bi === null ? '' : b.headers[bi],
        differences: 0,
      };
    });
    const report = {
      a,
      b,
      columns,
      rowCount: Math.max(a.rows.length, b.rows.length),
      extraColumns: Math.abs(a.columns.length - b.columns.length),
      differentCells: 0,
      differentRows: 0,
      rowDifferences: new Uint16Array(Math.max(a.rows.length, b.rows.length)),
      generatedAt: new Date().toISOString(),
    };
    for (let row = 0; row < report.rowCount; row++) {
      if (!(row % 128)) {
        await pause();
        if (cancelled()) {
          const error = Error('Comparison cancelled.');
          error.name = 'AbortError';
          throw error;
        }
      }
      const rowA = a.rows[row],
        rowB = b.rows[row];
      for (let column = 0; column < columns.length; column++) {
        const pair = columns[column];
        if (
          !rowA ||
          !rowB ||
          pair.a === null ||
          pair.b === null ||
          text(rowA[pair.a]) !== text(rowB[pair.b])
        ) {
          report.rowDifferences[row]++;
          columns[column].differences++;
          report.differentCells++;
        }
      }
      if (report.rowDifferences[row]) report.differentRows++;
    }
    report.matchingRows = report.rowCount - report.differentRows;
    report.matchingCells = report.rowCount * columns.length - report.differentCells;
    report.match = !report.extraColumns && !report.differentRows;
    return report;
  }
  function possibleDuplicates(source, column) {
    if (!Number.isInteger(column) || column < 0 || column >= source.headers.length)
      throw Error('Choose a column to scan.');
    const entries = new Map();
    const normalize = value =>
      value
        .normalize('NFKC')
        .toLowerCase()
        .replace(/[^\p{L}\p{M}\p{N}]/gu, '');
    source.rows.forEach((row, index) => {
      const value = text(row[column]);
      const key = normalize(value);
      if (!key) return;
      const variants = entries.get(key) || new Map();
      const rows = variants.get(value) || [];
      rows.push(source.headerRow + index + 1);
      variants.set(value, rows);
      entries.set(key, variants);
    });
    const pairs = [];
    const group = variants => [...variants].map(([value, rows]) => ({ value, rows }));
    const cap = 400;
    for (const [key, variants] of entries) {
      if (variants.size > 1 || [...variants.values()].some(rows => rows.length > 1)) {
        pairs.push({
          id: JSON.stringify([key]),
          reason:
            variants.size > 1
              ? 'Matches after ignoring case, spaces and punctuation'
              : 'Exact repeated value',
          groups: [group(variants)],
        });
        if (pairs.length > cap) return { pairs: pairs.slice(0, cap), limited: true, fuzzy: false };
      }
    }
    const keys = [...entries.keys()].filter(key => /^\p{L}[\p{L}\p{M}\p{N}]{3,59}$/u.test(key));
    // Index each one-letter deletion once. Equal signatures identify substitutions; exact
    // neighbors identify insertions and deletions. Numeric-only IDs retain leading zeros.
    if (keys.length > 8000) return { pairs, limited: false, fuzzy: false };
    const actual = new Set(keys);
    const signatures = new Map();
    const seen = new Set();
    function add(a, b) {
      if (a === b) return;
      const id = JSON.stringify([a, b].sort());
      if (seen.has(id)) return;
      seen.add(id);
      pairs.push({
        id,
        reason: 'One-letter spelling difference',
        groups: [group(entries.get(a)), group(entries.get(b))],
      });
    }
    for (const key of keys) {
      const chars = [...key];
      for (let i = 0; i < chars.length; i++) {
        const before = chars.slice(0, i).join('');
        const after = chars.slice(i + 1).join('');
        const deletion = before + after;
        if (actual.has(deletion)) add(key, deletion);
        const signature = i + ':' + deletion;
        const matches = signatures.get(signature) || [];
        for (const match of matches) {
          add(key, match);
          if (pairs.length > cap) break;
        }
        matches.push(key);
        signatures.set(signature, matches);
        if (i + 1 < chars.length) {
          const swap = before + chars[i + 1] + chars[i] + chars.slice(i + 2).join('');
          if (actual.has(swap)) add(key, swap);
        }
        if (pairs.length > cap) return { pairs: pairs.slice(0, cap), limited: true, fuzzy: true };
      }
    }
    return { pairs, limited: false, fuzzy: true };
  }
  root.WorkHubValidatorCompareEngine = Object.freeze({
    sheet,
    selected,
    cell,
    compare,
    possibleDuplicates,
  });
})(window);
