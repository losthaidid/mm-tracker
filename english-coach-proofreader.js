/* Run the on-device proofreader off the editor's main thread. */
(function (root) {
  'use strict';

  const script = root.document?.currentScript?.src || root.location?.href;
  const cutsCharacter = (text, at) =>
    /[\uD800-\uDBFF]/.test(text[at - 1] ?? '') && /[\uDC00-\uDFFF]/.test(text[at] ?? '');

  function suggestion(text, match) {
    if (!match || typeof match.rule !== 'string') return;
    let { start, end } = match;
    if (
      !Number.isInteger(start) ||
      !Number.isInteger(end) ||
      start < 0 ||
      end < start ||
      end > text.length ||
      cutsCharacter(text, start) ||
      cutsCharacter(text, end) ||
      typeof match.message !== 'string' ||
      !match.message.trim()
    )
      return;

    let original = text.slice(start, end);
    if (match.rule.startsWith('MORFOLOGIK_RULE_')) {
      const referenceCode = /^[A-Z][A-Z0-9./_-]+$/.test(original);
      const possibleName =
        /^\p{Lu}\p{Ll}+$/u.test(original) &&
        (/(?:^|[^\p{L}])\p{Lu}\p{Ll}+[ \t]+$/u.test(text.slice(0, start)) ||
          /^[ \t]+\p{Lu}\p{Ll}+(?!\p{L})/u.test(text.slice(end)));
      if (referenceCode || possibleName) return;
    }
    if (match.rule === 'HE_VERB_AGR' && /\band\s+(?:he|she|it)\s+$/i.test(text.slice(0, start)))
      return;
    let replacement = Array.isArray(match.replacements)
      ? match.replacements.find(item => typeof item === 'string' && item !== original)
      : undefined;
    if (start === end) {
      // Anchor insertions to a neighbouring character in the same editor line.
      const before = /[^\r\n\t](?![\s\S])/u.exec(text.slice(0, start))?.[0];
      const after = /^[^\r\n\t]/u.exec(text.slice(end))?.[0];
      if (before) {
        start -= before.length;
        original = before;
        if (replacement !== undefined) replacement = before + replacement;
      } else if (after) {
        end += after.length;
        original = after;
        if (replacement !== undefined) replacement += after;
      } else return;
    }

    const engine = root.WorkHubEnglishCoachEngine;
    let edit;
    if (
      replacement !== undefined &&
      !/[\r\n\t]/.test(original + replacement) &&
      text.length - original.length + replacement.length <= engine.maxText
    ) {
      edit = engine.changedRange(original, replacement, start);
      if (cutsCharacter(text, edit.start) || cutsCharacter(text, edit.end))
        edit = { start, end, replacement };
    }
    return {
      id: 'proofreading:' + match.rule,
      type: match.category || 'Grammar',
      reason: match.message.slice(0, 600),
      start,
      end,
      original,
      replacement: edit ? replacement : null,
      edit,
    };
  }

  function create() {
    let worker, pending;

    function finish(error, matches) {
      if (!pending) return;
      const { resolve, reject, timer, text } = pending;
      pending = null;
      root.clearTimeout(timer);
      if (error) reject(error);
      else resolve(matches.map(match => suggestion(text, match)).filter(Boolean));
    }

    function stop() {
      worker?.terminate();
      worker = null;
      finish(new Error('The proofreading worker closed.'));
    }

    function start() {
      const instance = new root.Worker(
        new URL('./english-coach-proofreader-worker.mjs?v=1', script),
        {
          type: 'module',
        }
      );
      instance.onmessage = ({ data }) => {
        if (worker !== instance) return;
        if (Array.isArray(data?.matches)) finish(null, data.matches);
        else stop();
      };
      instance.onerror = () => {
        if (worker === instance) stop();
      };
      return instance;
    }

    return {
      get available() {
        return typeof root.Worker === 'function';
      },
      check(text) {
        return new Promise((resolve, reject) => {
          if (pending) return reject(new Error('A draft is already being checked.'));
          worker ??= start();
          pending = { resolve, reject, text, timer: root.setTimeout(stop, 60000) };
          try {
            worker.postMessage(text);
          } catch {
            stop();
          }
        });
      },
      stop,
    };
  }

  function additionalIssues(local, proofread) {
    const occupied = local.map(issue => issue.edit ?? issue);
    return proofread.filter(issue => {
      const range = issue.edit ?? issue;
      if (occupied.some(other => range.start < other.end && other.start < range.end)) return false;
      occupied.push(range);
      return true;
    });
  }

  function afterEdit(review, edit, text) {
    const expected =
      review.text.slice(0, edit.start) + edit.replacement + review.text.slice(edit.end);
    if (text !== expected) return null;
    const shift = edit.replacement.length - (edit.end - edit.start);
    const offset = range => ({ ...range, start: range.start + shift, end: range.end + shift });
    const issues = [];
    for (const issue of review.issues) {
      if (issue.end <= edit.start) issues.push(issue);
      else if (issue.start >= edit.end)
        issues.push({ ...offset(issue), edit: issue.edit ? offset(issue.edit) : undefined });
    }
    return { text, issues };
  }

  root.WorkHubEnglishCoachProofreader = { create, additionalIssues, afterEdit };
})(globalThis);
