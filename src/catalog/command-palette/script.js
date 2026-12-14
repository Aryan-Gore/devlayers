const COMMANDS = [
  { label: 'New project', hint: 'Create' },
  { label: 'Open settings', hint: 'Go to' },
  { label: 'Toggle dark mode', hint: 'Theme' },
  { label: 'Invite teammate', hint: 'Team' },
  { label: 'View keyboard shortcuts', hint: 'Help' },
];

const openButton = document.querySelector('.dl-cmd-open');
const lastRun = document.querySelector('.dl-cmd-last');
const overlay = document.querySelector('.dl-cmd-overlay');
const input = overlay.querySelector('.dl-cmd__input');
const list = overlay.querySelector('.dl-cmd__list');
const empty = overlay.querySelector('.dl-cmd__empty');

let visible = COMMANDS;
let active = 0;

function render() {
  list.textContent = '';
  visible.forEach((command, index) => {
    const item = document.createElement('li');
    item.id = 'dl-cmd-' + index;
    item.setAttribute('role', 'option');
    item.setAttribute('aria-selected', String(index === active));
    item.textContent = command.label;

    const hint = document.createElement('span');
    hint.textContent = command.hint;
    item.appendChild(hint);

    item.addEventListener('click', () => run(index));
    item.addEventListener('mousemove', () => {
      if (active !== index) {
        active = index;
        render();
      }
    });
    list.appendChild(item);
  });

  empty.hidden = visible.length > 0;
  if (visible.length) input.setAttribute('aria-activedescendant', 'dl-cmd-' + active);
  else input.removeAttribute('aria-activedescendant');
}

function open() {
  overlay.hidden = false;
  input.value = '';
  visible = COMMANDS;
  active = 0;
  render();
  input.focus();
}

function close() {
  overlay.hidden = true;
  openButton.focus();
}

function run(index) {
  const command = visible[index];
  if (!command) return;
  lastRun.textContent = 'Ran: ' + command.label;
  close();
}

input.addEventListener('input', () => {
  const query = input.value.trim().toLowerCase();
  visible = COMMANDS.filter((command) => command.label.toLowerCase().includes(query));
  active = 0;
  render();
});

input.addEventListener('keydown', (event) => {
  if (event.key === 'ArrowDown' && visible.length) {
    event.preventDefault();
    active = (active + 1) % visible.length;
    render();
  } else if (event.key === 'ArrowUp' && visible.length) {
    event.preventDefault();
    active = (active - 1 + visible.length) % visible.length;
    render();
  } else if (event.key === 'Enter') {
    event.preventDefault();
    run(active);
  }
});

overlay.addEventListener('click', (event) => {
  if (event.target === overlay) close();
});

openButton.addEventListener('click', open);

document.addEventListener('keydown', (event) => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault();
    if (overlay.hidden) open();
    else close();
  } else if (event.key === 'Escape' && !overlay.hidden) {
    close();
  }
});
