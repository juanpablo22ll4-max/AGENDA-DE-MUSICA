'use strict';

const get = id => document.getElementById(id);
const form = get('form');
const field = name => form.elements.namedItem(name);
const storageKey = 'agenda-shows-v1';

const dateKey = date => [
  String(date.getFullYear()).padStart(4, '0'),
  String(date.getMonth() + 1).padStart(2, '0'),
  String(date.getDate()).padStart(2, '0')
].join('-');

const fromKey = key => new Date(`${key}T12:00:00`);

const monthFormat = new Intl.DateTimeFormat('es-US', {
  month: 'long',
  year: 'numeric'
});

const dayFormat = new Intl.DateTimeFormat('es-US', {
  weekday: 'long',
  month: 'long',
  day: 'numeric'
});

const timeFormat = new Intl.DateTimeFormat('en-US', {
  hour: 'numeric',
  minute: '2-digit'
});

const showTime = value => timeFormat.format(new Date(`2000-01-01T${value}`));

const today = dateKey(new Date());
let selected = today;
let month = fromKey(today);
month.setDate(1);

let editing = null;
let shows = [];
let canRead = true;

try {
  const saved = JSON.parse(localStorage.getItem(storageKey) || '[]');

  if (!Array.isArray(saved)) {
    throw new Error('Formato inválido');
  }

  shows = saved;
} catch {
  canRead = false;
  get('message').textContent = 'No se pudieron leer las reservas guardadas.';
}

function node(tag, text, className) {
  const element = document.createElement(tag);
  element.textContent = text;

  if (className) {
    element.className = className;
  }

  return element;
}

function action(label, handler) {
  const button = node('button', label);
  button.type = 'button';
  button.addEventListener('click', handler);
  return button;
}

function persist(next) {
  try {
    if (!canRead) {
      throw new Error('Lectura fallida');
    }

    localStorage.setItem(storageKey, JSON.stringify(next));
    shows = next;
    return true;
  } catch {
    get('message').textContent =
      'No se pudo guardar el cambio. Revisa el almacenamiento del navegador.';
    return false;
  }
}

function forDate(date) {
  return shows
    .filter(show => show.date === date)
    .sort((a, b) => (a.start || '99').localeCompare(b.start || '99'));
}

function render() {
  get('month').textContent = monthFormat.format(month);

  const calendar = get('calendar');
  const weekdays = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];

  calendar.replaceChildren(
    ...weekdays.map(day => node('div', day, 'weekday'))
  );

  const year = month.getFullYear();
  const monthIndex = month.getMonth();
  const total = new Date(year, monthIndex + 1, 0).getDate();

  for (let blank = 0; blank < month.getDay(); blank++) {
    calendar.append(node('span', ''));
  }

  for (let number = 1; number <= total; number++) {
    const date = new Date(year, monthIndex, number, 12);
    const key = dateKey(date);
    const count = forDate(key).length;

    const button = action('', () => {
      selected = key;

      if (editing === null) {
        field('date').value = key;
      }

      render();
      calendar.querySelector('[aria-pressed="true"]').focus();
    });

    button.className = count ? 'day occupied' : 'day';
    button.setAttribute('aria-pressed', String(key === selected));
    button.setAttribute(
      'aria-label',
      `${dayFormat.format(date)}, ${count ? `${count} reservas` : 'disponible'}`
    );

    if (key === today) {
      button.setAttribute('aria-current', 'date');
    }

    button.append(node('span', number, 'number'));

    if (count) {
      button.append(node('span', count === 1 ? '1 show' : `${count} shows`, 'count'));
    }

    calendar.append(button);
  }

  get('selected').textContent = dayFormat.format(fromKey(selected));

  const events = get('events');
  events.replaceChildren();

  const daily = forDate(selected);

  if (!daily.length) {
    events.append(node('p', 'No hay shows reservados para esta fecha.', 'muted'));
  }

  for (const show of daily) {
    const card = node('article', '', 'event');
    let time = 'Hora por definir';

    if (show.start) {
      time = showTime(show.start);
      if (show.end) time += ` – ${showTime(show.end)}`;
    }

    card.append(
      node('strong', show.title),
      node('p', `${time} · ${show.status}`, 'muted')
    );

    for (const detail of [show.venue, show.contact, show.notes]) {
      if (detail) card.append(node('p', detail));
    }

    const actions = node('div', '', 'actions');

    actions.append(
      action('Editar', () => edit(show)),
      action('Eliminar', () => {
        if (!confirm(`¿Eliminar «${show.title}» de la agenda?`)) return;
        if (!persist(shows.filter(item => item.id !== show.id))) return;

        if (editing === show.id) resetForm();

        get('message').textContent = 'Show eliminado.';
        render();
      })
    );

    card.append(actions);
    events.append(card);
  }

  updateWarning();
}

