/* Searchable SAP MM keys and account groupings with posting walkthroughs. */
(function (root) {
  'use strict';

  const { entries, categories, refs } = root.WorkHubSapTermsData;
  const { groups, scenarios, byId: scenariosById } = root.WorkHubSapTransactionScenarios;
  const { editions, guides } = root.WorkHubMmKnowledgeData;
  const byId = new Map(entries.map(entry => [entry.id, entry]));
  const byGuide = new Map(guides.map(guide => [guide.id, guide]));
  const exampleTcodes = new WeakMap();
  for (const scenario of scenarios) {
    const mapped = root.WorkHubSapMmProcesses?.byId.get(scenario.id);
    if (!mapped) continue;
    scenario.demo.postings.forEach((step, index) => {
      const codes = mapped.demo.postings[index]?.tcodes;
      if (!codes) return;
      const previous = exampleTcodes.get(step);
      if (previous === undefined) exampleTcodes.set(step, codes);
      else if (previous?.join(' ') !== codes.join(' ')) exampleTcodes.set(step, null);
    });
  }
  const kindLabels = { key: 'Transaction/Event Keys', modifier: 'Account Modifiers' };
  const kinds = { key: 'Transaction/event key', modifier: 'Account modifier' };
  const inEdition = (entry, edition) =>
    !edition || (edition === 'historical' ? entry.historical : entry.editions.includes(edition));
  const scenarioInEdition = (scenario, edition) => !edition || scenario.editions.includes(edition);
  const scenarioLabel = scenario =>
    [scenario.label, scenario.movements.join(' / ')].filter(Boolean).join(' · ');
  const displayCode = entry => (entry.modifier === '' ? entry.key + ' / blank' : entry.id);
  const fold = value =>
    value
      .toLowerCase()
      .normalize('NFKD')
      .replace(/\p{M}/gu, '')
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .trim();
  const singular = word =>
    word.length > 3 ? word.replace(/(ch|sh|ss|x|z)es$/, '$1').replace(/([^su])s$/, '$1') : word;
  const stopWords = new Set(['a', 'an', 'for', 'in', 'of', 'on', 'the', 'to', 'with']);
  function searchField(text, weight) {
    const phrase = fold(text);
    return { phrase, words: phrase.split(' ').map(singular), weight };
  }
  const buildIndex = rows =>
    rows.map(entry => {
      const fields = [
        [entry.id, 30],
        [entry.id.replace('/', ''), 30],
        [entry.title, 16],
        [categories[entry.category], 3],
        ...entry.keywords.map(text => [text, 14]),
        [
          entry.kind === 'key'
            ? 'transaction event key'
            : 'account grouping account modifier general modification',
          4,
        ],
        [entry.explanation, 8],
        [entry.demo.setup, 5],
        [entry.check, 4],
        ...entry.demo.postings.map(item => [item.title + ' ' + item.effect, 5]),
      ].map(([text, weight]) => searchField(text, weight));
      return { entry, fields };
    });
  const index = buildIndex(entries);
  const matchesScenario = (entry, scenario) => scenario.codes.some(code => highlights(entry, code));
  function search(
    query = '',
    kind = '',
    edition = '',
    transaction = '',
    category = '',
    rows = index
  ) {
    const scenario = scenariosById.get(transaction);
    if (transaction && (!scenario || !scenarioInEdition(scenario, edition))) return [];
    const context =
      scenario && searchField(groups[scenario.group] + ' ' + scenarioLabel(scenario), 6);
    const phrase = fold(query);
    const required = phrase
      .split(' ')
      .filter(word => word && !stopWords.has(word))
      .map(singular);
    return rows
      .flatMap(({ entry, fields }) => {
        if (
          (kind && entry.kind !== kind) ||
          (category && entry.category !== category) ||
          !inEdition(entry, edition) ||
          (scenario && !matchesScenario(entry, scenario))
        )
          return [];
        if (!required.length) return [{ entry, score: 0 }];
        const searchable = context ? [...fields, context] : fields;
        const scores = required.map(term =>
          Math.max(
            0,
            ...searchable
              .filter(field =>
                field.words.some(
                  word => word === term || (/^[a-z]{3,}$/.test(term) && word.startsWith(term))
                )
              )
              .map(field => field.weight)
          )
        );
        if (scores.includes(0)) return [];
        const exactCode = [fold(entry.id), entry.id.replace('/', '').toLowerCase()].includes(
          phrase
        );
        const exactModifier = entry.modifier?.toLowerCase() === phrase;
        const score =
          scores.reduce((sum, points) => sum + points, 0) +
          (exactModifier ? 60 : 0) +
          (exactCode ? 120 : 0) +
          Math.max(
            0,
            ...searchable
              .filter(field => (' ' + field.phrase + ' ').includes(' ' + phrase + ' '))
              .map(field => field.weight * 2)
          );
        return [{ entry, score }];
      })
      .sort((a, b) => b.score - a.score || a.entry.id.localeCompare(b.entry.id))
      .map(result => result.entry);
  }

  const currency = new Intl.NumberFormat('en-MY', { style: 'currency', currency: 'MYR' });
  const exampleAccounts = {
    Inventory: '140000',
    'GR/IR clearing': '210000',
    'Supplier reconciliation': '200000',
    'Vendor payable': '200000',
    'Maintenance supplies expense': '610000',
    'Consumption / cost account': '610100',
    'Service expense': '620000',
    'Price difference': '630000',
    'Inventory differences': '631000',
    'Inventory count difference': '631000',
    'Inventory difference gain': '631000',
    'Cost of goods sold': '640000',
    'Fixed asset': '150000',
    'Intercompany customer receivable': '120100',
    'Intercompany revenue': '410100',
    'Consignment liability': '210100',
  };
  const modeledAccounts = new Set();
  for (const item of [...entries, ...(root.WorkHubSapMmProcesses?.scenarios || scenarios)]) {
    for (const step of item.demo.postings) {
      if (step.lookup) modeledAccounts.add(step.lookup.account);
      for (const row of [...(step.debit || []), ...(step.credit || [])])
        modeledAccounts.add(row.account);
    }
  }
  const sampleNumbers = new Map(
    [...modeledAccounts]
      .sort()
      .map((account, index) => [
        account,
        Object.hasOwn(exampleAccounts, account) ? exampleAccounts[account] : String(900000 + index),
      ])
  );
  function highlights(entry, code) {
    if (!entry || !code) return false;
    if (entry.modifier === null) return code.split('/')[0] === entry.key;
    return code === (entry.modifier ? entry.id : entry.key);
  }

  function install(a, format) {
    const { esc, option, badges, reference } = format;
    const $ = id => document.getElementById(id);
    const motion = root.matchMedia?.('(prefers-reduced-motion: reduce)');
    const getReader = () => document.querySelector('#modal[open] .sapt-reader');
    let query = '',
      kind = '',
      category = '',
      edition = '',
      transaction = '',
      playback = null,
      timer,
      speed = 1,
      track = 'lofi',
      volume = 32,
      identity = '',
      catalog = byId,
      searchable = index;
    const canMaintain = () => a.active() && !!a.owner() && (a.can?.('knowledge', 'edit') ?? true);
    const storeKey = () => 'workhub.sap-account-reference.v1:' + encodeURIComponent(a.owner());
    const editReader = () => document.querySelector('#modal[open] #saptEdit');
    const builtIn = id => byId.get(id);
    const working = id => catalog.get(id);
    const audio = root.WorkHubSapWalkthroughAudio?.install(() => paintAudio());

    function readEdits() {
      const value = JSON.parse(root.localStorage.getItem(storeKey()) || '[]');
      return Array.isArray(value) ? value : [];
    }
    function checked(row) {
      if (
        !row ||
        !/^[A-Z0-9]{3}$/.test(row.key) ||
        (row.modifier !== null && !/^[A-Z0-9]{0,4}$/.test(row.modifier)) ||
        !Object.hasOwn(categories, row.category) ||
        !['title', 'explanation', 'example'].every(
          key =>
            typeof row[key] === 'string' &&
            row[key].length > 0 &&
            row[key].length <= (key === 'title' ? 100 : 1800)
        )
      )
        throw Error('Enter valid codes, a name, a description, and an example.');
      const id = row.modifier === null ? row.key : row.key + '/' + (row.modifier || 'blank');
      return {
        id,
        key: row.key,
        modifier: row.modifier,
        category: row.category,
        title: row.title,
        explanation: row.explanation,
        example: row.example,
      };
    }
    function refreshCatalog() {
      catalog = byId;
      searchable = index;
      if (!a.owner()) return;
      try {
        const edits = readEdits().slice(0, 250);
        if (!edits.length) return;
        catalog = new Map(byId);
        for (const edit of edits) {
          let row;
          try {
            row = checked(edit);
          } catch {
            continue;
          }
          const source = builtIn(row.id);
          catalog.set(row.id, {
            ...(source || {
              kind: row.modifier === null ? 'key' : 'modifier',
              editions: ['ecc', 's4'],
              sources: [],
              guides: [],
              historical: false,
              lookup: 'automatic',
              keywords: [],
              check: 'Confirm the rule against your system configuration.',
            }),
            ...row,
            demo: {
              setup: row.example,
              postings: source?.demo.postings || [
                {
                  title: 'Check the account in your system',
                  effect: row.example,
                  outcome: 'Configuration example',
                },
              ],
            },
          });
        }
        searchable = buildIndex([...catalog.values()]);
      } catch {}
    }
    const find = () => search(query, kind, edition, transaction, category, searchable);
    function edit(entry) {
      if (!canMaintain()) return;
      const id = entry?.id || '';
      const saved = entry?.example;
      stop();
      playback = null;
      audio?.stop();
      a.openModal(
        id ? 'Maintain ' + displayCode(entry) : 'Add key or modifier',
        `<form id="saptEdit" data-id="${esc(id)}" data-access-feature="knowledge"><div class="sapt-edit-grid">
        <label>Type<select name="kind"${id ? ' disabled' : ''}>${option('key', 'Transaction/event key', entry?.kind || 'key')}${option('modifier', 'Account modifier', entry?.kind)}</select></label>
        <label>Transaction key<input name="key" maxlength="3" pattern="[A-Za-z0-9]{3}" required value="${esc(entry?.key || '')}"${id ? ' readonly' : ''}></label>
        <label>Modifier (leave blank for a blank grouping)<input name="modifier" maxlength="4" pattern="[A-Za-z0-9]{0,4}" value="${esc(entry?.modifier || '')}"${id ? ' readonly' : ''}></label>
        <label>Category<select name="category">${Object.entries(categories)
          .map(([key, label]) => option(key, label, entry?.category))
          .join('')}</select></label></div>
        <label>Name<input name="title" maxlength="100" required value="${esc(entry?.title || '')}"></label>
        <label>Description<textarea name="explanation" rows="3" maxlength="1800" required>${esc(entry?.explanation || '')}</textarea></label>
        <label>Example<textarea name="example" rows="3" maxlength="1800" required>${esc(entry?.demo.setup || '')}</textarea></label>
        <p class="muted">Your reference edits are saved in this browser for this account.</p>
        <p data-sapt-edit-status role="status"></p><div class="actions">
        <button type="submit" class="primary">Save entry</button>
        ${saved ? `<button type="button" data-sapt="remove-edit">${builtIn(id) ? 'Restore predefined entry' : 'Remove custom entry'}</button>` : ''}
        </div></form>`
      );
    }
    function saveEdit(form, remove = false) {
      if (!canMaintain() || editReader() !== form) return;
      const id = form.dataset.id;
      const existing = working(id);
      const field = name => form.elements.namedItem(name).value.trim();
      try {
        const current = readEdits().map(checked);
        if (remove) {
          if (
            !builtIn(id) &&
            existing?.modifier === null &&
            current.some(row => row.key === existing.key && row.modifier !== null)
          )
            throw Error('Remove this custom key’s modifiers first.');
        } else {
          const row = checked({
            key: existing?.key || field('key').toUpperCase(),
            modifier: existing
              ? existing.modifier
              : field('kind') === 'key'
                ? null
                : field('modifier').toUpperCase(),
            category: field('category'),
            title: field('title'),
            explanation: field('explanation'),
            example: field('example'),
          });
          if (!id && working(row.id)) throw Error('That reference entry already exists.');
          if (row.modifier !== null && !working(row.key))
            throw Error('Add the transaction key before creating a modifier for it.');
          if (current.length >= 250 && !current.some(edit => edit.id === row.id))
            throw Error('Remove a saved edit before adding another.');
          const position = current.findIndex(edit => edit.id === row.id);
          if (position === -1) current.push(row);
          else current[position] = row;
        }
        root.localStorage.setItem(
          storeKey(),
          JSON.stringify(remove ? current.filter(row => row.id !== id) : current)
        );
        refreshCatalog();
        updateResults();
        a.closeModal();
      } catch (err) {
        form.querySelector('[data-sapt-edit-status]').textContent =
          err.message || 'This browser could not save your edit.';
      }
    }

    const filters = (values, current, label) =>
      option('', label, current) +
      Object.entries(values)
        .map(([value, title]) => option(value, title, current))
        .join('');
    const currentScenario = () =>
      root.WorkHubSapMmProcesses?.byId.get(transaction) || scenariosById.get(transaction);
    function scenarioOptions() {
      return (
        option('', 'All transaction scenarios', transaction) +
        Object.entries(groups)
          .map(([id, label]) => {
            const choices = scenarios.filter(
              scenario => scenario.group === id && scenarioInEdition(scenario, edition)
            );
            if (!choices.length) return '';
            return `<optgroup label="${esc(label)}">${choices
              .map(scenario => option(scenario.id, scenarioLabel(scenario), transaction))
              .join('')}</optgroup>`;
          })
          .join('')
      );
    }
    function scenarioContext() {
      const scenario = currentScenario();
      if (!scenario) return '';
      return `<section class="sapt-context" aria-labelledby="saptContextHeading"><div><span class="mmk-topic">${esc(groups[scenario.group])}</span><h3 id="saptContextHeading">${esc(scenarioLabel(scenario))}</h3></div><button type="button" class="small" data-sapt="scenario">View worked example</button></section>`;
    }
    const canListTerms = () =>
      !transaction ||
      [...catalog.values()].some(
        entry => matchesScenario(entry, currentScenario()) && inEdition(entry, edition)
      );
    const availability = entry =>
      entry.historical
        ? '<div class="mmk-badges"><span>Historical</span></div>'
        : badges(edition && entry.editions.includes(edition) ? [edition] : entry.editions);
    function cards(results) {
      if (!results.length)
        return '<div class="mmk-empty"><h3>No matching keys or modifiers</h3><p>Try a shorter phrase or clear your filters.</p><button type="button" class="small" data-sapt="reset">Clear search and filters</button></div>';
      return Object.entries(kindLabels)
        .map(([type, label]) => {
          const rows = results.filter(entry => entry.kind === type);
          if (!rows.length) return '';
          return `<section class="sapt-entry-group" data-sapt-kind="${type}" aria-labelledby="saptGroup-${type}"><header class="sapt-group-heading"><h4 id="saptGroup-${type}">${esc(label)}</h4><span>${count(rows)}</span></header><div class="mmk-grid">${rows
            .map(
              entry =>
                `<article class="mmk-card sapt-card" data-sapt-card="${esc(entry.id)}"><div class="sapt-card-top"><code>${esc(displayCode(entry))}</code><span class="mmk-topic">${kinds[entry.kind]}</span></div><h5><button type="button" data-sapt="open" data-id="${esc(entry.id)}" aria-label="${esc(displayCode(entry) + ' · ' + entry.title)}"><span class="mmk-card-title">${esc(entry.title)}</span><span class="mmk-card-arrow" aria-hidden="true"></span></button></h5><p>${esc(entry.explanation)}</p><span class="sapt-category">${esc(categories[entry.category])}</span>${availability(entry)}</article>`
            )
            .join('')}</div></section>`;
        })
        .join('');
    }
    const count = results => results.length + (results.length === 1 ? ' entry' : ' entries');
    const rememberFilters = root.WorkHubFilterMemory?.track(
      'sap-account-determination',
      () => ({ query, kind, category, edition, transaction }),
      saved => ({ query, kind, category, edition, transaction } = saved)
    );
    function render() {
      rememberFilters?.(a.owner());
      const results = find();
      return `<section class="mmk-workspace sapt-workspace" data-access-feature="knowledge">
        <header class="mmk-hero sapt-hero"><div><h2>Transaction Keys &amp; Account Modifiers</h2><p>Follow each transaction/event key and account modifier from the business event to its posting.</p></div><div class="mmk-orbit" aria-hidden="true"><i></i><i></i><i></i></div></header>
        <div class="mmk-controls sapt-controls"><label>Search keys and modifiers<input id="saptQuery" type="search" maxlength="200" autocomplete="off" placeholder="Try GBB/VNG, 551, or freight clearing" value="${esc(query)}"></label><label>Business category<select id="saptCategory">${filters(categories, category, 'All categories')}</select></label><label>Transaction scenario<select id="saptTransaction">${scenarioOptions()}</select></label><label>Reference type<select id="saptKind">${filters(kindLabels, kind, 'All types')}</select></label><label>SAP edition<select id="saptEdition">${filters({ ...editions, historical: 'Historical' }, edition, 'All editions')}</select></label></div>
        <div id="saptContext">${scenarioContext()}</div>
        <div id="saptTermResults"${canListTerms() ? '' : ' hidden'}><div class="mmk-results-head"><h3>Account determination reference</h3><span id="saptCount" role="status">${count(results)}</span>${canMaintain() ? '<button type="button" class="small" data-sapt="add">Add key or modifier</button>' : ''}</div><p class="sapt-category-note">Categories follow each entry’s main purpose. A key may also be used in other transaction scenarios.</p><div id="saptResults">${cards(results)}</div></div>
      </section>`;
    }
    function updateResults() {
      rememberFilters?.(a.owner());
      const results = find();
      $('saptTermResults').hidden = !canListTerms();
      $('saptCount').textContent = count(results);
      $('saptResults').innerHTML = cards(results);
    }

    function ledger(entry, data, showFiCode) {
      if (data.outcome)
        return `<div class="sapt-lookup"><span>Document result</span><strong>${esc(data.outcome)}</strong></div>`;
      if (data.lookup) {
        const { account, code } = data.lookup;
        return `<div class="sapt-lookup sapt-account" data-key-match="${highlights(entry, code)}"><span>Account selected</span><code>${esc(code)}</code><strong>${esc(account)}</strong>${sampleNumbers.has(account) ? `<small>Example G/L ${sampleNumbers.get(account)}</small>` : ''}</div>`;
      }
      const column = (label, rows) =>
        `<section class="sapt-ledger-side"><h4>${label}</h4><ul>${rows
          .map(
            ({ account, code, amount, gl }) =>
              `<li class="sapt-account" data-key-match="${highlights(entry, code)}"><span>${esc(account)}${code ? `<code>${esc(code)}</code>` : ''}${gl ? `<small>G/L ${esc(gl)}</small>` : sampleNumbers.has(account) ? `<small>Example G/L ${sampleNumbers.get(account)}</small>` : ''}</span><strong>${currency.format(amount)}</strong></li>`
          )
          .join('')}</ul></section>`;
      const sum = rows => rows.reduce((total, row) => total + row.amount, 0);
      const context = [data.company, data.document]
        .filter(Boolean)
        .map(value => `<span>${esc(value)}</span>`)
        .join('');
      return `<div class="sapt-journal"><div class="sapt-journal-head"><strong>FI accounting document</strong>${context}</div><div class="sapt-ledger">${column('Debit', data.debit)}${column('Credit', data.credit)}</div><p class="sapt-totals">Debit ${currency.format(sum(data.debit))} · Credit ${currency.format(sum(data.credit))}${showFiCode ? ' · Display FI in SAP with <code>FB03</code>' : ''}</p></div>`;
    }
    function scene(entry, data, showGuiCodes, standalone) {
      const tcodes = standalone ? exampleTcodes.get(data) : data.tcodes;
      const codes =
        showGuiCodes && tcodes?.length
          ? `<div class="sapt-tcodes"><span>SAP GUI</span>${tcodes
              .map(code => {
                const meaning = root.WorkHubSapMmTcodes.label(code);
                return `<code${meaning ? ` title="${esc(meaning)}"` : ''}>${esc(code)}</code>`;
              })
              .join('')}</div>`
          : '';
      return `<li class="sapt-scene"><div class="sapt-trigger"><h4>${esc(data.title)}</h4>${codes}<p>${esc(data.effect)}</p></div><div class="sapt-signal" aria-hidden="true"><i></i></div>${ledger(entry, data, showGuiCodes)}</li>`;
    }
    function routes(entry) {
      if (entry.historical)
        return ['Trace the key in the relevant archived accounting or Material Ledger document.'];
      if (entry.lookup === 'po') return ['Purchase order item → Account Assignment → G/L Account'];
      if (entry.lookup === 'po-default')
        return [
          'Account assignment category (OME9 in classic SAP) → Account modification → GBB account determination',
        ];
      if (entry.lookup === 'condition')
        return [
          'Purchasing or settlement calculation schema → Condition account key → Account determination',
        ];
      if (entry.lookup === 'costing')
        return [
          'Actual Costing closing settings → Material Ledger posting lines and account determination',
        ];
      if (entry.lookup === 'localization')
        return [
          'Country-specific configuration → Applicable valuation or tax process → FI document',
        ];
      const chosen = inEdition(entry, edition) ? edition : '';
      const obyc = 'OBYC → ' + displayCode(entry);
      const result = [];
      if (chosen !== 'cloud' && entry.editions.some(system => system !== 'cloud'))
        result.push(
          entry.kind === 'modifier' ? 'Check the posting’s account grouping → ' + obyc : obyc
        );
      if ((!chosen || chosen === 'cloud') && entry.editions.includes('cloud'))
        result.push(
          'SAP Central Business Configuration → Automatic Account Determination → ' +
            displayCode(entry)
        );
      return result;
    }
    function details({ entry, scenario, demo, id, process }) {
      const showGuiCodes = process || edition !== 'cloud';
      const navigation = demo.postings.length > 1 ? 'step' : 'phase';
      const matches =
        scenario && new Set([...catalog.values()].filter(item => matchesScenario(item, scenario)));
      const family = !entry
        ? [...matches]
        : entry.kind === 'key'
          ? [...catalog.values()].filter(item => item.kind === 'modifier' && item.key === entry.key)
          : [working(entry.key)];
      const related = family.filter(
        item => item && inEdition(item, process ? '' : edition) && (!matches || matches.has(item))
      );
      const guideIds = scenario?.guides ?? entry.guides;
      const sources = scenario?.sources ?? entry.sources.map(name => refs[name]);
      const relatedButton = item =>
        `<button type="button" class="small" data-sapt="open" data-id="${esc(item.id)}">${esc(displayCode(item))}</button>`;
      const guideButton = id =>
        `<button type="button" class="small" data-sapt="guide" data-id="${esc(id)}">${esc(byGuide.get(id).title)} ↗</button>`;
      return `<article class="mmk-reader sapt-reader" data-access-feature="knowledge" data-sapt-entry="${esc(id)}"${scenario ? ` data-sapt-scenario="${esc(scenario.id)}"` : ''}>
        <section class="sapt-walkthrough" aria-labelledby="saptExampleTitle">
          <div class="sapt-scenario"><h3 id="saptExampleTitle" tabindex="-1">${scenario ? esc(scenarioLabel(scenario)) : 'Worked example'}</h3><p>${esc(demo.setup)}</p></div>
          <div id="saptPlayer" class="sapt-player" data-phase="trigger" data-playing="false" data-process="${process}">
            <div class="sapt-controls-row" role="group" aria-label="Playback controls">
              <button type="button" class="small" data-sapt="previous">Previous ${navigation}</button>
              <button type="button" class="small sapt-play" data-sapt="play">Pause</button>
              <button type="button" class="small" data-sapt="next">Next ${navigation}</button>
              <button type="button" class="small" data-sapt="restart">Restart</button>
              <label>Speed <select id="saptSpeed">${[0.75, 1, 1.5, 2].map(value => option(String(value), value + '×', String(speed))).join('')}</select></label>
            </div>
            ${
              audio
                ? `<div class="sapt-controls-row" role="group" aria-label="Music controls">
              <label>Music <select id="saptTrack">${Object.entries(
                root.WorkHubSapWalkthroughAudio.tracks
              )
                .map(([id, label]) => option(id, label, track))
                .join('')}</select></label>
              <button type="button" class="small" data-sapt="music" aria-pressed="false">Play music</button>
              <label>Volume <input id="saptVolume" type="range" min="0" max="100" value="${volume}"></label><span id="saptAudioStatus" role="status"></span>
            </div>`
                : ''
            }
            ${process ? `<div id="saptStepStrip" class="sapt-step-strip" role="group" aria-label="Process steps">${demo.postings.map((data, index) => `<button class="small" type="button" data-sapt="step" data-id="${index}">${esc(data.title)}</button>`).join('')}</div>` : ''}
            <div class="sapt-phase" role="status"><span id="saptPhase"></span><span id="saptPosition"></span></div>
            <ol id="saptScenes" class="sapt-scenes" role="list" aria-label="Example steps">${demo.postings.map(data => scene(entry, data, showGuiCodes, !scenario)).join('')}</ol>
          </div>
        </section>
        ${
          entry
            ? `<div class="sapt-lead"><div><span class="mmk-topic">${kinds[entry.kind]}</span><p>${esc(entry.explanation)}</p></div>${availability(entry)}${canMaintain() ? `<button type="button" class="small" data-sapt="edit" data-id="${esc(entry.id)}">Maintain entry</button>` : ''}</div>
        <section class="mmk-section"><h3>Where to check in SAP</h3>${routes(entry)
          .map(path => `<div class="mmk-route"><p>${esc(path)}</p></div>`)
          .join('')}<p>${esc(entry.check)}</p></section>`
            : ''
        }
        ${related.length ? `<section class="mmk-section"><h3>${!entry ? 'Keys and account modifiers' : entry.kind === 'key' ? 'Account modifiers' : 'Transaction/event key'}</h3><div class="mmk-related">${related.map(relatedButton).join('')}</div></section>` : ''}
        ${guideIds.length ? `<section class="mmk-section"><h3>Related configuration guides</h3><div class="mmk-related">${guideIds.map(guideButton).join('')}</div></section>` : ''}
        ${sources.length ? `<section class="mmk-section"><h3>References</h3><ul class="mmk-sources">${sources.map(reference).join('')}</ul></section>` : ''}
      </article>`;
    }

    const allowsMotion = () => !motion?.matches && document.body.dataset.motion !== 'off';
    const temporarilyPaused = () =>
      document.hidden ||
      document.body.matches('.hub-private, .hub-present, .hub-motion-paused, .rest-room-open');
    const open = () =>
      playback &&
      (playback.process ? a.processActive?.() : a.active()) &&
      getReader()?.dataset.saptEntry === playback.id;
    function paintAudio() {
      if (!open() || !$('saptAudioStatus')) return;
      const status = audio.status();
      const button = $('saptPlayer').querySelector('[data-sapt="music"]');
      button.textContent = status.track || status.starting ? 'Stop music' : 'Play music';
      button.setAttribute('aria-pressed', String(!!status.track || !!status.starting));
      $('saptAudioStatus').textContent = status.error || (status.starting ? 'Starting music…' : '');
      audio.volume(volume);
      audio.pause(temporarilyPaused() || playback.paused);
    }
    function stop() {
      root.clearTimeout(timer);
      timer = undefined;
    }
    function schedule() {
      stop();
      if (!open()) return;
      const playing = allowsMotion() && !temporarilyPaused() && !playback.paused;
      $('saptPlayer').dataset.playing = String(playing);
      const control = $('saptPlayer').querySelector('[data-sapt="play"]');
      control.disabled = !allowsMotion();
      control.textContent = control.disabled ? 'Motion off' : playback.paused ? 'Play' : 'Pause';
      paintAudio();
      if (playing)
        timer = root.setTimeout(
          () => {
            timer = undefined;
            if (open() && allowsMotion() && !temporarilyPaused()) go(playback.step + 1);
            else schedule();
          },
          Math.round((playback.step % 2 ? 5200 : 3000) / speed)
        );
    }
    function go(step) {
      if (!open()) return;
      const { postings } = playback.demo;
      const phases = postings.length * 2;
      playback.step = (step + phases) % phases;
      const position = Math.floor(playback.step / 2);
      const scenes = $('saptScenes');
      const active = scenes.querySelector('[aria-current="step"]');
      const next = scenes.children[position];
      if (active !== next) {
        active?.removeAttribute('aria-current');
        next.setAttribute('aria-current', 'step');
      }
      $('saptStepStrip')?.querySelector('[aria-current]')?.removeAttribute('aria-current');
      $('saptStepStrip')?.children[position]?.setAttribute('aria-current', 'step');
      const isTrigger = playback.step % 2 === 0;
      $('saptPlayer').dataset.phase = isTrigger ? 'trigger' : 'posting';
      const stage = postings[position];
      $('saptPhase').textContent = isTrigger
        ? 'Trigger'
        : stage.lookup
          ? 'Account determination'
          : stage.outcome
            ? 'Document result'
            : 'FI posting';
      $('saptPosition').textContent = 'Step ' + (position + 1) + ' of ' + postings.length;
      schedule();
    }
    function show(entry, scenario = currentScenario(), process = false) {
      stop();
      audio?.stop();
      audio?.clearError();
      const id = entry?.id ?? 'scenario/' + scenario.id;
      const demo = scenario?.demo ?? entry.demo;
      const title = entry ? displayCode(entry) + ' · ' + entry.title : scenarioLabel(scenario);
      playback = { id, demo, step: 0, paused: false, scenario, process };
      a.openModal(title, details({ entry, scenario, demo, id, process }));
      $('modalBody').scrollTop = 0;
      $('saptExampleTitle').focus({ preventScroll: true });
      go(allowsMotion() ? 0 : 1);
    }
    function sync() {
      const ownerId = a.owner();
      if (identity !== ownerId) {
        identity = ownerId;
        refreshCatalog();
        audio?.stop();
      }
      if ((!a.active() && editReader()) || (getReader() && !open())) a.closeModal();
      if (!open()) {
        stop();
        if (playback) audio?.stop();
        playback = null;
      } else if (timer === undefined || !allowsMotion() || temporarilyPaused()) schedule();
    }

    document.addEventListener('input', event => {
      if (a.active() && event.target.id === 'saptQuery') {
        query = event.target.value;
        updateResults();
      }
      if (open() && event.target.id === 'saptVolume') {
        volume = +event.target.value;
        audio?.volume(volume);
      }
    });
    document.addEventListener('change', event => {
      if (open() && event.target.id === 'saptSpeed') {
        speed = Number(event.target.value);
        if (![0.75, 1, 1.5, 2].includes(speed)) speed = 1;
        schedule();
      }
      if (open() && event.target.id === 'saptTrack' && audio) {
        track = event.target.value;
        const status = audio.status();
        if (status.track || status.starting) void audio.start(track, volume);
      }
      if (
        a.active() &&
        ['saptKind', 'saptCategory', 'saptEdition', 'saptTransaction'].includes(event.target.id)
      ) {
        kind = $('saptKind').value;
        category = $('saptCategory').value;
        edition = $('saptEdition').value;
        transaction = $('saptTransaction').value;
        if (event.target.id === 'saptEdition') {
          if (currentScenario() && !scenarioInEdition(currentScenario(), edition)) transaction = '';
          $('saptTransaction').innerHTML = scenarioOptions();
        }
        $('saptContext').innerHTML = scenarioContext();
        updateResults();
      }
    });
    document.addEventListener('click', event => {
      const button = event.target.closest?.('[data-sapt]');
      if (!button || (!a.active() && !open())) return;
      const { sapt: action, id } = button.dataset;
      if (action === 'open' && working(id)) {
        if (playback?.process) show(working(id), playback.scenario, true);
        else show(working(id));
      }
      if (action === 'add') edit(null);
      if (action === 'edit' && working(id)) edit(working(id));
      if (action === 'remove-edit' && editReader()) saveEdit(editReader(), true);
      if (action === 'scenario' && currentScenario()) show(null);
      if (action === 'guide' && byGuide.has(id)) a.openGuide(id, edition);
      if (action === 'reset') {
        $('saptQuery').value = query = '';
        $('saptKind').value = kind = '';
        $('saptCategory').value = category = '';
        $('saptEdition').value = edition = '';
        transaction = '';
        $('saptTransaction').innerHTML = scenarioOptions();
        $('saptContext').innerHTML = '';
        updateResults();
        $('saptQuery').focus();
      }
      if (!open()) return;
      if (action === 'music' && audio) {
        const status = audio.status();
        if (status.track || status.starting) audio.stop();
        else {
          playback.paused = false;
          schedule();
          void audio.start(track, volume);
        }
      } else if (action === 'step' && playback.process) {
        go(Number(id) * 2 + (allowsMotion() ? 0 : 1));
      } else if (action === 'play') {
        playback.paused = !playback.paused;
        schedule();
      } else if (action === 'previous' || action === 'next' || action === 'restart') {
        const distance = playback.demo.postings.length > 1 ? 2 : 1;
        go(
          action === 'restart' ? 0 : playback.step + (action === 'previous' ? -distance : distance)
        );
      }
    });
    document.addEventListener('submit', event => {
      if (event.target !== editReader()) return;
      event.preventDefault();
      saveEdit(event.target);
    });
    root.addEventListener('storage', event => {
      if (event.key !== storeKey()) return;
      refreshCatalog();
      if (a.active() && $('saptResults')) updateResults();
    });
    root.addEventListener('pagehide', () => audio?.stop());
    document.addEventListener('visibilitychange', sync);
    $('modal').addEventListener('close', sync);
    motion?.addEventListener('change', sync);
    return {
      render,
      sync,
      openProcess(scenario) {
        if (a.processActive?.()) show(null, scenario, true);
      },
      reset() {
        stop();
        playback = null;
        audio?.stop();
        if (getReader() || editReader()) a.closeModal();
        query = kind = category = edition = transaction = '';
      },
    };
  }

  root.WorkHubSapTerms = Object.freeze({ install, search, highlights });
})(typeof window === 'undefined' ? globalThis : window);
