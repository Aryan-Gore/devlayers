const list = document.querySelector('.dl-tabs__list');
const tabs = Array.from(list.querySelectorAll('[role="tab"]'));

function select(tab, focus) {
  tabs.forEach((item) => {
    const active = item === tab;
    item.setAttribute('aria-selected', String(active));
    item.tabIndex = active ? 0 : -1;
    document.getElementById(item.getAttribute('aria-controls')).hidden = !active;
  });
  if (focus) tab.focus();
}

list.addEventListener('click', (event) => {
  const tab = event.target.closest('[role="tab"]');
  if (tab) select(tab, false);
});

list.addEventListener('keydown', (event) => {
  const current = tabs.indexOf(document.activeElement);
  if (current === -1) return;

  const keys = {
    ArrowRight: (current + 1) % tabs.length,
    ArrowLeft: (current - 1 + tabs.length) % tabs.length,
    Home: 0,
    End: tabs.length - 1,
  };
  if (!(event.key in keys)) return;

  event.preventDefault();
  select(tabs[keys[event.key]], true);
});