function updateWarning() {
  const existing = forDate(field('date').value)
    .filter(show => show.id !== editing);
  const start = field('start').value;
  const end = field('end').value;

  const overlap = existing.some(show => start && show.start && (
    start === show.start ||
    (start < (show.end || show.start) && (end || start) > show.start)
  ));

  const warning = get('warning');
  warning.hidden = existing.length === 0;
  warning.textContent = '';

  if (existing.length) {
    const lead = overlap
      ? 'El horario coincide con otro show.'
      : 'Ya tienes una reserva para esta fecha.';

    const names = existing.map(show =>
      show.start ? `${show.title} (${showTime(show.start)})` : show.title
    );

    warning.textContent = `${lead} ${names.join(', ')}`;
  }

  return existing.length;
}

function resetForm() {
  editing = null;
  form.reset();
  field('date').value = selected;
  field('title').setCustomValidity('');
  field('end').setCustomValidity('');
  get('formTitle').textContent = 'Reservar fecha';
  get('save').textContent = 'Guardar show';
  get('cancel').hidden = true;
  updateWarning();
}

function edit(show) {
  editing = show.id;

  for (const key of ['date', 'title', 'start', 'end', 'venue', 'contact', 'status', 'notes']) {
    field(key).value = show[key] || '';
  }

  field('title').setCustomValidity('');
  field('end').setCustomValidity('');
  get('formTitle').textContent = 'Editar show';
  get('save').textContent = 'Guardar cambios';
  get('cancel').hidden = false;
  get('message').textContent = '';
  updateWarning();
  field('title').focus();
}

function selectDate(key) {
  selected = key;
  month = fromKey(key);
  month.setDate(1);
}

function changeMonth(offset) {
  month.setMonth(month.getMonth() + offset);
  selected = dateKey(month);

  if (editing === null) {
    field('date').value = selected;
  }

  render();
}

get('prev').onclick = () => changeMonth(-1);
get('next').onclick = () => changeMonth(1);

get('today').onclick = () => {
  selectDate(dateKey(new Date()));

  if (editing === null) {
    field('date').value = selected;
  }

  render();
};

get('new').onclick = () => {
  resetForm();
  get('message').textContent = '';
  field('title').focus();
};

get('cancel').onclick = resetForm;

form.addEventListener('input', () => {
  field('title').setCustomValidity('');
  field('end').setCustomValidity('');
  updateWarning();
});

form.addEventListener('submit', event => {
  event.preventDefault();

  const show = Object.fromEntries(
    Array.from(new FormData(form), ([key, value]) => [key, value.trim()])
  );

  if (!show.title) {
    field('title').setCustomValidity('Escribe el nombre del show o cliente.');
    field('title').reportValidity();
    return;
  }

  if (show.end && (!show.start || show.end <= show.start)) {
    field('end').setCustomValidity(
      'La hora de fin debe ser posterior a la hora de inicio del mismo día.'
    );
    field('end').reportValidity();
    return;
  }

  if (updateWarning() && !confirm(
    'Ya tienes otro show ese día. ¿Quieres guardar esta reserva igualmente?'
  )) {
    return;
  }

  show.id = editing ?? (
    globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random()}`
  );

  const next = editing === null
    ? [...shows, show]
    : shows.map(item => item.id === editing ? show : item);

  if (!persist(next)) return;

  selectDate(show.date);
  resetForm();
  render();
  get('message').textContent = 'Show guardado.';
});

window.addEventListener('storage', event => {
  if (event.key !== storageKey && event.key !== null) return;

  try {
    const latest = JSON.parse(event.newValue || '[]');
    if (!Array.isArray(latest)) return;

    shows = latest;

    if (editing !== null && !shows.some(show => show.id === editing)) {
      resetForm();
    }

    render();
  } catch {
    get('message').textContent = 'No se pudieron actualizar las reservas.';
  }
});

resetForm();
render();