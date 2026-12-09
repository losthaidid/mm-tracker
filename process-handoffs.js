/** A maintained transfer belongs to a specific connection and follows its playback route. */
(function (root) {
  'use strict';
  const types = { form: 'Form', email: 'Email', document: 'Document', other: 'Other' };
  const esc = value =>
    String(value ?? '').replace(
      /[&<>"']/g,
      c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
    );
  const safeLink = value => /^https?:\/\/[^\s<>"]+$/i.test(value || '');
  function fields(handoff = {}) {
    return `<details class="ph-handoff-fields"${handoff.title ? ' open' : ''}><summary>What gets handed over</summary>
      <label>Item name<input name="handoffTitle" maxlength="200" value="${esc(handoff.title)}"></label>
      <label>Type<select name="handoffType">${Object.entries(types)
        .map(
          ([value, label]) =>
            `<option value="${value}"${handoff.type === value ? ' selected' : ''}>${label}</option>`
        )
        .join('')}</select></label>
      <label>Preview text<textarea name="handoffText" maxlength="2500" rows="4">${esc(handoff.text)}</textarea></label>
      <label>Reference URL<input name="handoffUrl" type="url" maxlength="2000" placeholder="https://" value="${esc(handoff.url)}"></label>
      <p>Keep this blank to omit the handoff preview. Use preview text to show the form fields, email, or document summary.</p></details>`;
  }
  function read(edge, value) {
    const title = value('handoffTitle').trim(),
      text = value('handoffText').trim(),
      url = value('handoffUrl').trim();
    if (!title && !text && !url) {
      delete edge.handoff;
      return;
    }
    if (!title) throw Error('Enter a name for the handoff item.');
    edge.handoff = { title, type: value('handoffType'), text, url };
  }
  function active(process, entries, index, outgoing, waiting = false) {
    const previous = entries[index - 1],
      current = entries[index];
    const look = entry => {
      if (!entry?.nextId) return null;
      const transfer = root.WorkHubRehearsalEngine.connector(
        process,
        entry.id,
        entry.nextId
      ).handoff;
      if (!transfer) return null;
      return {
        ...transfer,
        sender: process.steps.find(s => s.id === entry.id)?.owner.trim() || 'Unassigned',
        receiver: process.steps.find(s => s.id === entry.nextId)?.owner.trim() || 'Unassigned',
      };
    };
    const inbound = previous?.nextId === current?.id ? look(previous) : null;
    if (waiting) return inbound;
    return outgoing ? look(current) || inbound : inbound || look(current);
  }
  function card(item, allowLink = true) {
    if (!item) return '';
    return `<section class="ph-handoff-card" aria-label="Handoff preview">
      <small>${esc(item.sender)} → ${esc(item.receiver)}</small>
      <strong>${esc(types[item.type])} · ${esc(item.title)}</strong>
      ${item.text ? `<p>${esc(item.text)}</p>` : ''}
      ${allowLink && safeLink(item.url) ? `<a href="${esc(item.url)}" target="_blank" rel="noopener noreferrer">Open reference</a>` : ''}
    </section>`;
  }
  root.WorkHubProcessHandoffs = { fields, read, active, card };
})(window);
