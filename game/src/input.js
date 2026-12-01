// Keyboard and mouse: turns raw DOM events into one input object per frame.
// Held keys (movement, hold-to-gather) stay true while down; everything else
// is an edge — true for exactly the frame it happened in — so a click never
// fires twice and a keypress never repeats.
export function createInput(canvas) {
  const keys = new Set();
  const pressed = {
    interact: false, attack: false, toggleInventory: false, toggleCraft: false,
    toggleHelp: false, closePanels: false, eatBerries: false, eatMeat: false,
    placeCampfire: false, placeShelter: false, hotbar: null, craftId: null,
    aimX: 0, aimY: 0, clickX: 0, clickY: 0, clicked: false,
  };
  let mouseX = 0;
  let mouseY = 0;

  const keyName = (e) => e.key.length === 1 ? e.key.toLowerCase() : e.key;

  function onKeyDown(e) {
    const k = keyName(e);
    if ([' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.key)) e.preventDefault();
    if (e.repeat) return;
    keys.add(k);
    if (k === 'e') pressed.interact = true;
    if (k === ' ') pressed.attack = true;
    if (k === 'b' || k === 'Tab') pressed.toggleInventory = true;
    if (k === 'c') pressed.toggleCraft = true;
    if (k === 'h' || k === 'F1') pressed.toggleHelp = true;
    if (k === 'Escape') pressed.closePanels = true;
    if (k >= '1' && k <= '5') pressed.hotbar = Number(k) - 1;
    if (k === 'q') pressed.eatBerries = true;
    if (k === 'f') pressed.eatMeat = true;
    if (k === '4') pressed.placeCampfire = true;
    if (k === '5') pressed.placeShelter = true;
    if (k === 'Enter' || k === 'r') pressed.confirm = true;
  }

  function onKeyUp(e) {
    keys.delete(keyName(e));
  }

  function trackMouse(e) {
    const rect = canvas.getBoundingClientRect();
    mouseX = e.clientX - rect.left;
    mouseY = e.clientY - rect.top;
  }

  function onMouseDown(e) {
    trackMouse(e);
    pressed.clicked = true;
    pressed.clickX = mouseX;
    pressed.clickY = mouseY;
    // A click is an attack aimed at the cursor; the main loop turns it into a
    // world-space aim point before the simulation step runs.
    pressed.attack = true;
    pressed.aimX = mouseX;
    pressed.aimY = mouseY;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousemove', trackMouse);
  canvas.addEventListener('mousedown', onMouseDown);
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  /** Snapshot this frame's input; edge flags clear after the read. */
  function poll() {
    const frame = {
      up: keys.has('w') || keys.has('ArrowUp'),
      down: keys.has('s') || keys.has('ArrowDown'),
      left: keys.has('a') || keys.has('ArrowLeft'),
      right: keys.has('d') || keys.has('ArrowRight'),
      holdGather: keys.has('e'),
      interact: pressed.interact,
      attack: pressed.attack,
      aimX: pressed.aimX,
      aimY: pressed.aimY,
      clicked: pressed.clicked,
      clickX: pressed.clickX,
      clickY: pressed.clickY,
      toggleInventory: pressed.toggleInventory,
      toggleCraft: pressed.toggleCraft,
      toggleHelp: pressed.toggleHelp,
      closePanels: pressed.closePanels,
      hotbar: pressed.hotbar,
      eatBerries: pressed.eatBerries,
      eatMeat: pressed.eatMeat,
      placeCampfire: pressed.placeCampfire,
      placeShelter: pressed.placeShelter,
      craftId: pressed.craftId,
      confirm: pressed.confirm === true,
      mouseX,
      mouseY,
    };
    pressed.interact = false;
    pressed.attack = false;
    pressed.toggleInventory = false;
    pressed.toggleCraft = false;
    pressed.toggleHelp = false;
    pressed.closePanels = false;
    pressed.eatBerries = false;
    pressed.eatMeat = false;
    pressed.placeCampfire = false;
    pressed.placeShelter = false;
    pressed.hotbar = null;
    pressed.craftId = null;
    pressed.clicked = false;
    pressed.confirm = false;
    return frame;
  }

  /** The crafting panel calls this when a recipe button is clicked. */
  function queueCraft(recipeId) {
    pressed.craftId = recipeId;
  }

  /** A synthetic frame for the scripted screenshot scenes: no DOM involved. */
  function synthetic(overrides = {}) {
    return {
      up: false, down: false, left: false, right: false, holdGather: false,
      interact: false, attack: false, aimX: 0, aimY: 0,
      clicked: false, clickX: 0, clickY: 0,
      toggleInventory: false, toggleCraft: false, toggleHelp: false,
      closePanels: false, hotbar: null, eatBerries: false, eatMeat: false,
      placeCampfire: false, placeShelter: false, craftId: null, confirm: false,
      mouseX: 0, mouseY: 0,
      ...overrides,
    };
  }

  return { poll, queueCraft, synthetic };
}
