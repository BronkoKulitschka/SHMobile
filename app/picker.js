// Auswahl des Fahrzeugs: Kacheln mit Bild, darunter eine kurze Beschreibung. Für „Neue Fahrt“ und die Arcade-Lobby.
(function (root) {
  const { T, pickText } = I18N;
  const name = (type) => pickText(CRAFT.of(type).name);
  // Seitenansicht als Bild. color: Kennfarbe des Spielers
  function icon(type, color, width = 84, height = 44) {
    const c = Object.assign(document.createElement('canvas'), { width, height, className: 'craftIcon' });
    c.setAttribute('aria-hidden', 'true');
    ART.icon?.(c.getContext('2d'), type, color, width / 2, height - 5, width - 10);
    return c;
  }
  function create(types, chosen, color, onPick) {
    const box = document.createElement('div'), grid = document.createElement('div'), info = document.createElement('p');
    box.className = 'picker'; grid.className = 'craftGrid'; grid.setAttribute('role', 'group'); grid.setAttribute('aria-label', T('craftPick'));
    const mark = (type) => { for (const b of grid.children) b.setAttribute('aria-pressed', String(b.dataset.value === type)); info.textContent = T('craft_' + type); };
    grid.append(...types.map((type) => {
      const b = document.createElement('button');
      b.type = 'button'; b.dataset.value = type; b.append(icon(type, color), Object.assign(document.createElement('span'), { textContent: name(type) }));
      b.addEventListener('click', () => { mark(type); onPick(type); });
      return b;
    }));
    box.append(grid, info); mark(chosen);
    return box;
  }
  root.PICKER = { create, icon, name };
})(globalThis);
