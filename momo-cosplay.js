/** Local, account-scoped wardrobe rotation and finite character routines; never writes to Supabase. */
(function (root) {
  'use strict';
  const data = root.WorkHubMomoCosplayData;
  const series = new Map(data.SERIES.map(row => [row.id, row]));
  const looks = data.CHARACTERS.flatMap(character =>
    character.outfits.map(outfit => ({
      key: character.id + '/' + outfit.id,
      character,
      outfit,
      series: series.get(character.seriesId),
    }))
  );
  const byKey = new Map(looks.map(row => [row.key, row]));
  // Pattern IDs are stable; display names can differ in spelling or punctuation.
  const BACKGROUND_SERIES = Object.freeze({
    'naruto-clouds': 'naruto',
    'one-piece-voyage': 'one-piece',
    'dragon-ball-orbs': 'dragon-ball',
    'demon-slayer-checks': 'demon-slayer',
    'sailor-moon-prism': 'sailor-moon',
    'pokemon-trainer': 'pokemon',
    'doraemon-pocket': 'doraemon',
    'totoro-forest': 'my-neighbor-totoro',
    'spirited-lanterns': 'spirited-away',
    'howl-starlight': 'howls-moving-castle',
    'jujutsu-charms': 'jujutsu-kaisen',
    'titan-wings': 'attack-on-titan',
    'bleach-butterflies': 'bleach',
    'one-punch-impact': 'one-punch-man',
    'spy-family-signals': 'spy-family',
    'haikyu-court': 'haikyu',
    'hero-academia-panels': 'my-hero-academia',
    'fullmetal-alchemy': 'fullmetal-alchemist',
    'evangelion-grid': 'neon-genesis-evangelion',
    'sakura-clow': 'cardcaptor-sakura',
    'spongebob-bottom': 'spongebob-squarepants',
    'adventure-candy': 'adventure-time',
    'simpsons-skies': 'the-simpsons',
    'powerpuff-sparks': 'the-powerpuff-girls',
    'avatar-elements': 'avatar-the-last-airbender',
    'steven-gems': 'steven-universe',
    'gravity-pines': 'gravity-falls',
    'rick-portals': 'rick-and-morty',
    'tom-jerry-chase': 'tom-and-jerry',
    'looney-rings': 'looney-tunes',
    'scooby-mystery': 'scooby-doo',
    'titans-tower': 'teen-titans',
    'ben-alien': 'ben-10',
    'dexter-lab': 'dexters-laboratory',
    'courage-twilight': 'courage-the-cowardly-dog',
    'flintstones-bedrock': 'the-flintstones',
    'jetsons-orbit': 'the-jetsons',
    'ducktales-treasure': 'ducktales',
    'pooh-honey': 'winnie-the-pooh',
    'mickey-classic': 'mickey-and-friends',
  });
  const pools = new Map(
    [...series.keys()].map(id => [id, looks.filter(row => row.series.id === id)])
  );
  const STORE = 'mm-tracker.momo-cosplay.v1:';
  const runtime = { owner: null, key: '', pool: [], current: null, recent: [], nextRotation: 0 };
  const esc = value =>
    String(value ?? '').replace(
      /[&<>"']/g,
      c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
    );
  const enabled = p => p.cosplayEnabled !== false;
  const selectedSeries = p => series.get(BACKGROUND_SERIES[p.patternSet]) || null;
  function collectionFor(p) {
    if (!enabled(p)) return null;
    const matched = selectedSeries(p);
    const ids =
      p.cosplaySource === 'collections'
        ? [...new Set(p.cosplaySeries || [])].filter(id => series.has(id)).sort()
        : matched
          ? [matched.id]
          : [];
    if (!ids.length) return null;
    // Matching one series and choosing it independently share the same outfit history.
    return { key: ids.join(','), ids };
  }
  const activeFor = p => !!collectionFor(p);
  const delayRotation = () => Date.now() + 480000 + Math.random() * 240000;
  function save() {
    if (!runtime.owner || !runtime.current) return;
    try {
      root.localStorage.setItem(
        STORE + runtime.owner + ':' + runtime.key,
        JSON.stringify({ key: runtime.current.key, recent: runtime.recent.slice(-8) })
      );
    } catch (_) {
      /* Local storage may be unavailable. */
    }
  }
  function choose() {
    const candidates = runtime.pool.filter(
      row => row.character.id !== runtime.current?.character.id && !runtime.recent.includes(row.key)
    );
    if (!candidates.length) return null;
    runtime.current = candidates[Math.floor(Math.random() * candidates.length)];
    runtime.recent = [...runtime.recent, runtime.current.key].slice(-8);
    runtime.nextRotation = delayRotation();
    save();
    return runtime.current;
  }
  function ensure(owner, collection) {
    const key = collection?.key || '';
    if (runtime.owner === owner && runtime.key === key) return runtime.current;
    runtime.owner = owner || '';
    runtime.key = key;
    runtime.current = null;
    runtime.recent = [];
    runtime.pool = owner && collection ? collection.ids.flatMap(id => pools.get(id)) : [];
    if (!runtime.pool.length) return null;
    const included = look => look && collection.ids.includes(look.series.id);
    try {
      // Adopt an earlier unrestricted look only if it belongs to this collection.
      const stored = JSON.parse(
        root.localStorage.getItem(STORE + owner + ':' + key) ||
          root.localStorage.getItem(STORE + owner) ||
          'null'
      );
      const restored = byKey.get(stored?.key);
      runtime.current = included(restored) ? restored : null;
      runtime.recent = Array.isArray(stored?.recent)
        ? stored.recent.filter(key => included(byKey.get(key))).slice(-8)
        : [];
    } catch (_) {
      /* Ignore stale local data. */
    }
    if (!runtime.current) choose();
    else save();
    runtime.nextRotation = delayRotation();
    return runtime.current;
  }
  function apply(p, owner) {
    const pet = document.getElementById('hubPet');
    const currentOwner = owner || '',
      collection = owner ? collectionFor(p) : null;
    if (runtime.owner !== currentOwner || runtime.key !== (collection?.key || ''))
      root.dispatchEvent(new root.Event('workhub:momo-cosplay-context'));
    const current = ensure(currentOwner, collection);
    if (!current) {
      root.WorkHubMomoCosplayArt.clear(pet);
      return false;
    }
    return root.WorkHubMomoCosplayArt.render(pet, current, p.mascotName || 'Momo');
  }
  function validate(p) {
    for (const key of ['cosplayEnabled', 'cosplayMoves'])
      if (p[key] !== undefined && typeof p[key] !== 'boolean')
        throw Error('Check the character outfit and behaviour settings.');
    if (p.cosplaySource !== undefined && !['background', 'collections'].includes(p.cosplaySource))
      throw Error('Choose a valid source for character outfits.');
    if (
      p.cosplaySeries !== undefined &&
      (!Array.isArray(p.cosplaySeries) ||
        p.cosplaySeries.length > series.size ||
        new Set(p.cosplaySeries).size !== p.cosplaySeries.length ||
        p.cosplaySeries.some(id => !series.has(id)))
    )
      throw Error('Choose valid anime or cartoon collections.');
  }
  function values(form, p) {
    const control = form.querySelector('[data-momo-cosplay-controls]');
    if (!control) return {};
    return {
      cosplayEnabled: form.elements.namedItem('cosplayEnabled')?.checked ?? enabled(p),
      cosplayMoves: form.elements.namedItem('cosplayMoves')?.checked ?? p.cosplayMoves !== false,
      cosplaySource: form.elements.namedItem('cosplaySource')?.value || 'background',
      cosplaySeries: Array.from(
        control.querySelectorAll('[name="cosplaySeries"]:checked'),
        box => box.value
      ),
    };
  }
  function syncFields(form) {
    const controls = form?.querySelector('[data-momo-cosplay-controls]');
    if (!controls) return;
    const p = values(form, {}),
      query = controls.querySelector('[data-momo-cosplay-search]').value.trim().toLowerCase();
    controls.querySelector('[data-momo-cosplay-library]').hidden =
      p.cosplaySource !== 'collections';
    let visible = 0;
    for (const group of controls.querySelectorAll('[data-momo-cosplay-group]')) {
      let matches = 0;
      for (const row of group.querySelectorAll('label')) {
        row.hidden = !row.textContent.toLowerCase().includes(query);
        if (!row.hidden) matches++;
      }
      group.hidden = matches === 0;
      visible += matches;
    }
    controls.querySelector('[data-momo-cosplay-empty]').hidden = !!visible;
    controls.querySelector('[data-momo-cosplay-count]').textContent =
      p.cosplaySeries.length +
      (p.cosplaySeries.length === 1 ? ' collection selected' : ' collections selected');
  }
  function fields(p) {
    const independent = p.cosplaySource === 'collections';
    const picked = new Set(p.cosplaySeries || []);
    return `<div class="wide momo-cosplay-controls" data-momo-cosplay-controls>
      <label class="hub-check"><input type="checkbox" name="cosplayEnabled"${enabled(p) ? ' checked' : ''}> Use character outfits</label>
      <label>Outfit and behaviour source<select name="cosplaySource">
        <option value="background"${independent ? '' : ' selected'}>Match the website background</option>
        <option value="collections"${independent ? ' selected' : ''}>Choose my own collections</option>
      </select></label>
      <div class="momo-cosplay-library" data-momo-cosplay-library${independent ? '' : ' hidden'}>
        <p>Pick one or more shows. Your companion rotates through their outfits and character moves on any website theme.</p>
        <label>Find a show<input type="search" data-momo-cosplay-search maxlength="80" placeholder="Search anime or cartoons" autocomplete="off"></label>
        <p class="hub-meta" data-momo-cosplay-count role="status">${picked.size} ${picked.size === 1 ? 'collection selected' : 'collections selected'}</p>
        <div class="momo-cosplay-list">${[
          ['anime', 'Anime'],
          ['cartoon', 'Cartoons'],
        ]
          .map(
            ([group, label]) =>
              `<fieldset data-momo-cosplay-group><legend>${label}</legend>${[...series.values()]
                .filter(row => row.group === group)
                .sort((a, b) => a.name.localeCompare(b.name))
                .map(
                  row =>
                    `<label class="hub-check"><input type="checkbox" name="cosplaySeries" value="${row.id}"${picked.has(row.id) ? ' checked' : ''}> ${esc(row.name)}</label>`
                )
                .join('')}</fieldset>`
          )
          .join('')}<p data-momo-cosplay-empty hidden>No matching shows.</p></div>
      </div>
      <label class="hub-check"><input type="checkbox" name="cosplayMoves"${p.cosplayMoves !== false ? ' checked' : ''}> Play character moves and transformations</label>
      <p class="hub-meta">Outfits change at quiet moments. Turning off character outfits restores the regular wardrobe.</p>
    </div>`;
  }
  const PROFILES = {
    stretch: ['Rubber-arm stretch', 'stretch', 6400],
    gear2: ['Gear Two · steam stance', 'power', 7000],
    gear4: ['Gear Four · bound pose', 'bound', 7200],
    gear5: ['Gear Five · cloud bounce', 'bounce', 8000],
    'super-saiyan': ['Super Saiyan transformation', 'power', 7500],
    'saiyan-blue': ['Super Saiyan Blue transformation', 'power', 7500],
    'ultra-instinct': ['Ultra Instinct dodge', 'dodge', 8000],
    'sword-flurry': ['Sword flourish', 'swords', 6500],
    'three-sword': ['Three-sword stance', 'swords', 7000],
    kick: ['Aerial kick practice', 'kick', 6500],
    'flame-kick': ['Flame-kick practice', 'kick', 7000],
    ninja: ['Shadow-step hand signs', 'ninja', 6500],
    spell: ['A little magic', 'spell', 6500],
    elemental: ['Element-bending forms', 'element', 7000],
    lightning: ['Lightning pose', 'power', 6000],
    wave: ['Friendly wave', 'wave', 5000],
    dance: ['Character dance', 'dance', 7000],
    flight: ['Hover pose', 'float', 6500],
    detective: ['Look for clues', 'inspect', 6500],
    cook: ['Kitchen flourish', 'cook', 6500],
    science: ['A tiny experiment', 'science', 6500],
    sport: ['Warm-up practice', 'sport', 6500],
    speed: ['Quick-foot shuffle', 'speed', 6000],
    mischief: ['Playful tiptoe', 'mischief', 6000],
    music: ['Musical sway', 'music', 7000],
    gentle: ['A gentle greeting', 'gentle', 6500],
    hero: ['Hero pose', 'hero', 6000],
    alchemy: ['Alchemy hand clap', 'alchemy', 6500],
    robot: ['Robot routine', 'robot', 6500],
    elastic: ['Squash-and-stretch bounce', 'elastic', 6500],
    portal: ['Portal peek', 'portal', 6500],
  };
  function install(a) {
    let owner = '',
      collection = null,
      active = null,
      lastInteraction = Date.now() - 20000;
    let nextMove = Date.now() + 60000,
      pendingRotation = false,
      lastMove = '';
    const pet = () => document.getElementById('hubPet');
    const motion = () =>
      a.prefs().motion !== 'off' &&
      a.prefs().cosplayMoves !== false &&
      !root.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    function safeBase() {
      const p = a.prefs(),
        node = pet();
      return !!(
        a.ready() &&
        a.owner() &&
        activeFor(p) &&
        p.mascot &&
        node?.querySelector('.momo-anime-art') &&
        !node.hidden &&
        node.style.display !== 'none' &&
        !document.hidden &&
        !document.body.matches(
          '.hub-private,.hub-present,.hub-focus,.rest-room-open,.presentation-break-open,.lab-drag-active,.hub-sorting'
        ) &&
        !node.dataset.umbrella &&
        !node.matches('[data-pose="umbrella"],[data-pose="drag"],[data-pose="sleep"]') &&
        !document.querySelector(
          'dialog[open],#hubMomoMenu:not([hidden]),details[open]#sectionsMenu'
        ) &&
        !document.activeElement?.matches(
          'input,textarea,select,[contenteditable]:not([contenteditable="false"])'
        ) &&
        !a.life()?.sleeping()
      );
    }
    function available() {
      const life = a.life();
      return (
        safeBase() &&
        !!life &&
        !life.busy() &&
        life.sceneAvailable() &&
        life.hobbyAvailable?.() !== false
      );
    }
    function finish() {
      if (!active) return;
      active = null;
      pet()?.removeAttribute('data-cosplay-move');
      pet()?.removeAttribute('data-cosplay-motion');
      root.WorkHubMomoCosplayArt.transform(pet(), null);
      a.life()?.releaseScene?.('cosplay');
      nextMove = Date.now() + 75000 + Math.random() * 75000;
    }
    function play(auto = false) {
      mount();
      if (!motion() || !available() || (auto && Date.now() - lastInteraction < 12000)) return false;
      const current = ensure(owner, collection);
      if (!current) return false;
      const choices = current.character.moves.filter(id => id !== lastMove);
      const moves = choices.length ? choices : current.character.moves;
      const move = moves[Math.floor(Math.random() * moves.length)];
      const profile = PROFILES[move];
      if (
        !profile ||
        a.life().scene({ pose: 'cosplay', expression: 'delighted', source: 'cosplay' }) === false
      )
        return false;
      lastMove = move;
      active = { move, until: Date.now() + profile[2] };
      pet().dataset.cosplayMove = move;
      pet().dataset.cosplayMotion = profile[1];
      root.WorkHubMomoCosplayArt.transform(pet(), move);
      if (!auto) a.tell(`${current.character.name} · ${profile[0]}`);
      return true;
    }
    function rotate() {
      mount();
      if (!activeFor(a.prefs())) return false;
      pendingRotation = true;
      if (!available()) return false;
      choose();
      apply(a.prefs(), owner);
      pendingRotation = false;
      nextMove = Date.now() + 45000;
      return true;
    }
    function mount() {
      const currentOwner = a.ready() ? a.owner() : '';
      const selected = currentOwner ? collectionFor(a.prefs()) : null;
      if (owner !== currentOwner || collection?.key !== selected?.key) {
        finish();
        owner = currentOwner;
        collection = selected;
        pendingRotation = false;
        lastMove = '';
        nextMove = Date.now() + 60000;
        root.WorkHubMomoCosplayArt.clear(pet());
      }
      if (!collection) {
        finish();
        pendingRotation = false;
      } else if (!motion()) finish();
      apply(a.prefs(), owner);
    }
    function tick() {
      mount();
      if (active) {
        if (
          !safeBase() ||
          !motion() ||
          Date.now() >= active.until ||
          !pet()?.dataset.cosplayMove ||
          (a.life()?.sceneOwner && a.life().sceneOwner() !== 'cosplay')
        )
          finish();
        return;
      }
      if (!owner || !available() || Date.now() - lastInteraction < 12000) return;
      if (pendingRotation || Date.now() >= runtime.nextRotation) rotate();
      else if (Date.now() >= nextMove) {
        nextMove = Date.now() + 30000;
        play(true);
      }
    }
    function interact() {
      lastInteraction = Date.now();
      finish();
    }
    for (const type of ['pointerdown', 'keydown', 'focusin', 'wheel', 'scroll'])
      document.addEventListener(type, interact, { capture: true, passive: true });
    document.addEventListener('visibilitychange', () => {
      interact();
    });
    root.addEventListener('pagehide', interact);
    root.addEventListener('workhub:momo-cosplay-context', () => {
      finish();
      pendingRotation = false;
      lastMove = '';
      nextMove = Date.now() + 60000;
    });
    const reduced = root.matchMedia?.('(prefers-reduced-motion: reduce)');
    reduced?.addEventListener?.('change', () => {
      if (reduced.matches) finish();
    });
    return {
      mount,
      tick,
      play,
      rotate,
      finish,
      snapshot: () => ({
        active: active?.move || null,
        look: owner && activeFor(a.prefs()) ? runtime.current : null,
        pendingRotation,
      }),
      gallery: () => {
        mount();
        const current = ensure(owner, collection);
        if (!current) return '';
        const source =
          a.prefs().cosplaySource === 'collections'
            ? collection.ids.map(id => series.get(id).name).join(', ')
            : current.series.name + ' · Matching your background';
        return `<h3>${esc(current.character.name)} · ${esc(current.outfit.label)}</h3><p>${esc(source)}</p><p>Character moves pause for your work and requested naps and respect reduced motion.</p><div class="actions"><button type="button" data-momo-style="cosplay-random">Another random outfit</button><button type="button" data-momo-style="cosplay-move"${a.prefs().cosplayMoves === false ? ' disabled' : ''}>Try his character move</button></div>`;
      },
    };
  }
  root.WorkHubMomoCosplay = {
    apply,
    validate,
    fields,
    values,
    syncFields,
    install,
    enabled,
    activeFor,
    selectedSeries,
    BACKGROUND_SERIES,
    PROFILES,
    looks,
  };
})(window);
