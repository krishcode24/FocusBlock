const $ = id => document.getElementById(id);
let items = [
  {id:1, title:'Revise event handling', notes:'Listeners and responses', done:false},
  {id:2, title:'3D level blockout', notes:'', done:false},
  {id:3, title:'Audio design notes', notes:'', done:true}
];
try { items = JSON.parse(localStorage.getItem('focusblock')) || items; } catch (e) {}
let current = null, editing, removed, tick = null, minutes = 25, left = 1500, endAt, drag, swiped = false;
const find = id => items.find(i => i.id === id);

function notify(message) {
  $('toast').textContent = message;
}
function render() {
  $('list').replaceChildren(...items.map(i => {
    const li = document.createElement('li');
    li.dataset.id = i.id;
    li.innerHTML = '<div class="item"><input type="checkbox"><button class="open"></button></div>';
    li.classList.toggle('done', i.done);
    const box = li.querySelector('input');
    box.checked = i.done;
    box.setAttribute('aria-label', 'Completed: ' + i.title);
    li.querySelector('.open').textContent = i.title;
    return li;
  }));
  $('count').textContent = items.length ? `${items.filter(i => i.done).length} of ${items.length} tasks done` : 'No tasks yet. Add one above.';
  $('subject').textContent = find(current)?.title || 'Free study';
  try { localStorage.setItem('focusblock', JSON.stringify(items)); } catch (e) {}
}

/* Timer */
function drawTime() {
  $('time').textContent = String(Math.floor(left / 60)).padStart(2, '0') + ':' + String(left % 60).padStart(2, '0');
  $('timer').style.setProperty('--p', 100 - left / (minutes * 60) * 100);
}
function stop() {
  clearInterval(tick);
  tick = null;
  $('toggle').textContent = 'Start';
}
function reset() { stop(); left = minutes * 60; drawTime(); }
$('toggle').addEventListener('click', () => {
  if (tick) { stop(); return notify('Timer paused'); }
  if (!left) left = minutes * 60;
  endAt = Date.now() + left * 1000;
  $('toggle').textContent = 'Pause';
  tick = setInterval(() => {
    left = Math.max(0, Math.round((endAt - Date.now()) / 1000));
    drawTime();
    if (!left) { stop(); notify('Session finished. Take a break.'); }
  }, 250);
});
$('reset').addEventListener('click', () => { reset(); notify('Timer reset'); });

/* Input validation and submit */
const problem = v => !v.trim() ? 'Enter a task name.' : v.trim().length < 3 ? 'Use at least 3 characters.' : '';
function validate() {
  const error = problem($('newItem').value);
  $('newItem').classList.toggle('bad', !!error);
  $('hint').classList.toggle('bad-text', !!error);
  $('hint').textContent = error || `Looks good (${$('newItem').value.length}/40)`;
  return !error;
}
$('newItem').addEventListener('input', validate);
$('addForm').addEventListener('submit', e => {
  e.preventDefault();
  if (!validate()) return;
  items.push({id:Date.now(), title:$('newItem').value.trim(), notes:'', done:false});
  e.target.reset();
  $('hint').textContent = '';
  render();
  notify('Task added');
});

/* Toggles and list actions */
$('theme').checked = matchMedia('(prefers-color-scheme: dark)').matches;
$('theme').addEventListener('change', e => {
  document.documentElement.dataset.theme = e.target.checked ? 'dark' : 'light';
});
function setDone(id, value) {
  find(id).done = value;
  render();
  notify(value ? 'Task completed' : 'Task reopened');
}
$('list').addEventListener('change', e => setDone(Number(e.target.closest('li').dataset.id), e.target.checked));
function remove(id) {
  const n = items.findIndex(i => i.id === id);
  removed = {n, item: items.splice(n, 1)[0]};
  if (id === current) current = null;
  $('undo').hidden = false;
  render();
  notify('Task deleted');
}
$('undo').addEventListener('click', () => {
  items.splice(removed.n, 0, removed.item);
  $('undo').hidden = true;
  render();
  notify('Task restored');
});

/* Screen navigation and passing information */
function show(detail) {
  $('home').hidden = detail;
  $('detail').hidden = !detail;
  scrollTo(0, 0);
}
$('list').addEventListener('click', e => {
  if (swiped) return swiped = false;
  if (!e.target.matches('.open')) return;
  const i = find(Number(e.target.closest('li').dataset.id));
  editing = i.id;
  $('title').value = i.title;
  $('notes').value = i.notes;
  $('done').checked = i.done;
  $('titleHint').textContent = '';
  $('passed').textContent = `Received from the planner: ID ${i.id}, “${i.title}”`;
  show(true);
});
$('back').addEventListener('click', () => { show(false); });
function saveDetails() {
  const error = problem($('title').value);
  $('titleHint').textContent = error;
  if (error) return false;
  Object.assign(find(editing), {title:$('title').value.trim(), notes:$('notes').value, done:$('done').checked});
  return true;
}
$('editForm').addEventListener('submit', e => {
  e.preventDefault();
  if (!saveDetails()) return;
  render();
  show(false);
  notify('Changes saved');
});
$('study').addEventListener('click', () => {
  if (!saveDetails()) return;
  current = editing;
  reset();
  render();
  show(false);
});

/* Swipe gestures for the timer and task rows */
function swipeable(area, pick, done) {
  area.addEventListener('pointerdown', e => {
    swiped = false;
    const el = pick(e.target);
    drag = el && e.isPrimary ? {el, x:e.clientX, y:e.clientY, on:false} : null;
  });
  area.addEventListener('pointermove', e => {
    if (!drag) return;
    const dx = e.clientX - drag.x;
    if (!drag.on) {
      if (!e.buttons || Math.abs(dx) < 10 || Math.abs(dx) < Math.abs(e.clientY - drag.y)) return;
      drag.on = true;
      drag.el.setPointerCapture(e.pointerId);
    }
    if (drag.el.tagName === 'LI') {
      drag.el.dataset.dir = dx > 0 ? 'right' : 'left';
      drag.el.firstChild.style.transform = `translateX(${dx}px)`;
    }
  });
  const end = e => {
    if (!drag) return;
    const {el, x, on} = drag, dx = e.clientX - x;
    drag = null;
    if (!on) return;
    swiped = true;
    if (el.tagName === 'LI') { el.firstChild.style.transform = ''; delete el.dataset.dir; }
    if (e.type === 'pointerup' && Math.abs(dx) > 70) done(dx, el);
  };
  area.addEventListener('pointerup', end);
  area.addEventListener('pointercancel', end);
}
swipeable($('list'), t => t.matches('input') ? null : t.closest('li'), (dx, li) => {
  const id = Number(li.dataset.id);
  dx > 0 ? setDone(id, !find(id).done) : remove(id);
});
swipeable($('timer'), () => $('timer'), dx => {
  if (tick) return notify('Pause before changing length');
  minutes = Math.min(60, Math.max(5, minutes + (dx > 0 ? 5 : -5)));
  reset();
  notify(`Length set to ${minutes} minutes`);
});

render();
drawTime();
