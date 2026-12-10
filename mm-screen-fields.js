/** Knowledge reader for SAP ECC screen fields and illustrated field locations. */
(function (root) {
  'use strict';

  const { groups, sources } = root.WorkHubMmScreenFieldsData;
  const codes = new Map(
    groups.flatMap(group => [group.code, ...group.aliases].map(code => [code, group]))
  );
  const displayOnly = new Set([
    'ME23N',
    'ME53N',
    'MIR4',
    'MM03',
    'ME13',
    'ME03',
    'MEQ3',
    'ME33K',
    'ME33L',
    'MI03',
    'MI06',
  ]);
  const poTechnical = {
    'document-type': 'EKKO-BSART',
    vendor: 'EKKO-LIFNR',
    'purch-org': 'EKKO-EKORG',
    'purch-group': 'EKKO-EKGRP',
    'account-category': 'EKPO-KNTTP',
    'item-category': 'EKPO-PSTYP',
    material: 'EKPO-MATNR',
    'material-group': 'EKPO-MATKL',
    quantity: 'EKPO-MENGE',
    'goods-receipt': 'EKPO-WEPOS',
    'gr-nonvaluated': 'EKPO-WEUNB',
    'delivery-completed': 'EKPO-ELIKZ',
    'under-tolerance': 'EKPO-UNTTO',
    'over-tolerance': 'EKPO-UEBTO',
    'unlimited-over': 'EKPO-UEBTK',
    'invoice-receipt': 'EKPO-REPOS',
    'gr-based-iv': 'EKPO-WEBRE',
    'final-invoice': 'EKPO-EREKZ',
    'gl-account': 'EKKN-SAKTO',
    'cost-center': 'EKKN-KOSTL',
  };
  const technical = (group, field) => (group.code === 'ME21N' ? poTechnical[field.key] || '' : '');
  const esc = value =>
    String(value ?? '').replace(
      /[&<>"']/g,
      char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]
    );
  const fold = value =>
    String(value)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  const entries = groups.flatMap(group =>
    group.fields.map(field => ({
      group,
      field,
      id: group.code + '/' + field.key,
      searchText: fold(
        [
          group.code,
          ...group.aliases,
          group.title,
          group.area,
          field.key,
          field.name,
          field.path,
          technical(group, field),
          field.config.setting,
          field.config.detail,
          field.purpose,
          field.followOn,
        ].join(' ')
      ),
    }))
  );
  const caption = value => (typeof value === 'boolean' ? (value ? 'Checked' : 'Clear') : value);

  function find(code, query) {
    const terms = fold(query).split(' ').filter(Boolean);
    return entries.filter(
      entry =>
        (!code || entry.group === codes.get(code)) &&
        terms.every(term => entry.searchText.includes(term))
    );
  }

  function choice(code, title, selected) {
    return (
      '<option value="' +
      esc(code) +
      '"' +
      (code === selected ? ' selected' : '') +
      '>' +
      esc(title) +
      '</option>'
    );
  }

  function graphic(title, code, field, visible, compact) {
    const width = compact ? 390 : 720;
    const rowHeight = compact ? 58 : 47;
    const rowsStart = compact ? 85 : 94;
    const inset = compact ? 12 : 29;
    const fieldX = inset + 15;
    const height = rowsStart + visible.length * rowHeight + 12;
    const text = (x, y, label, style) => `<text x="${x}" y="${y}" ${style}>${esc(label)}</text>`;
    const shorten = (value, size) =>
      value.length <= size ? value : value.slice(0, size - 1) + '…';
    const rows = visible
      .map((item, i) => {
        const top = rowsStart + i * rowHeight;
        const current = item === field;
        const font = compact ? 15 : 18;
        const valueX = compact ? fieldX : 385;
        const valueY = compact ? top + 42 : top + 26;
        const box = typeof item.value === 'boolean';
        const check = box
          ? `<rect x="${valueX}" y="${valueY - 13}" width="15" height="15" rx="4"
        fill="${item.value ? '#176638' : '#ffffff'}" stroke="#176638"/>` +
            (item.value
              ? `<path d="M${valueX + 4} ${valueY - 6}l3 3 5-6" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"/>`
              : '')
          : '';
        return `<rect x="${inset}" y="${top}" width="${width - inset * 2}" height="${rowHeight - 5}" rx="8"
        fill="${current ? '#e2f5e8' : '#f8fbfc'}" stroke="${current ? '#338953' : '#dde7eb'}"
        stroke-width="${current ? 2 : 1}"/>${
          current
            ? `<rect x="${inset + 5}" y="${top + 5}" width="4"
          height="${rowHeight - 15}" rx="2" fill="#237446"/>`
            : ''
        }
        ${text(
          fieldX,
          top + (compact ? 20 : 26),
          shorten(item.name, compact ? 43 : 35),
          `font-size="${font}" font-weight="${current ? '750' : '550'}" fill="#183642"`
        )}
        ${check}${text(
          valueX + (box ? 23 : 0),
          valueY,
          shorten(caption(item.value), compact ? 41 : 32),
          `font-size="${font - 1}" fill="${current ? '#155533' : '#435e6e'}"`
        )}`;
      })
      .join('');
    const label =
      code +
      ', ' +
      field.path +
      ', ' +
      field.name +
      ' highlighted. Example value ' +
      caption(field.value);
    return `<svg class="mmf-diagram-${compact ? 'compact' : 'wide'}" viewBox="0 0 ${width} ${height}"
      role="img" aria-label="${esc(label)}" xmlns="http://www.w3.org/2000/svg" font-family="system-ui, sans-serif">
      <rect width="${width}" height="${height}" rx="13" fill="#edf5f5"/>
      <rect width="${width}" height="48" rx="13" fill="#163c42"/>
      <path d="M0 39h${width}v9H0z" fill="#163c42"/>
      ${text(inset, 31, code, 'font-size="19" font-weight="800" fill="#d2f8dc"')}
      ${text(
        compact ? 91 : 132,
        31,
        shorten(title, compact ? 31 : 48),
        `font-size="${compact ? 16 : 19}" font-weight="650" fill="#ffffff"`
      )}
      ${text(inset, 72, field.path, `font-size="${compact ? 14 : 17}" font-weight="700" fill="#2e5157"`)}
      ${rows}</svg>`;
  }

  function illustration(group, field, code) {
    const neighbors = group.fields.filter(other => other.path === field.path);
    const index = neighbors.indexOf(field);
    const start = Math.max(0, Math.min(index - 2, neighbors.length - 5));
    const visible = neighbors.slice(start, start + 5);
    return (
      '<figure class="mmf-figure">' +
      graphic(group.title, code, field, visible, false) +
      graphic(group.title, code, field, visible, true) +
      '<figcaption>Field locator illustration · Example values</figcaption></figure>'
    );
  }

  function settingsLinks(setting, code) {
    const matches = [...new Set(setting.match(/\b[A-Z][A-Z0-9]{3,4}\b/g) || [])].filter(
      key => key !== code && codes.get(key)?.area === 'Configuration'
    );
    return matches.length
      ? '<div class="mmf-setting-links">' +
          matches
            .map(
              key =>
                '<button type="button" data-mmf-code="' + key + '">Open ' + key + ' fields</button>'
            )
            .join('') +
          '</div>'
      : '';
  }

  function relatedLinks(group, field) {
    return [...new Set([...field.refs, ...group.refs])]
      .map(key => {
        const [title, url] = sources[key];
        return (
          '<li><a href="' +
          esc(url) +
          '" target="_blank" rel="noopener noreferrer">' +
          esc(title) +
          '</a></li>'
        );
      })
      .join('');
  }

  function detail(entry, code) {
    if (!entry)
      return '<div class="mmf-empty"><h3>No matching fields</h3><p>Try a field name, transaction code, or setting such as Delivery Completed, OME9 or M7 433.</p></div>';
    const { group, field } = entry;
    const effectiveCode = code || group.code;
    const dataField = technical(group, field);
    return (
      '<article class="mmf-article" aria-labelledby="mmfFieldName">' +
      '<div class="mmf-location"><code>' +
      esc(effectiveCode) +
      '</code><span>' +
      esc(field.path) +
      '</span>' +
      (dataField ? '<span class="mmf-tech">' + esc(dataField) + '</span>' : '') +
      '</div>' +
      '<h3 id="mmfFieldName" tabindex="-1">' +
      esc(field.name) +
      '</h3><p class="mmf-purpose">' +
      esc(field.purpose) +
      '</p>' +
      (displayOnly.has(effectiveCode)
        ? '<p class="mmf-mode">Display transaction. The notes below describe the underlying field and its follow-on behavior.</p>'
        : '') +
      illustration(group, field, effectiveCode) +
      '<section class="mmf-follow"><h4>What happens next?</h4><p>' +
      esc(field.followOn) +
      '</p></section>' +
      '<section class="mmf-config"><h4>Configuration and defaults</h4><p class="mmf-setting">' +
      esc(field.config.setting) +
      '</p><p>' +
      esc(field.config.detail) +
      '</p>' +
      settingsLinks(field.config.setting, effectiveCode) +
      '</section>' +
      '<details class="mmf-sources"><summary>SAP references</summary><ul>' +
      relatedLinks(group, field) +
      '</ul></details></article>'
    );
  }

  function nav(results, selected, code) {
    const sections = new Map();
    for (const entry of results) {
      const label = (code ? '' : entry.group.code + ' · ') + entry.field.path;
      if (!sections.has(label)) sections.set(label, []);
      sections.get(label).push(entry);
    }
    return [...sections]
      .map(
        ([label, fields]) =>
          '<div class="mmf-field-group">' +
          '<h4>' +
          esc(label) +
          '</h4>' +
          fields
            .map(
              ({ id, field }) =>
                '<button type="button" data-mmf-field="' +
                esc(id) +
                '" aria-pressed="' +
                (selected === id) +
                '">' +
                esc(field.name) +
                '</button>'
            )
            .join('') +
          '</div>'
      )
      .join('');
  }

  const totalCodes = codes.size;
  const coverage =
    '<details class="mmf-coverage"><summary>Browse coverage · ' +
    totalCodes +
    ' transaction codes · ' +
    entries.length +
    ' field entries</summary><p>Standard SAP ECC fields. Screen ' +
    'availability can vary by item category, enhancement package, configuration, authorizations and custom screens.</p><ul>' +
    groups
      .map(
        group =>
          '<li><button type="button" data-mmf-code="' +
          esc(group.code) +
          '">' +
          esc([group.code, ...group.aliases].join(' / ')) +
          '</button><span>' +
          esc(group.title) +
          ' · ' +
          group.fields.length +
          ' entries</span></li>'
      )
      .join('') +
    '</ul></details>';

  function install(a) {
    let code, query, selected, results;
    const $ = id => document.getElementById(id);
    const selection = () => results.find(entry => entry.id === selected);
    const rememberFilters = root.WorkHubFilterMemory?.track(
      'sap-screen-fields',
      () => ({ code, query }),
      saved => ({ code, query } = saved)
    );
    function refresh() {
      results = find(code, query);
      if (!selection()) selected = results[0]?.id || '';
    }
    function reset() {
      code = 'ME21N';
      query = '';
      selected = 'ME21N/delivery-completed';
      refresh();
    }
    function mount() {
      const host = $('mmfFields');
      const active = host?.querySelector('[aria-pressed="true"]');
      if (active) {
        const top =
          active.getBoundingClientRect().top - host.getBoundingClientRect().top + host.scrollTop;
        if (top < host.scrollTop || top + active.offsetHeight > host.scrollTop + host.clientHeight)
          host.scrollTop = Math.max(0, top - 40);
      }
    }
    function render() {
      rememberFilters?.();
      refresh();
      return (
        '<section id="mmfWorkspace" class="mmf-workspace" data-access-feature="knowledge"><div class="mmf-heading">' +
        '<h2>SAP MM Screen Field Reference</h2><p>Find a SAP ECC field and see where it sits, what controls it, and what happens in the next transaction.</p></div>' +
        '<div class="mmf-controls"><label>Transaction<select id="mmfCode">' +
        choice('', 'All transactions', code) +
        [...codes].map(([key, group]) => choice(key, key + ' · ' + group.title, code)).join('') +
        '</select></label><label>Search fields<input id="mmfQuery" type="search" maxlength="120" autocomplete="off" ' +
        'placeholder="Delivery Completed, OME9, M7 433…" value="' +
        esc(query) +
        '"></label></div>' +
        '<div class="mmf-layout"><aside class="mmf-index" aria-label="Field index"><div class="mmf-index-head"><h3>Fields</h3>' +
        '<span id="mmfCount" role="status">' +
        results.length +
        '</span></div><div id="mmfFields" class="mmf-fields">' +
        nav(results, selected, code) +
        '</div></aside><div id="mmfDetail">' +
        detail(selection(), code) +
        '</div></div>' +
        coverage +
        '</section>'
      );
    }
    function update(resetScroll) {
      rememberFilters?.();
      refresh();
      $('mmfCount').textContent = results.length;
      $('mmfFields').innerHTML = nav(results, selected, code);
      $('mmfDetail').innerHTML = detail(selection(), code);
      if (resetScroll) $('mmfFields').scrollTop = 0;
      mount();
    }
    function setCode(value) {
      code = value;
      selected = '';
      update(true);
    }
    document.addEventListener('input', event => {
      if (event.target.id !== 'mmfQuery' || !a.active()) return;
      query = event.target.value;
      update(true);
    });
    document.addEventListener('change', event => {
      if (event.target.id === 'mmfCode' && a.active()) setCode(event.target.value);
    });
    document.addEventListener('click', event => {
      const target = event.target.closest?.(
        '#mmfWorkspace button[data-mmf-field], #mmfWorkspace button[data-mmf-code]'
      );
      if (!target || !a.active()) return;
      if (target.dataset.mmfCode) {
        $('mmfQuery').value = query = '';
        $('mmfCode').value = target.dataset.mmfCode;
        setCode(target.dataset.mmfCode);
        $('mmfCode').focus();
        return;
      }
      selected = target.dataset.mmfField;
      $('mmfFields').querySelector('[aria-pressed="true"]')?.setAttribute('aria-pressed', 'false');
      target.setAttribute('aria-pressed', 'true');
      $('mmfDetail').innerHTML = detail(selection(), code);
      const compact = root.matchMedia?.('(max-width: 780px)').matches;
      if (compact) $('mmfFieldName')?.focus();
    });
    reset();
    return { render, reset, mount };
  }

  root.WorkHubMmScreenFields = Object.freeze({ install, find });
})(window);
