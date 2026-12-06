(function (root) {
  'use strict';
  const E = root.WorkHubDrawEngine;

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
      refreshRequested = false,
      problem = '',
      saveProblem = '';
    let nextRead = 0,
      nextWrite = 0,
      storageFailed = false,
      timer;
    const active = () => !closed && valid();
    try {
      for (const [id, data] of JSON.parse(root.sessionStorage.getItem(storageKey) || '[]').slice(
        0,
        60
      ))
        if (E.uuid.test(id) && (data === null || E.valid(data))) pending.set(id, data);
    } catch {}
    function store() {
      try {
        if (pending.size) root.sessionStorage.setItem(storageKey, JSON.stringify([...pending]));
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
      for (const [id, data] of revision < 0 ? [] : pending) {
        if (data) displayed.set(id, data);
        else displayed.delete(id);
      }
      return {
        objects: displayed,
        live,
        ready: revision >= 0,
        pending: pending.size,
        message:
          saveProblem ||
          problem ||
          (pending.size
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
      if (!active() || writing || revision < 0 || !pending.size || Date.now() < nextWrite) return;
      writing = true;
      const [id, item] = pending.entries().next().value;
      try {
        const { data, error } = await client.rpc('workhub_draw_board', {
          p_id: id,
          p_object: item,
        });
        if (!active()) return;
        if (error) throw error;
        accept(data);
        if (pending.get(id) === item) pending.delete(id);
        store();
        saveProblem = '';
        send('change', id);
      } catch (error) {
        if (!active()) return;
        if (['54000', '22023'].includes(error.code)) {
          if (pending.get(id) === item) pending.delete(id);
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
    function edit(id, data) {
      if (!active() || revision < 0 || !E.uuid.test(id) || (data !== null && !E.valid(data)))
        return false;
      if (!pending.has(id) && pending.size >= 60) {
        saveProblem = 'Wait for pending edits to sync before drawing more.';
        changed();
        return false;
      }
      pending.set(id, data);
      store();
      changed();
      void write();
      return true;
    }
    channel
      .on('broadcast', { event: 'board' }, ({ payload }) => {
        if (!active() || !payload || !E.uuid.test(payload.sender) || payload.sender === sender)
          return;
        if (payload.type === 'change' && E.uuid.test(payload.value)) {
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
