const card = document.querySelector('.dl-skel__card');
const button = document.querySelector('.dl-skel__btn');
const skeleton = card.innerHTML;

const content =
  '<div class="dl-skel__real">' +
  '<strong>Quarterly report</strong>' +
  '<span>Updated 2 minutes ago</span>' +
  '<p>Revenue grew steadily across all regions, led by strong subscription renewals.</p>' +
  '</div>';

function load() {
  card.setAttribute('aria-busy', 'true');
  card.innerHTML = skeleton;
  button.disabled = true;

  setTimeout(() => {
    card.innerHTML = content;
    card.setAttribute('aria-busy', 'false');
    button.disabled = false;
  }, 1600);
}

button.addEventListener('click', load);
load();
