/** Remember view filters on this browser, scoped to the active account and view. */
(function (root) {
  'use strict';
  const prefix = 'workhub.filters.v1:';
  const copy = value => JSON.parse(JSON.stringify(value));
  let currentAccount = '',
    accountEpoch = 0;

  function track(view, read, restore, viewDefaults) {
    let defaults;
    let lastKey, lastEpoch, lastAccountEpoch, lastValue;
    return function remember(owner = currentAccount, scope = '', epoch = '') {
      defaults ??= copy(read());
      const key = owner ? prefix + [owner, view, scope].map(encodeURIComponent).join(':') : '';
      if (key !== lastKey || epoch !== lastEpoch || lastAccountEpoch !== accountEpoch) {
        let stored;
        try {
          if (key) stored = JSON.parse(root.localStorage.getItem(key));
        } catch {}
        const next = copy(viewDefaults ? viewDefaults() : defaults);
        for (const [name, fallback] of Object.entries(next)) {
          const value = stored?.[name];
          if (
            value !== undefined &&
            value !== null &&
            typeof value === typeof fallback &&
            Array.isArray(value) === Array.isArray(fallback)
          )
            next[name] = value;
        }
        restore(next);
        lastKey = key;
        lastEpoch = epoch;
        lastAccountEpoch = accountEpoch;
        lastValue = JSON.stringify(read());
        return;
      }
      if (!key) return;
      const value = JSON.stringify(read());
      if (value === lastValue) return;
      try {
        root.localStorage.setItem(key, value);
      } catch {}
      lastValue = value;
    };
  }

  root.WorkHubFilterMemory = {
    account(owner) {
      if (currentAccount === owner) return;
      currentAccount = owner;
      accountEpoch++;
    },
    track,
  };
})(window);
