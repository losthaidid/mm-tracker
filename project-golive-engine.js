/** Import and validate project-owned Go-Live issue records without losing extra columns. */
(function (root) {
  'use strict';
  const FIELDS = Object.freeze([
    ['title', 'Issue / summary'],
    ['reference', 'Issue ID / reference'],
    ['description', 'Details'],
    ['status', 'Status'],
    ['priority', 'Priority'],
    ['owner', 'Owner / responsible person'],
    ['reported', 'Reported date'],
    ['resolution', 'Resolution / remarks'],
  ]);
  const LIMITS = Object.freeze({
    issues: 2000,
    columns: 200,
    text: 32000,
    title: 500,
    header: 500,
  });
  const SUB_STATUSES = ['Not started', 'In Progress', 'Blocked', 'Completed'];
  const SUB_TYPES = ['Project', 'Ticket', 'Custom'];
  const aliases = {
    title: [
      'issue',
      'issue description',
      'issue summary',
      'problem',
      'problem description',
      'summary',
      'title',
      'description',
    ],
    reference: [
      'issue id',
      'issue id reference',
      'issue reference',
      'issue no',
      'issue number',
      'id',
      'reference',
      'ref',
      'ticket',
      'ticket id',
    ],
    description: ['details', 'issue details', 'description', 'problem details', 'impact'],
    status: ['status', 'issue status', 'current status'],
    priority: ['priority', 'severity', 'urgency'],
    owner: ['owner', 'assigned to', 'assignee', 'responsible', 'responsible person'],
    reported: ['reported', 'reported date', 'date reported', 'date raised', 'raised date', 'date'],
    resolution: ['resolution', 'solution', 'remarks', 'comments', 'outcome', 'action taken'],
  };
  const normal = x =>
    String(x ?? '')
      .trim()
      .toLowerCase()
      .replace(/[_\-./]+/g, ' ')
      .replace(/\s+/g, ' ');
  const letter = index => {
    let out = '';
    for (index++; index; index = Math.floor((index - 1) / 26))
      out = String.fromCharCode(65 + ((index - 1) % 26)) + out;
    return out;
  };
  function columns(sheet, headerRow) {
    if (
      !sheet ||
      !Array.isArray(sheet.rows) ||
      !Number.isInteger(headerRow) ||
      headerRow < 1 ||
      headerRow > sheet.rows.length
    )
      throw Error('Choose a header row within the uploaded file.');
    const width = sheet.rows.reduce((n, row) => Math.max(n, row?.length || 0), sheet.width || 0);
    if (!width) throw Error('The file has no columns.');
    if (width > LIMITS.columns) throw Error('The issue import supports up to 200 columns.');
    return Array.from({ length: width }, (_, i) => ({
      index: i,
      letter: letter(i),
      header: String(sheet.rows[headerRow - 1]?.[i] ?? ''),
      label: String(sheet.rows[headerRow - 1]?.[i] ?? '').trim() || 'Column ' + letter(i),
    }));
  }
  function suggest(cols) {
    const used = new Set(),
      map = {};
    for (const [field] of FIELDS) {
      let found = -1;
      for (const alias of aliases[field]) {
        found = cols.findIndex(c => !used.has(c.index) && normal(c.header) === alias);
        if (found >= 0) break;
      }
      map[field] = found;
      if (found >= 0) used.add(found);
    }
    if (cols.length === 1 && !used.size) map.title = 0;
    return map;
  }
  function textSheet(text, kind = 'auto', name = 'Pasted issues') {
    const value = String(text ?? '').replace(/^\uFEFF/, '');
    if (!value.trim()) throw Error('Paste or upload at least one issue.');
    if (value.length > 20000000) throw Error('Use a text list below 20 million characters.');
    const table = kind === 'table' || (kind === 'auto' && value.includes('\t'));
    const rows = table
      ? root.WorkHubValidatorEngine.parseCSV(value, value.includes('\t') ? '\t' : '')
      : value
          .split(/\r\n|\n|\r/)
          .filter(line => line.trim())
          .map(line => [line]);
    if (!table) rows.unshift(['Issue']);
    if (rows.length > 25001) throw Error('A source file can contain up to 25,000 issue rows.');
    if (rows.length < 2) throw Error('Add at least one issue after the header row.');
    return { name, rows, width: rows.reduce((n, r) => Math.max(n, r.length), 0) };
  }
  const referenceKey = value => value.trim().toLowerCase();
  function mergeExtras(extras, columns, row) {
    if (!columns.length) return extras;
    const merged = extras.slice();
    const byHeader = new Map();
    for (const [index, { header }] of extras.entries()) {
      if (!byHeader.has(header)) byHeader.set(header, []);
      byHeader.get(header).push(index);
    }
    let changed = false;
    for (const { label: header, index, occurrence } of columns) {
      const value = String(row?.[index] ?? '');
      if (!value.trim()) continue;
      if (!byHeader.has(header)) byHeader.set(header, []);
      const positions = byHeader.get(header);
      // Keep the position of a later duplicate header even when an earlier cell is blank.
      while (positions.length <= occurrence) {
        positions.push(merged.length);
        merged.push({ header, value: '' });
      }
      const position = positions[occurrence];
      if (merged[position].value !== value) {
        merged[position] = { header, value };
        changed = true;
      }
    }
    return changed ? merged : extras;
  }
  function importRows(sheet, headerRow, map, uid, existing = []) {
    const cols = columns(sheet, headerRow),
      used = new Set(),
      mapped = [];
    for (const [field] of FIELDS) {
      const index = Number(map[field]);
      if (index === -1) continue;
      if (!Number.isInteger(index) || !cols[index])
        throw Error('Choose a valid column for ' + field + '.');
      if (used.has(index)) throw Error('Each imported column can only be mapped once.');
      used.add(index);
      mapped.push([field, index]);
    }
    if (map.title < 0 && map.reference < 0)
      throw Error('Map Issue / summary for new issues or Issue ID / reference for updates.');
    const records = existing.slice(),
      emptyRows = [],
      missing = [],
      existingRefs = new Map(),
      sourceRefs = new Map(),
      headerCounts = new Map();
    const extraColumns = cols
      .filter(col => !used.has(col.index))
      .map(col => {
        const occurrence = headerCounts.get(col.label) || 0;
        headerCounts.set(col.label, occurrence + 1);
        return { ...col, occurrence };
      });
    for (const [index, issue] of existing.entries()) {
      const key = referenceKey(issue.reference);
      if (key) existingRefs.set(key, existingRefs.has(key) ? null : index);
    }
    let added = 0,
      updated = 0,
      unchanged = 0;
    for (let i = headerRow; i < sheet.rows.length; i++) {
      const row = sheet.rows[i],
        sourceRow = i + 1;
      if (!row?.some(value => String(value ?? '').trim())) {
        emptyRows.push(sourceRow);
        continue;
      }
      const reference = String(row[map.reference] ?? '').trim();
      const key = referenceKey(reference),
        index = existingRefs.get(key);
      if (key) {
        if (sourceRefs.has(key))
          throw Error(
            `The same Issue ID appears on source rows ${sourceRefs.get(key)} and ${sourceRow}. Keep one row per Issue ID in the import.`
          );
        sourceRefs.set(key, sourceRow);
        if (index === null)
          throw Error(
            `The Issue ID on source row ${sourceRow} matches more than one existing issue. Give those issues distinct references before importing.`
          );
      }
      const previous = records[index];
      const record = previous
        ? { ...previous }
        : { id: uid(), ...Object.fromEntries(FIELDS.map(([field]) => [field, ''])), extras: [] };
      let changed = false;
      for (const [field, column] of mapped) {
        if (previous && field === 'reference') continue;
        const value = field === 'reference' ? reference : String(row[column] ?? '');
        if (value.trim() && value !== record[field]) {
          record[field] = value;
          changed = true;
        }
      }
      if (!record.title.trim()) {
        missing.push(sourceRow);
        continue;
      }
      const extras = mergeExtras(record.extras, extraColumns, row);
      if (!previous) {
        record.extras = extras;
        records.push(record);
        added++;
      } else if (changed || extras !== previous.extras) {
        record.extras = extras;
        records[index] = record;
        updated++;
      } else unchanged++;
      if (records.length > LIMITS.issues)
        throw Error('This project can hold up to 2,000 Go-Live issues. Import fewer new issues.');
    }
    if (missing.length)
      throw Error(
        'New issues need an Issue / summary. It is blank on source row' +
          (missing.length > 1 ? 's ' : ' ') +
          missing.slice(0, 10).join(', ') +
          (missing.length > 10 ? ' and more' : '') +
          '. Choose a filled column or update the source.'
      );
    if (!added && !updated && !unchanged) throw Error('No issue rows were found after the header.');
    validateIssues(records);
    return { records, emptyRows, added, updated, unchanged };
  }
  function validText(value, max) {
    return (
      typeof value === 'string' &&
      value.length <= max &&
      !/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(value)
    );
  }
  function validateIssues(issues) {
    if (!Array.isArray(issues) || issues.length > LIMITS.issues)
      throw Error('A project can hold up to 2,000 Go-Live issues.');
    const ids = new Set();
    for (const issue of issues) {
      if (!issue || !validText(issue.id, 100) || !issue.id || ids.has(issue.id))
        throw Error('Check the Go-Live issue IDs.');
      ids.add(issue.id);
      for (const [field] of FIELDS)
        if (!validText(issue[field], field === 'title' ? LIMITS.title : LIMITS.text))
          throw Error('Check the Go-Live issue ' + field + ' field length or characters.');
      if (!issue.title.trim()) throw Error('Every Go-Live issue needs an issue or summary.');
      if (issue.resolvedDate !== undefined && !root.WorkHubReminders?.validDate(issue.resolvedDate))
        throw Error('Check the date the Go-Live issue was resolved.');
      if (
        issue.linkedTaskId !== undefined &&
        (!validText(issue.linkedTaskId, 100) || !issue.linkedTaskId)
      )
        throw Error('Check the linked Go-Live task.');
      if (issue.dueDate && !root.WorkHubReminders?.validDate(issue.dueDate))
        throw Error('Choose a valid Go-Live issue due date.');
      if (issue.subItems !== undefined) validateSubItems(issue.subItems);
      if (
        !Array.isArray(issue.extras) ||
        issue.extras.length > LIMITS.columns ||
        issue.extras.some(
          x => !x || !validText(x.header, LIMITS.header) || !validText(x.value, LIMITS.text)
        )
      )
        throw Error('Check the additional issue columns and their values.');
    }
  }
  function validateSubItems(items) {
    if (!Array.isArray(items) || items.length > 500)
      throw Error('Each Go-Live issue supports up to 500 sub-items.');
    const ids = new Set();
    for (const sub of items) {
      if (
        !sub ||
        !validText(sub.id, 100) ||
        !sub.id ||
        ids.has(sub.id) ||
        !validText(sub.title, LIMITS.title) ||
        !sub.title.trim() ||
        !SUB_STATUSES.includes(sub.status) ||
        (sub.taskType && !SUB_TYPES.includes(sub.taskType)) ||
        !validText(sub.remarks ?? '', 32767) ||
        !validText(sub.feedback ?? '', 32767) ||
        !validText(sub.owner ?? '', 200) ||
        (sub.dueDate && !root.WorkHubReminders?.validDate(sub.dueDate))
      )
        throw Error('Check the Go-Live sub-item title, status, type, and notes.');
      ids.add(sub.id);
    }
  }
  function validate(state) {
    for (const p of state.projects || []) {
      if (p.goLiveIssues !== undefined) validateIssues(p.goLiveIssues);
      if (p.goLiveStatuses !== undefined) validateStatuses(p.goLiveStatuses);
    }
  }
  const statusKey = status => status.trim().replace(/\s+/g, ' ').toLowerCase();
  const fixedGroup = status =>
    ['open', 'in progress', 'blocked', 'resolved'].includes(statusKey(status));
  function validateStatuses(rows) {
    if (!Array.isArray(rows) || rows.length > 200) throw Error('Use up to 200 status definitions.');
    const seen = new Set();
    for (const row of rows) {
      if (
        !validText(row?.name, 120) ||
        !row.name.trim() ||
        !/^#[a-f0-9]{6}$/i.test(row.color) ||
        !['open', 'progress', 'resolved', 'other'].includes(row.group)
      )
        throw Error('Enter a status name, colour and group.');
      const key = statusKey(row.name);
      if (seen.has(key)) throw Error('Use each status name only once.');
      if (fixedGroup(key) && row.group !== category(key))
        throw Error('Open, In progress, Blocked and Resolved use fixed task groups.');
      seen.add(key);
    }
  }
  function definition(status, definitions) {
    if (!definitions?.length) return;
    const key = statusKey(status);
    return definitions.find(row => statusKey(row.name) === key);
  }
  function category(status, definitions) {
    return definition(status, definitions)?.group ?? defaultCategory(status);
  }
  function defaultCategory(status) {
    const x = normal(status);

    if (['closed', 'resolved', 'complete', 'completed', 'done', 'fixed'].includes(x))
      return 'resolved';
    if (
      [
        'in progress',
        'working',
        'ongoing',
        'investigating',
        'testing',
        'development',
        'uat',
        'pending review',
      ].includes(x)
    )
      return 'progress';
    if (['open', 'new', 'pending', 'blocked', 'on hold', 'not started'].includes(x)) return 'open';
    return 'other';
  }
  function metrics(issues, definitions) {
    const m = { total: issues.length, open: 0, progress: 0, resolved: 0, other: 0 };
    for (const issue of issues) m[category(issue.status, definitions)]++;
    return m;
  }
  function statusCounts(issues) {
    const totals = new Map();
    for (const issue of issues) {
      const status = issue.status.trim().replace(/\s+/g, ' ');
      const key = status.toLowerCase();
      if (!totals.has(key)) totals.set(key, { status, count: 0 });
      totals.get(key).count++;
    }
    return [...totals.values()].sort(
      (a, b) => Number(!a.status) - Number(!b.status) || a.status.localeCompare(b.status)
    );
  }
  root.WorkHubGoLiveIssuesEngine = Object.freeze({
    FIELDS,
    LIMITS,
    SUB_STATUSES,
    SUB_TYPES,
    columns,
    suggest,
    textSheet,
    importRows,
    validateIssues,
    validate,
    category,
    definition,
    validateStatuses,
    fixedGroup,
    statusKey,
    metrics,
    statusCounts,
    letter,
  });
})(typeof window === 'undefined' ? globalThis : window);
