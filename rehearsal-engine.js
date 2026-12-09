/** Personal process rehearsals: bounded graph playback and sample values, never SAP posting. */
(function rehearsalEngine(root) {
  'use strict';
  const TYPES = [
      'task',
      'document',
      'decision',
      'approval',
      'result',
      'organization',
      'company',
      'plant',
      'storage',
      'material',
      'batch',
      'valuation',
      'group',
    ],
    THEMES = ['desk', 'blueprint', 'control'];
  const copy = v => JSON.parse(JSON.stringify(v)),
    text = (v, max = 32767) => typeof v === 'string' && v.length <= max;
  const reserved = new Set(['__proto__', 'prototype', 'constructor']);
  const fieldOK = k => text(k, 80) && k.trim() && !reserved.has(k);
  const PROCESS_FIELDS = ['objective', 'audience', 'processOwner', 'revision', 'presenterNotes'];
  const STEP_FIELDS = [
    'configuration',
    'testing',
    'inputs',
    'outputs',
    'system',
    'workingTime',
    'audienceText',
    'projectId',
    'ticketId',
    'itemId',
    'noteId',
  ];

  const TYPE_LABELS = {
    task: 'Task',
    document: 'Document',
    decision: 'Decision',
    approval: 'Approval',
    result: 'Result',
    organization: 'Organization level',
    company: 'Company code',
    plant: 'Plant',
    storage: 'Storage location',
    material: 'Material',
    batch: 'Batch',
    valuation: 'Valuation',
    group: 'Step group',
  };
  const TYPE_ICONS = {
    task: '✓',
    document: '▤',
    decision: '◇',
    approval: '✦',
    result: '⚑',
    organization: '▦',
    company: '▥',
    plant: '♧',
    storage: '▧',
    material: '◈',
    batch: '▣',
    valuation: '◉',
    group: '⊞',
  };
  const ENTITY_FIELDS = [
    ['companyCode', 'Company code'],
    ['plant', 'Plant'],
    ['storageLocation', 'Storage location'],
    ['materialCode', 'Material code'],
    ['materialType', 'Material type'],
    ['batch', 'Batch'],
    ['valuationClass', 'Valuation class'],
    ['valuationType', 'Valuation type'],
    ['unit', 'Unit of measure'],
  ];
  function validateCanvas(p) {
    const ids = new Set(p.steps.map(s => s.id));
    if (
      p.links !== undefined &&
      (!p.links ||
        typeof p.links !== 'object' ||
        Array.isArray(p.links) ||
        ['projectId', 'noteId'].some(k => p.links[k] !== undefined && !text(p.links[k], 100)))
    )
      throw Error('Check process project and knowledge links.');
    for (const step of p.steps) {
      if (step.drawShape !== undefined) {
        const d = step.drawShape;
        if (
          !d ||
          !['ellipse', 'polygon'].includes(d.kind) ||
          !/^#[0-9a-f]{6}$/i.test(d.color) ||
          ![d.w, d.h].every(n => Number.isFinite(n) && n >= 36 && n <= 4000) ||
          (d.kind === 'polygon' &&
            (!Array.isArray(d.points) ||
              !d.points.length ||
              d.points.length > 2800 ||
              d.points.some(
                pt =>
                  !Array.isArray(pt) ||
                  pt.length !== 2 ||
                  !pt.every((n, j) => Number.isFinite(n) && n >= 0 && n <= (j ? d.h : d.w))
              )))
        )
          throw Error('Check the imported Draw Board shape.');
      }
      if (step.sentenceCondition !== undefined) {
        const c = step.sentenceCondition;
        if (
          step.type !== 'decision' ||
          step.decision?.answers?.length !== 2 ||
          !c ||
          !fieldOK(c.field) ||
          !['eq', 'ne', 'gt', 'ge', 'lt', 'le'].includes(c.operator) ||
          !(text(c.value, 300) || (Number.isFinite(c.value) && Math.abs(c.value) <= 1e12)) ||
          (!['eq', 'ne'].includes(c.operator) && typeof c.value !== 'number')
        )
          throw Error(
            'Automatic conditions require a sample field, a supported comparison and two named answers.'
          );
      }
      if (
        step.entity !== undefined &&
        (!step.entity ||
          Array.isArray(step.entity) ||
          typeof step.entity !== 'object' ||
          Object.keys(step.entity).some(
            k => !ENTITY_FIELDS.some(f => f[0] === k) || !text(step.entity[k], 300)
          ))
      )
        throw Error('Check the organization or material information.');
      if (
        step.stackParent !== undefined &&
        step.stackParent !== '' &&
        (!ids.has(step.stackParent) || step.stackParent === step.id)
      )
        throw Error('Choose a different existing magnetic parent.');
      const seen = new Set([step.id]);
      let parent = step.stackParent;
      while (parent) {
        if (seen.has(parent)) throw Error('Magnetic step groups cannot form a cycle.');
        seen.add(parent);
        parent = p.steps.find(s => s.id === parent)?.stackParent;
      }
    }
    if (p.connectors !== undefined) {
      if (!Array.isArray(p.connectors) || p.connectors.length > 4000)
        throw Error('Keep up to 4,000 customized connections.');
      const seen = new Set();
      for (const edge of p.connectors) {
        const key = JSON.stringify([edge?.from, edge?.to]);
        if (
          !edge ||
          !ids.has(edge.from) ||
          !ids.has(edge.to) ||
          edge.from === edge.to ||
          !connections(p.steps.find(s => s.id === edge.from)).includes(edge.to) ||
          seen.has(key) ||
          !['curve', 'elbow', 'straight'].includes(edge.style) ||
          [edge.start, edge.end].some(
            anchor =>
              !anchor ||
              !['top', 'right', 'bottom', 'left'].includes(anchor.side) ||
              !Number.isFinite(anchor.offset) ||
              anchor.offset < 0 ||
              anchor.offset > 1
          ) ||
          !Array.isArray(edge.via) ||
          edge.via.length > 8 ||
          edge.via.some(
            pt =>
              !pt ||
              !Number.isFinite(pt.x) ||
              !Number.isFinite(pt.y) ||
              pt.x < 0 ||
              pt.y < 0 ||
              pt.x > 8000 ||
              pt.y > 8000
          )
        )
          throw Error('Check the connection attachment points and route bends.');
        if (edge.handoff !== undefined) {
          const h = edge.handoff;
          if (
            !h ||
            !['form', 'email', 'document', 'other'].includes(h.type) ||
            !text(h.title, 200) ||
            !h.title.trim() ||
            !text(h.text, 2500) ||
            !link(h.url)
          )
            throw Error('Check the handoff name, preview text and reference URL.');
        }
        seen.add(key);
      }
    }
    if (p.annotations === undefined) return;
    if (!Array.isArray(p.annotations) || p.annotations.length > 100)
      throw Error('Keep up to 100 process annotations.');
    const marks = new Set();
    for (const m of p.annotations) {
      if (
        !m ||
        !text(m.id, 100) ||
        !m.id ||
        marks.has(m.id) ||
        !['text', 'arrow', 'pen', 'trace'].includes(m.type) ||
        !/^#[0-9a-f]{6}$/i.test(m.color) ||
        !Number.isFinite(m.x) ||
        !Number.isFinite(m.y) ||
        Math.abs(m.x) > 8000 ||
        Math.abs(m.y) > 8000 ||
        !Number.isFinite(m.width) ||
        m.width < 1 ||
        m.width > 20 ||
        (m.anchorId !== undefined && m.anchorId !== '' && !ids.has(m.anchorId))
      )
        throw Error('Check the process annotation.');
      marks.add(m.id);
      if (m.type === 'text') {
        if (
          !text(m.text, 1000) ||
          !m.text.trim() ||
          !Number.isFinite(m.fontSize) ||
          m.fontSize < 8 ||
          m.fontSize > 96 ||
          !Number.isFinite(m.w) ||
          m.w < 40 ||
          m.w > 2000 ||
          !Number.isFinite(m.h) ||
          m.h < 25 ||
          m.h > 1600
        )
          throw Error('Check the text box dimensions and text.');
      } else if (
        !Array.isArray(m.points) ||
        m.points.length < 2 ||
        m.points.length > 300 ||
        m.points.some(
          pt =>
            !Array.isArray(pt) ||
            pt.length !== 2 ||
            pt.some(n => !Number.isFinite(n) || Math.abs(n) > 8000)
        )
      )
        throw Error('Check the arrow or pen points.');
    }
  }
  function connect(p, from, to, attachments) {
    const a = p.steps.find(s => s.id === from),
      b = p.steps.find(s => s.id === to);
    if (!a || !b || from === to) throw Error('Connect two different existing steps.');
    if (connections(a).includes(to)) return;
    if (a.decision) {
      if (a.decision.answers.length >= 6)
        throw Error(
          'A decision supports six named paths. Edit its answers to change a destination.'
        );
      a.decision.answers.push({ label: 'Route ' + (a.decision.answers.length + 1), next: to });
      a.alternatives = (a.alternatives || []).concat(to);
    } else if (!a.next) a.next = to;
    else a.alternatives = (a.alternatives || []).concat(to);
    if (attachments?.start || attachments?.end) {
      const edge = connector(p, from, to);
      setConnector(p, {
        ...edge,
        start: attachments.start || edge.start,
        end: attachments.end || edge.end,
      });
    }
  }
  function removeStep(p, id) {
    const removed = p.steps.find(s => s.id === id);
    if (!removed) return;
    if (p.steps.length <= 1) throw Error('Keep at least one process step.');
    p.annotations = (p.annotations || []).map(m => {
      if (m.anchorId !== id) return m;
      const next = { ...m, x: m.x + removed.x, y: m.y + removed.y };
      delete next.anchorId;
      return next;
    });
    p.steps = p.steps.filter(s => s.id !== id);
    if (p.connectors) p.connectors = p.connectors.filter(e => e.from !== id && e.to !== id);
    if (p.startId === id) p.startId = p.steps[0].id;
    for (const step of p.steps) {
      if (step.next === id) step.next = '';
      if (step.failNext === id) step.failNext = '';
      step.alternatives = (step.alternatives || []).filter(to => to !== id);
      if (step.stackParent === id) delete step.stackParent;
      if (step.screen) step.screen.hotspots = step.screen.hotspots.filter(spot => spot.to !== id);
      if (step.decision) {
        const q = step.decision;
        q.answers = q.answers.filter(a => a.next !== id);
        if (q.answers.length < 2) delete step.decision;
        else {
          if (!q.answers.some(a => a.next === step.next)) step.next = q.answers[0].next;
          if (q.defaultNext !== undefined) q.defaultNext = step.next;
          step.alternatives = q.answers.map(a => a.next).filter(to => to && to !== step.next);
        }
      }
    }
    for (const scenario of p.scenarios) {
      delete scenario.choices[id];
      for (const [from, to] of Object.entries(scenario.routes || {}))
        if (from === id || to === id) delete scenario.routes[from];
      for (const [from, to] of Object.entries(scenario.routes || {})) {
        const step = p.steps.find(s => s.id === from);
        if (step && ![step.next, ...(step.alternatives || [])].includes(to))
          delete scenario.routes[from];
      }
    }
  }
  function disconnect(p, from, to) {
    const step = p.steps.find(s => s.id === from);
    if (!step || !p.steps.some(s => s.id === to)) throw Error('Choose an existing connection.');
    if (!connections(step).includes(to)) return false;
    const normal = [
      ...new Set(
        [
          step.next,
          ...(step.alternatives || []),
          ...(step.decision?.answers || []).map(a => a.next),
        ].filter(id => id && id !== to)
      ),
    ];
    if (step.next === to) step.next = normal[0] || '';
    if (step.failNext === to) step.failNext = '';
    step.alternatives = (step.alternatives || []).filter(id => id !== to && id !== step.next);
    if (step.decision) {
      step.decision.answers = step.decision.answers.filter(a => a.next !== to);
      if (step.decision.answers.length < 2) delete step.decision;
      else {
        if (!step.decision.answers.some(a => a.next === step.next))
          step.next = step.decision.answers[0].next;
        if (step.decision.defaultNext !== undefined) step.decision.defaultNext = step.next;
        step.alternatives = step.decision.answers
          .map(a => a.next)
          .filter(id => id && id !== step.next);
      }
    }
    if (p.connectors) p.connectors = p.connectors.filter(e => e.from !== from || e.to !== to);
    const child = p.steps.find(s => s.id === to);
    if (child.stackParent === from) delete child.stackParent;
    for (const scenario of p.scenarios)
      if (
        scenario.routes &&
        Object.hasOwn(scenario.routes, from) &&
        ![step.next, ...step.alternatives].includes(scenario.routes[from])
      )
        delete scenario.routes[from];
    return true;
  }
  function connector(p, from, to) {
    return (
      p.connectors?.find(e => e.from === from && e.to === to) || {
        from,
        to,
        style: 'curve',
        start: { side: 'right', offset: 0.5 },
        end: { side: 'left', offset: 0.5 },
        via: [],
      }
    );
  }
  function pruneConnectors(p) {
    if (p.connectors)
      p.connectors = p.connectors.filter(
        e =>
          p.steps.some(s => s.id === e.from && connections(s).includes(e.to)) &&
          p.steps.some(s => s.id === e.to)
      );
  }
  function setConnector(p, edge) {
    const next = copy(edge),
      probe = {
        ...p,
        connectors: (p.connectors || [])
          .filter(e => e.from !== edge.from || e.to !== edge.to)
          .concat(next),
      };
    validateCanvas(probe);
    p.connectors = probe.connectors;
  }
  // Reattach one logical link atomically; unchanged-source decision labels and scenario choices survive.
  function reconnect(p, from, to, nextFrom, nextTo, layout = connector(p, from, to)) {
    const source = p.steps.find(s => s.id === from),
      target = p.steps.find(s => s.id === nextFrom);
    if (
      !source ||
      !connections(source).includes(to) ||
      !target ||
      !p.steps.some(s => s.id === nextTo) ||
      nextFrom === nextTo
    )
      throw Error('Attach both ends to two different existing steps.');
    if ((nextFrom !== from || nextTo !== to) && connections(target).includes(nextTo))
      throw Error('Those steps are already linked. Choose a different endpoint.');
    const next = copy(p),
      step = next.steps.find(s => s.id === from);
    if (nextFrom === from && nextTo !== to) {
      if (step.next === to) step.next = nextTo;
      if (step.failNext === to) step.failNext = nextTo;
      step.alternatives = (step.alternatives || []).map(id => (id === to ? nextTo : id));
      if (step.decision) {
        step.decision.answers = step.decision.answers.map(a => ({
          ...a,
          next: a.next === to ? nextTo : a.next,
        }));
        if (step.decision.defaultNext === to) step.decision.defaultNext = nextTo;
      }
      for (const scenario of next.scenarios)
        if (scenario.routes?.[from] === to) scenario.routes[from] = nextTo;
      const child = next.steps.find(s => s.id === to);
      if (child?.stackParent === from) delete child.stackParent;
    } else if (nextFrom !== from) {
      const exception = source.failNext === to,
        normal = [
          source.next,
          ...(source.alternatives || []),
          ...(source.decision?.answers || []).map(a => a.next),
        ].includes(to);
      disconnect(next, from, to);
      const row = next.steps.find(s => s.id === nextFrom);
      if (exception && row.failNext)
        throw Error('The new source already has an exception link. Choose another source.');
      if (normal) connect(next, nextFrom, nextTo);
      if (exception) row.failNext = nextTo;
    }
    if (next.connectors)
      next.connectors = next.connectors.filter(e => e.from !== from || e.to !== to);
    setConnector(next, { ...copy(layout), from: nextFrom, to: nextTo });
    Object.assign(p, next);
  }
  function removeSteps(p, ids) {
    const targets = [...new Set(ids)].filter(id => p.steps.some(s => s.id === id));
    if (!targets.length) throw Error('Select one or more steps to delete.');
    if (targets.length >= p.steps.length) throw Error('Keep at least one process step.');
    for (const id of targets) removeStep(p, id);
  }
  function moveSteps(p, ids, dx, dy) {
    const moving = new Set(ids);
    let previous = 0;
    while (previous !== moving.size) {
      previous = moving.size;
      for (const step of p.steps) if (moving.has(step.stackParent)) moving.add(step.id);
    }
    const rows = p.steps.filter(step => moving.has(step.id));
    if (!rows.length) return;
    const internal = edge => moving.has(edge.from) && moving.has(edge.to);
    const bends = (p.connectors || []).filter(internal).flatMap(edge => edge.via);
    const limit = (axis, amount) =>
      Math.max(
        -Math.min(...rows.map(step => step[axis]), ...bends.map(point => point[axis])),
        Math.min(
          4000 - Math.max(...rows.map(step => step[axis])),
          8000 - Math.max(0, ...bends.map(point => point[axis])),
          amount
        )
      );
    const x = limit('x', dx),
      y = limit('y', dy);
    p.steps = p.steps.map(step => {
      if (!moving.has(step.id)) return step;
      const next = { ...step, x: step.x + x, y: step.y + y };
      if (next.stackParent && !moving.has(next.stackParent)) delete next.stackParent;
      return next;
    });
    if (bends.length)
      p.connectors = p.connectors.map(edge =>
        internal(edge) && edge.via.length
          ? { ...edge, via: edge.via.map(point => ({ x: point.x + x, y: point.y + y })) }
          : edge
      );
  }
  const BASE_TIME = '1970-01-01T00:00:00.000Z';
  const stamp = v => text(v, 50) && !!v && Number.isFinite(Date.parse(v));
  const link = v => v === '' || (text(v, 2000) && /^https?:\/\/[^\s<>"]+$/i.test(v));
  function values(raw) {
    const out = {};
    for (const line of String(raw || '')
      .split('\n')
      .filter(l => l.trim())) {
      const at = line.indexOf('='),
        k = line.slice(0, at).trim(),
        s = line.slice(at + 1).trim();
      if (at < 1 || !fieldOK(k) || Object.hasOwn(out, k))
        throw Error('Use one unique field = value per line.');
      out[k] = /^-?\d+(\.\d+)?$/.test(s) ? Number(s) : s;
    }
    checkValues(out);
    return out;
  }
  function checkValues(v) {
    if (!v || typeof v !== 'object' || Array.isArray(v) || Object.keys(v).length > 30)
      throw Error('Use up to 30 sample fields.');
    for (const [k, x] of Object.entries(v))
      if (
        !fieldOK(k) ||
        !(text(x, 300) || (typeof x === 'number' && Number.isFinite(x) && Math.abs(x) <= 1e12))
      )
        throw Error('Check the sample field values.');
  }
  function changes(raw) {
    return String(raw || '')
      .split('\n')
      .filter(l => l.trim())
      .map(line => {
        const m = line.match(/^(.+?)\s*(\+=|=)\s*(.*?)\s*$/);
        if (!m || !fieldOK(m[1].trim()))
          throw Error('Use Field = value or Field += number / @Other field.');
        const s = m[3],
          value = /^-?\d+(\.\d+)?$/.test(s) ? Number(s) : s;
        return { field: m[1].trim(), operator: m[2] === '+=' ? 'add' : 'set', value };
      });
  }
  function upgrade(d) {
    if (!d.workhub) d.workhub = {};
    if (d.workhub.rehearsal === undefined)
      d.workhub.rehearsal = {
        version: 1,
        processes: [],
        preferences: {
          sound: true,
          volume: 0.22,
          speed: 1,
          effects: 'expressive',
          theme: 'desk',
          explore: true,
        },
      };
    return d;
  }
  // Explicit answers extend existing routes; old processes need no migration.
  function answers(step) {
    if (step.type !== 'decision') return [];
    if (step.decision) return step.decision.answers.map(a => ({ ...a, outcome: 'success' }));
    return [
      ...[step.next, ...(step.alternatives || [])].filter(Boolean).map((next, i) => ({
        label: i === 0 ? 'Continue' : 'Alternative ' + i,
        next,
        outcome: 'success',
      })),
      ...(step.failNext ? [{ label: 'Exception', next: step.failNext, outcome: 'failure' }] : []),
    ];
  }
  function connections(step) {
    return [
      ...new Set(
        [
          step.next,
          ...(step.alternatives || []),
          step.failNext,
          ...(step.decision?.answers || []).map(a => a.next),
        ].filter(Boolean)
      ),
    ];
  }
  function validateSaved(h, maxSteps = 80) {
    const p = h?.preferences;
    if (
      !h ||
      h.version !== 1 ||
      !Array.isArray(h.processes) ||
      h.processes.length > 100 ||
      !p ||
      typeof p.sound !== 'boolean' ||
      typeof p.explore !== 'boolean' ||
      !THEMES.includes(p.theme) ||
      !['quiet', 'balanced', 'expressive'].includes(p.effects) ||
      ![0.5, 1, 1.5, 2].includes(p.speed) ||
      !Number.isFinite(p.volume) ||
      p.volume < 0 ||
      p.volume > 1
    )
      throw Error('Check rehearsal preferences.');
    const ids = new Set();
    let imageBytes = 0,
      totalSteps = 0;
    for (const process of h.processes) {
      if (
        !text(process.id, 100) ||
        !process.id ||
        ids.has(process.id) ||
        !text(process.name, 500) ||
        !process.name.trim() ||
        !text(process.notes) ||
        !stamp(process.createdAt) ||
        !stamp(process.updatedAt) ||
        !Array.isArray(process.steps) ||
        !process.steps.length ||
        process.steps.length > maxSteps ||
        !Array.isArray(process.scenarios) ||
        !process.scenarios.length ||
        process.scenarios.length > 20
      )
        throw Error('Check the saved process.');
      validateCanvas(process);
      ids.add(process.id);
      totalSteps += process.steps.length;
      const stepIds = new Set(process.steps.map(s => s.id));
      if (stepIds.size !== process.steps.length || !stepIds.has(process.startId))
        throw Error('Choose a unique starting step.');
      for (const s of process.steps) {
        if (
          !text(s.id, 100) ||
          !s.id ||
          !text(s.title, 500) ||
          !s.title.trim() ||
          !TYPES.includes(s.type) ||
          !text(s.tcode) ||
          !text(s.owner, 200) ||
          !text(s.instruction) ||
          !text(s.prerequisites) ||
          !text(s.expected) ||
          !text(s.failure) ||
          !link(s.link) ||
          !text(s.image, 180000) ||
          (s.image && !/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(s.image)) ||
          !Number.isFinite(s.x) ||
          s.x < 0 ||
          s.x > 4000 ||
          !Number.isFinite(s.y) ||
          s.y < 0 ||
          s.y > 4000 ||
          !Number.isFinite(s.duration) ||
          s.duration < 0 ||
          s.duration > 30 ||
          (s.duration > 0 && s.duration < 2) ||
          !text(s.next, 100) ||
          !text(s.failNext, 100) ||
          (s.next && !stepIds.has(s.next)) ||
          (s.failNext && !stepIds.has(s.failNext)) ||
          !Array.isArray(s.changes) ||
          s.changes.length > 30
        )
          throw Error('Check the process steps, connections or screenshot size.');
        if (s.screen !== undefined) {
          const v = s.screen;
          if (
            !v ||
            !s.image ||
            !/^[a-f0-9-]{36}$/i.test(v.key) ||
            !Number.isFinite(v.ratio) ||
            v.ratio <= 0 ||
            !Number.isInteger(v.w) ||
            v.w < 1 ||
            v.w > 960 ||
            !Number.isInteger(v.h) ||
            v.h < 1 ||
            v.h > 900 ||
            !text(v.caption, 300) ||
            !Array.isArray(v.hotspots) ||
            v.hotspots.length > 12 ||
            v.hotspots.some(
              spot =>
                !spot ||
                ![spot.x, spot.y].every(n => Number.isFinite(n) && n >= 0 && n <= 1) ||
                !text(spot.label, 150) ||
                !spot.label.trim() ||
                spot.to === s.id ||
                !stepIds.has(spot.to)
            )
          )
            throw Error('Check the screenshot size and hotspot destinations.');
        }
        if (
          STEP_FIELDS.some(k => s[k] !== undefined && !text(s[k])) ||
          (s.alternatives !== undefined &&
            (!Array.isArray(s.alternatives) ||
              s.alternatives.length > 200 ||
              new Set(s.alternatives).size !== s.alternatives.length ||
              s.alternatives.some(id => !stepIds.has(id) || id === s.next)))
        )
          throw Error('Check step references and alternative routes.');
        if (s.decision !== undefined) {
          const q = s.decision;
          if (
            s.type !== 'decision' ||
            !q ||
            !text(q.question, 500) ||
            !q.question.trim() ||
            !Array.isArray(q.answers) ||
            q.answers.length < 2 ||
            q.answers.length > 6 ||
            q.answers.some(
              a =>
                !a ||
                !text(a.label, 120) ||
                !a.label.trim() ||
                !text(a.next, 100) ||
                (a.next && !stepIds.has(a.next))
            ) ||
            new Set(q.answers.map(a => a.next)).size !== q.answers.length ||
            new Set(q.answers.map(a => a.label.trim().toLowerCase())).size !== q.answers.length ||
            (q.defaultNext !== undefined && q.defaultNext !== s.next) ||
            !q.answers.some(a => a.next === s.next) ||
            q.answers.some(a => a.next && ![s.next, ...(s.alternatives || [])].includes(a.next)) ||
            [s.next, ...(s.alternatives || [])].some(id => !q.answers.some(a => a.next === id))
          )
            throw Error(
              'Maintain a decision question and 2–6 uniquely labelled, connected answers with a default route.'
            );
        }
        imageBytes += s.image.length;
        for (const c of s.changes)
          if (
            !fieldOK(c.field) ||
            !['set', 'add'].includes(c.operator) ||
            !(
              text(c.value, 300) ||
              (typeof c.value === 'number' && Number.isFinite(c.value) && Math.abs(c.value) <= 1e12)
            )
          )
            throw Error('Check step value changes.');
      }
      const scenarios = new Set();
      for (const s of process.scenarios) {
        if (
          !text(s.id, 100) ||
          !s.id ||
          scenarios.has(s.id) ||
          !text(s.name, 200) ||
          !s.name.trim() ||
          !text(s.notes) ||
          !s.choices ||
          typeof s.choices !== 'object' ||
          Array.isArray(s.choices)
        )
          throw Error('Check process scenarios.');
        scenarios.add(s.id);
        checkValues(s.initial);
        for (const [id, outcome] of Object.entries(s.choices))
          if (!stepIds.has(id) || !['success', 'failure'].includes(outcome))
            throw Error('Choose a valid scenario branch.');
        if (
          s.routes !== undefined &&
          (!s.routes ||
            typeof s.routes !== 'object' ||
            Array.isArray(s.routes) ||
            Object.entries(s.routes).some(([id, next]) => {
              const step = process.steps.find(x => x.id === id);
              return (
                !step ||
                ![
                  step.next,
                  ...(step.alternatives || []),
                  ...(step.decision?.answers || []).map(a => a.next),
                ].includes(next)
              );
            }))
        )
          throw Error('Choose a connected scenario route.');
      }
      if (
        PROCESS_FIELDS.some(k => process[k] !== undefined && !text(process[k])) ||
        (process.archived !== undefined && typeof process.archived !== 'boolean')
      )
        throw Error('Check the process information.');
    }
    if (totalSteps > 2000 || imageBytes > 2 * 1024 * 1024)
      throw Error('Rehearsals support 2,000 steps and 2 MB of optimized screenshots in total.');
    return imageBytes;
  }
  function validate(d) {
    if (d.workhub.rehearsal.sentenceRules !== undefined)
      root.WorkHubProcessSentenceEngine.validateRules(d.workhub.rehearsal.sentenceRules);
    let imageBytes = validateSaved(d.workhub.rehearsal);
    // Older Process Hub records stay in their original collection. Validate new
    // canvas extensions without reducing their previous 200-step allowance.
    for (const original of d.workhub.processes || [])
      if (original.canvas !== undefined) {
        if (original.canvas?.version !== 1) throw Error('Check the Process Hub canvas version.');
        const p = fromHub(original);
        imageBytes += validateSaved(
          {
            version: 1,
            preferences: d.workhub.rehearsal.preferences,
            processes: [{ ...p, id: original.id }],
          },
          200
        );
      }
    if (imageBytes > 2 * 1024 * 1024) throw Error('Process screenshots support 2 MB in total.');
  }
  function normalize(p) {
    const value = copy(p);
    value.annotations ||= [];
    value.links ||= { projectId: '', noteId: '' };
    for (const k of PROCESS_FIELDS) if (value[k] === undefined) value[k] = '';
    if (value.archived === undefined) value.archived = false;
    for (const s of value.steps) {
      for (const k of STEP_FIELDS) if (s[k] === undefined) s[k] = '';
      if (s.alternatives === undefined) s.alternatives = [];
    }
    for (const s of value.scenarios) if (s.routes === undefined) s.routes = {};
    return value;
  }
  function fromHub(original) {
    const c = original.canvas || {},
      base = seed('temporary', BASE_TIME, true).steps[0];
    const p = {
      ...c,
      id: 'hub:' + original.id,
      hubId: original.id,
      name: original.name,
      notes: original.description || '',
      archived: original.archived,
      createdAt: c.createdAt || BASE_TIME,
      updatedAt: c.updatedAt || BASE_TIME,
      startId: c.startId || original.steps[0]?.id || '',
      steps: original.steps.map(s => ({
        ...base,
        ...s,
        tcode: s.tcodes || '',
        instruction: s.notes || '',
        failure: s.errors || '',
        next: s.decision?.defaultNext ?? (s.next[0] || ''),
        alternatives: s.decision
          ? s.next.filter(id => id !== (s.decision.defaultNext ?? s.next[0]))
          : s.next.slice(1),
        failNext: s.failNext || '',
        changes: s.changes || [],
      })),
      scenarios: c.scenarios || [
        { id: 'normal', name: 'Normal route', notes: '', initial: {}, choices: {}, routes: {} },
      ],
    };
    if (!original.steps.every(s => Number.isFinite(s.x) && Number.isFinite(s.y))) layout(p);
    return normalize(p);
  }
  function library(d) {
    const rows = d.workhub.rehearsal.processes.map(normalize),
      ids = new Set(rows.map(p => p.id));
    for (const raw of d.workhub.processes || []) {
      if (raw.kind === 'procedure') continue;
      const p = fromHub(raw);
      while (ids.has(p.id)) p.id = 'hub:' + p.id;
      ids.add(p.id);
      rows.push(p);
    }
    return rows;
  }
  function store(d, p) {
    const value = normalize(p);
    if (value.hubId) {
      const old = d.workhub.processes.find(x => x.id === value.hubId);
      if (!old) throw Error('This process no longer exists.');
      old.name = value.name;
      old.description = value.notes;
      old.archived = value.archived;
      old.canvas = {
        version: 1,
        annotations: value.annotations,
        ...(value.connectors ? { connectors: value.connectors } : {}),
        links: value.links,
        startId: value.startId,
        scenarios: value.scenarios,
        createdAt: value.createdAt,
        updatedAt: value.updatedAt,
        ...Object.fromEntries(PROCESS_FIELDS.map(k => [k, value[k]])),
      };
      old.steps = value.steps.map(s => ({
        ...s,
        tcodes: s.tcode,
        notes: s.instruction,
        errors: s.failure,
        next: [s.next, ...s.alternatives].filter(Boolean),
        ...(s.decision ? { decision: { ...s.decision, defaultNext: s.next } } : {}),
      }));
    } else {
      const list = d.workhub.rehearsal.processes,
        at = list.findIndex(x => x.id === value.id);
      if (at < 0) list.push(value);
      else list[at] = value;
    }
  }
  function remove(d, p) {
    if (p.hubId) d.workhub.processes = d.workhub.processes.filter(x => x.id !== p.hubId);
    else d.workhub.rehearsal.processes = d.workhub.rehearsal.processes.filter(x => x.id !== p.id);
  }
  function apply(before, list) {
    const result = copy(before),
      diff = [];
    for (const c of list) {
      if (!fieldOK(c.field)) throw Error('Invalid sample field.');
      const value =
        typeof c.value === 'string' && c.value.startsWith('@') ? result[c.value.slice(1)] : c.value;
      if (value === undefined) throw Error('Missing sample field: ' + String(c.value).slice(1));
      const old = Object.hasOwn(result, c.field) ? result[c.field] : 0;
      if (c.operator === 'add' && (typeof value !== 'number' || typeof old !== 'number'))
        throw Error('Numeric addition needs numeric sample fields.');
      result[c.field] = c.operator === 'add' ? old + value : value;
      diff.push({ field: c.field, before: old, after: result[c.field] });
    }
    checkValues(result);
    return { values: result, changes: diff };
  }
  function evaluateCondition(c, values) {
    if (!Object.hasOwn(values, c.field))
      throw Error('Missing sample field for automatic condition: ' + c.field);
    let a = values[c.field],
      b = c.value;
    if (typeof b === 'number') {
      if (typeof a !== 'number' || !Number.isFinite(a))
        throw Error('The automatic condition needs a numeric sample field: ' + c.field);
    } else {
      a = String(a).trim().toLowerCase();
      b = b.trim().toLowerCase();
    }
    return {
      eq: () => a === b,
      ne: () => a !== b,
      gt: () => a > b,
      ge: () => a >= b,
      lt: () => a < b,
      le: () => a <= b,
    }[c.operator]();
  }
  function plan(process, scenario, overrides = {}, routes = {}, visitChoices = {}) {
    const map = new Map(process.steps.map(s => [s.id, s])),
      entries = [],
      visits = new Map();
    let current = process.startId,
      state = copy(scenario.initial),
      ending = 'complete';
    while (current) {
      const s = map.get(current);
      if (!s) {
        ending = 'missing';
        break;
      }
      const times = (visits.get(current) || 0) + 1;
      visits.set(current, times);
      if (times > 4 || entries.length >= 160) {
        ending = 'loop-guard';
        break;
      }
      const chosen =
          visitChoices[entries.length]?.id === s.id ? visitChoices[entries.length] : null,
        outcome = chosen?.outcome || overrides[s.id] || scenario.choices[s.id] || 'success',
        before = copy(state),
        applied =
          outcome === 'failure' ? { values: before, changes: [] } : apply(before, s.changes),
        nextId = chosen
          ? chosen.next
          : outcome === 'failure'
            ? s.failNext
            : Object.hasOwn(routes, s.id)
              ? routes[s.id]
              : (scenario.routes?.[s.id] ??
                (s.sentenceCondition
                  ? s.decision.answers[
                      evaluateCondition(s.sentenceCondition, applied.values) ? 0 : 1
                    ].next
                  : s.next));
      if (chosen && !answers(s).some(a => a.next === nextId && a.outcome === outcome))
        throw Error('Choose a connected decision answer.');
      if (
        nextId &&
        outcome !== 'failure' &&
        ![
          s.next,
          ...(s.alternatives || []),
          ...(s.decision?.answers || []).map(a => a.next),
        ].includes(nextId)
      )
        throw Error('Choose a connected next step.');
      state = applied.values;
      entries.push({
        id: s.id,
        type: s.type,
        title: s.title,
        outcome,
        before,
        values: copy(state),
        changes: applied.changes,
        nextId,
        instruction:
          outcome === 'failure'
            ? s.failure || 'This sample step failed.'
            : s.instruction || s.expected,
        duration:
          s.duration ||
          Math.max(3, Math.min(16, 3 + (s.instruction + s.expected).split(/\s+/).length / 3.5)),
      });
      if (outcome === 'failure' && !nextId) ending = 'failed';
      current = nextId;
    }
    return { entries, ending, values: copy(state) };
  }
  // Re-plan only the unfinished part of a live edit. Past sample changes must not run twice.
  function resumePlan(
    process,
    scenario,
    previous,
    index,
    elapsed,
    overrides = {},
    routes = {},
    visitChoices = {}
  ) {
    const entry = previous?.entries[index];
    if (!entry)
      return {
        route: plan(process, scenario, overrides, routes, visitChoices),
        index: 0,
        elapsed: 0,
      };
    const current = process.steps.find(s => s.id === entry.id),
      startId =
        current?.id ||
        (process.steps.some(s => s.id === entry.nextId) ? entry.nextId : process.startId),
      prefix = previous.entries.slice(0, index),
      choices = Object.fromEntries(
        Object.entries(visitChoices)
          .filter(([at]) => Number(at) >= index)
          .map(([at, choice]) => [Number(at) - index, choice])
      ),
      tail = plan(
        { ...process, startId },
        { ...scenario, initial: current ? entry.before : entry.values },
        overrides,
        routes,
        choices
      ),
      entries = [],
      visits = new Map();
    let ending = tail.ending;
    for (const row of [...prefix, ...tail.entries]) {
      const count = (visits.get(row.id) || 0) + 1;
      if (entries.length >= 160 || count > 4) {
        ending = 'loop-guard';
        break;
      }
      visits.set(row.id, count);
      entries.push(row);
    }
    const at = Math.min(prefix.length, entries.length),
      duration = entries[at]?.duration || entry.duration;
    return {
      route: { entries, ending, values: copy(entries.at(-1)?.values || scenario.initial) },
      index: at,
      elapsed: current ? Math.min(elapsed, entry.duration * 1000) * (duration / entry.duration) : 0,
    };
  }
  function layout(process) {
    const nodes = new Map(process.steps.map(s => [s.id, s])),
      depth = new Map([[process.startId, 0]]),
      queue = [process.startId],
      rows = new Map();
    while (queue.length) {
      const id = queue.shift(),
        s = nodes.get(id);
      if (!s) continue;
      for (const next of connections(s))
        if (next && nodes.has(next) && !depth.has(next)) {
          depth.set(next, Math.min(14, depth.get(id) + 1));
          queue.push(next);
        }
    }
    let spare = 0;
    const occupied = new Set();
    for (const s of process.steps) {
      const preferred = depth.has(s.id) ? depth.get(s.id) : spare++ % 4,
        n = rows.get(preferred) || 0;
      rows.set(preferred, n + 1);
      let col = (preferred + Math.floor(n / 20)) % 15,
        row = n % 20;
      while (occupied.has(col + ':' + row)) {
        col = (col + 1) % 15;
        if (col === 0) row = (row + 1) % 20;
      }
      occupied.add(col + ':' + row);
      s.x = 50 + col * 260;
      s.y = 55 + row * 180;
    }
    return process;
  }
  function seed(id, now, blank = false) {
    const step = (sid, title, type, next = '', extra = {}) => ({
      id: sid,
      title,
      type,
      tcode: '',
      owner: 'Me',
      instruction: '',
      prerequisites: '',
      expected: '',
      failure: '',
      link: '',
      image: '',
      x: 0,
      y: 0,
      duration: 0,
      next,
      failNext: '',
      changes: [],
      ...extra,
    });
    const p = {
      id,
      name: blank ? 'My new process' : 'Procure to pay · personal rehearsal',
      notes:
        'Sample learning flow. Values and routes follow your definitions; nothing is posted to SAP.',
      startId: 'po',
      createdAt: now,
      updatedAt: now,
      steps: blank
        ? [step('po', 'First step', 'task', 'finish'), step('finish', 'Finished', 'result')]
        : [
            step('po', 'Create purchase order', 'document', 'approve', {
              tcode: 'ME21N',
              instruction:
                'Review the supplier, material, quantity and agreed price. Save the sample purchase order.',
              expected: 'A purchase order is ready for release.',
              changes: [
                { field: 'Ordered quantity', operator: 'set', value: 100 },
                { field: 'Order value', operator: 'set', value: 1000 },
              ],
            }),
            step('approve', 'Approve the order', 'approval', 'gr', {
              instruction: 'Check the order and choose the route for this rehearsal.',
              expected: 'The sample order is approved.',
              failure: 'Approval was rejected. Review the order before trying again.',
              failNext: 'rework',
              changes: [{ field: 'PO status', operator: 'set', value: 'Approved' }],
            }),
            step('gr', 'Receive the delivery', 'document', 'match', {
              tcode: 'MIGO',
              instruction: 'Check the delivered quantity and record the sample goods receipt.',
              expected: 'Stock and received quantity are updated.',
              changes: [
                { field: 'Received quantity', operator: 'add', value: '@Delivery quantity' },
              ],
            }),
            step('match', 'Does the delivery match?', 'decision', 'invoice', {
              instruction:
                'Inspect ordered and received quantities. Choose your defined normal or exception route.',
              expected: 'Continue using the route saved for this scenario.',
              failure: 'The delivery is partial. Follow up before continuing.',
              failNext: 'followup',
            }),
            step('invoice', 'Verify supplier invoice', 'document', 'finish', {
              tcode: 'MIRO',
              instruction: 'Compare the invoice with the sample order and receipt.',
              expected: 'Invoice verification is complete for this example.',
              changes: [{ field: 'Invoice status', operator: 'set', value: 'Verified' }],
            }),
            step('finish', 'Process complete', 'result', '', {
              instruction: 'Review the final values and the rehearsal journal.',
              expected: 'This sample route is complete.',
            }),
            step('rework', 'Revise rejected order', 'task', 'approve', {
              tcode: 'ME22N',
              instruction: 'Correct the sample order and request another review.',
              changes: [{ field: 'PO status', operator: 'set', value: 'Revised' }],
            }),
            step('followup', 'Follow up remaining delivery', 'task', 'invoice', {
              instruction:
                'Record the partial-delivery follow-up. This illustrative route continues to invoice review; adapt it to your process.',
              changes: [{ field: 'Follow-up', operator: 'set', value: 'Delivery owner contacted' }],
            }),
          ],
      scenarios: blank
        ? [{ id: 'normal', name: 'Normal route', notes: '', initial: {}, choices: {} }]
        : [
            {
              id: 'normal',
              name: 'Normal flow',
              notes: 'Full delivery and approval.',
              initial: { 'Delivery quantity': 100, 'Received quantity': 0, 'PO status': 'Draft' },
              choices: {},
            },
            {
              id: 'partial',
              name: 'Partial delivery',
              notes: 'An explicitly defined exception route.',
              initial: { 'Delivery quantity': 60, 'Received quantity': 0, 'PO status': 'Draft' },
              choices: { match: 'failure' },
            },
            {
              id: 'rejected',
              name: 'Approval rejection',
              notes:
                'Revisit the approval until the bounded loop guard stops this sample. Choose Success during playback to recover.',
              initial: { 'Delivery quantity': 100, 'Received quantity': 0, 'PO status': 'Draft' },
              choices: { approve: 'failure' },
            },
          ],
    };
    return layout(p);
  }
  function point(a, b, t, edge) {
    if (root.WorkHubProcessCanvasArt?.linkGeometry)
      return root.WorkHubProcessCanvasArt.linkGeometry(a, b, edge).point(t);
    const x1 = a.x + 210,
      y1 = a.y + 50,
      x2 = b.x,
      y2 = b.y + 50,
      k = Math.max(70, Math.abs(x2 - x1) * 0.45),
      u = 1 - t;
    return {
      x: u * u * u * x1 + 3 * u * u * t * (x1 + k) + 3 * u * t * t * (x2 - k) + t * t * t * x2,
      y: u * u * u * y1 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y2,
    };
  }
  function path(a, b, edge) {
    if (root.WorkHubProcessCanvasArt?.linkGeometry)
      return root.WorkHubProcessCanvasArt.linkGeometry(a, b, edge).path;
    const k = Math.max(70, Math.abs(b.x - a.x - 210) * 0.45);
    return `M ${a.x + 210} ${a.y + 50} C ${a.x + 210 + k} ${a.y + 50}, ${b.x - k} ${b.y + 50}, ${b.x} ${b.y + 50}`;
  }
  root.WorkHubRehearsalEngine = {
    TYPES,
    THEMES,
    answers,
    connections,
    PROCESS_FIELDS,
    STEP_FIELDS,
    TYPE_LABELS,
    TYPE_ICONS,
    ENTITY_FIELDS,
    validateCanvas,
    evaluateCondition,
    connect,
    disconnect,
    connector,
    setConnector,
    pruneConnectors,
    reconnect,
    removeStep,
    removeSteps,
    moveSteps,
    upgrade,
    validate,
    values,
    changes,
    apply,
    plan,
    resumePlan,
    layout,
    seed,
    point,
    path,
    copy,
    normalize,
    fromHub,
    library,
    store,
    remove,
  };
})(window);
