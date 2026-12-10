(function (root) {
  'use strict';
  const E = root.WorkHubDrawEngine;
  const outboxLimit = 60;
  const boardLimit = 600;

  function connect({ client, owner, valid, changed, incoming, joined }) {
    const sender = root.crypto.randomUUID();
    const storageKey = 'workhub.draw-board.outbox:' + owner;
    const pending = new Map();
    let objects = new Map(),
      revision = -1,
      live = false,
      closed = false;
    let reading = false,
      writing = false,
      clearing = false,
      refreshRequested = false,
      problem = '',
      saveProblem = '';
    let nextRead = 0,
      nextWrite = 0,
      storageFailed = false,
      timer;
    const active = () => !closed && valid();
    try {
      for (const [id, data, existing] of JSON.parse(
        root.sessionStorage.getItem(storageKey) || '[]'
      ).slice(0, boardLimit))
        if (E.uuid.test(id) && (data === null || E.valid(data)))
          pending.set(id, { data, existing: existing === true });
    } catch {}
    function store() {
      try {
        if (pending.size)
          root.sessionStorage.setItem(
            storageKey,
            JSON.stringify([...pending].map(([id, { data, existing }]) => [id, data, existing]))
          );
        else root.sessionStorage.removeItem(storageKey);
        storageFailed = false;
      } catch {
        storageFailed = true;
      }
    }
    const channel = client.channel('workhub-draw:' + owner, {
      config: { private: true, broadcast: { self: false } },
    });
    function send(type, value = null) {
      if (!active() || !live) return;
      void channel
        .send({ type: 'broadcast', event: 'board', payload: { sender, type, value } })
        .catch(() => {});
    }
    function accept(data) {
      if (
        !data ||
        !Number.isSafeInteger(data.revision) ||
        data.revision < revision ||
        !Array.isArray(data.objects)
      )
        return;
      revision = data.revision;
      objects = new Map(
        data.objects
          .filter(row => E.uuid.test(row?.id) && E.valid(row.data))
          .map(row => [row.id, row.data])
      );
    }
    function state() {
      const displayed = new Map(objects);
      for (const [id, { data, existing }] of revision < 0 ? [] : pending) {
        if (existing && !displayed.has(id)) continue;
        if (data) displayed.set(id, data);
        else displayed.delete(id);
      }
      return {
        objects: displayed,
        revision,
        live,
        ready: revision >= 0,
        clearing,
        pending: pending.size,
        message:
          saveProblem ||
          problem ||
          (clearing
            ? 'Clearing the board…'
            : pending.size
              ? storageFailed
                ? 'Saving… Keep this tab open.'
                : 'Saving to your board…'
              : revision < 0
                ? 'Opening your board…'
                : live
                  ? 'Live sync on'
                  : 'Reconnecting live sync…'),
      };
    }
    async function read() {
      if (!active() || reading) return;
      reading = true;
      nextRead = Date.now() + 3000;
      try {
        const { data, error } = await client.rpc('workhub_draw_board', { p_revision: revision });
        if (!active()) return;
        if (error) throw error;
        accept(data);
        problem = '';
      } catch (error) {
        if (!active()) return;
        if (error.code === '42501') {
          objects.clear();
          revision = -1;
        }
        problem =
          error.code === '42501'
            ? 'Draw Board access is required.'
            : 'Could not reach the board. Reconnecting…';
      } finally {
        reading = false;
        if (active()) {
          changed();
          if (refreshRequested) {
            refreshRequested = false;
            void read();
          }
        }
      }
    }
    async function write() {
      if (
        !active() ||
        writing ||
        clearing ||
        revision < 0 ||
        !pending.size ||
        Date.now() < nextWrite
      )
        return;
      writing = true;
      const [id, entry] = pending.entries().next().value;
      try {
        const { data, error } = await client.rpc('workhub_draw_board', {
          p_id: id,
          p_object: entry.data,
          ...(entry.existing || objects.has(id) ? { p_revision: revision } : {}),
        });
        if (!active()) return;
        if (error) throw error;
        accept(data);
        const queued = pending.get(id);
        if (queued === entry || data?.applied === false) pending.delete(id);
        else if (queued && entry.data) queued.existing = true;
        store();
        saveProblem = '';
        if (data?.applied !== false) send('change', id);
      } catch (error) {
        if (!active()) return;
        if (['54000', '22023'].includes(error.code)) {
          if (pending.get(id) === entry) pending.delete(id);
          store();
          saveProblem =
            error.code === '54000'
              ? 'This board is full. Undo an object before adding more.'
              : 'This drawing is too large to save.';
        } else {
          if (error.code === '42501') {
            objects.clear();
            revision = -1;
          }
          nextWrite = Date.now() + 3000;
          saveProblem =
            error.code === '42501'
              ? 'Draw Board access is required.'
              : 'Saving offline. Your changes will retry when connected.';
        }
      } finally {
        writing = false;
        if (active()) {
          changed();
          void write();
        }
      }
    }
    function edit(id, data, existing = false) {
      if (
        !active() ||
        clearing ||
        revision < 0 ||
        !E.uuid.test(id) ||
        (data !== null && !E.valid(data))
      )
        return false;
      if (!pending.has(id) && pending.size >= outboxLimit) {
        saveProblem = 'Wait for pending edits to sync before drawing more.';
        changed();
        return false;
      }
      pending.set(id, { data, existing: pending.get(id)?.existing ?? existing });
      flushEdits();
      return true;
    }
    function addObjects(additions, restoring = false) {
      if (!active() || clearing || revision < 0 || !additions.size) return false;
      const limit = restoring ? boardLimit : outboxLimit;
      if (additions.size + pending.size > limit) {
        saveProblem =
          !restoring && additions.size > limit
            ? 'Paste up to 60 objects at a time.'
            : 'Wait for pending edits to sync before adding more objects.';
        changed();
        return false;
      }
      const displayed = state().objects;
      if (displayed.size + additions.size > boardLimit) {
        saveProblem = 'This board is full. Delete some objects before adding more.';
        changed();
        return false;
      }
      for (const [id, data] of additions) pending.set(id, { data, existing: false });
      saveProblem = '';
      flushEdits();
      return true;
    }
    function flushEdits() {
      store();
      changed();
      void write();
    }
    async function clear(expected) {
      if (!active() || clearing || writing || pending.size || revision < 0) return false;
      if (expected !== revision) {
        saveProblem = 'The board changed. Review it before clearing again.';
        changed();
        return false;
      }
      clearing = true;
      saveProblem = '';
      changed();
      try {
        const { data, error } = await client.rpc('workhub_draw_board', {
          p_revision: expected,
          p_object: { clear: true },
        });
        if (!active()) return false;
        if (error) throw error;
        if (!data || !Array.isArray(data.objects)) throw Error('Missing board state.');
        accept(data);
        if (data.applied === false) {
          saveProblem = 'The board changed. Review it before clearing again.';
          return false;
        }
        send('clear');
        return true;
      } catch {
        if (active()) {
          saveProblem = 'Could not confirm that the board cleared. Reconnecting…';
          void read();
        }
        return false;
      } finally {
        clearing = false;
        if (active()) changed();
      }
    }
    async function batch(edits, expected = revision) {
      if (!active() || clearing || writing || pending.size || revision < 0 || expected !== revision)
        return false;
      if (
        !edits.size ||
        [...edits].some(([id, data]) => !objects.has(id) || (data !== null && !E.valid(data)))
      )
        return false;
      clearing = true;
      saveProblem = '';
      changed();
      try {
        const { data, error } = await client.rpc('workhub_draw_board_batch', {
          p_revision: expected,
          p_changes: Object.fromEntries(edits),
        });
        if (!active()) return false;
        if (error) throw error;
        if (!data || !Array.isArray(data.objects)) throw Error('Missing board state.');
        accept(data);
        if (data.applied === false) {
          saveProblem = 'The board changed. Review your selection and try again.';
          return false;
        }
        send('refresh');
        return true;
      } catch {
        if (active()) {
          saveProblem = 'Could not confirm the group edit. Reconnecting…';
          void read();
        }
        return false;
      } finally {
        clearing = false;
        if (active()) changed();
      }
    }
    channel
      .on('broadcast', { event: 'board' }, ({ payload }) => {
        if (!active() || !payload || !E.uuid.test(payload.sender) || payload.sender === sender)
          return;
        if (
          payload.type === 'clear' ||
          payload.type === 'refresh' ||
          (payload.type === 'change' && E.uuid.test(payload.value))
        ) {
          if (reading) refreshRequested = true;
          else void read();
        }
        incoming(payload);
      })
      .subscribe(status => {
        if (!active()) return;
        live = status === 'SUBSCRIBED';
        if (live) {
          void read();
          joined();
        }
        changed();
      });
    timer = root.setInterval(() => {
      if (!active()) return;
      if (Date.now() >= nextRead + (live ? 9000 : 0)) void read();
      void write();
    }, 1250);
    void read();
    return {
      state,
      edit,
      addObjects,
      clear,
      batch,
      send,
      stop() {
        closed = true;
        live = false;
        root.clearInterval(timer);
        void client.removeChannel(channel).catch(() => {});
      },
    };
  }
  root.WorkHubDrawSync = { connect };
})(window);
