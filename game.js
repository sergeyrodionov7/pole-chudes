import { playSound, stopSound } from './sound.js';

const SECTORS = [
  { label: '10', color: '#ffb859', points: 10 },
  { label: 'Банкрот', color: '#aaca4b', action: 'bankrupt' },
  { label: '100', color: '#51abef', points: 100 },
  { label: '10', color: '#aaca4b', points: 10 },
  { label: '0', color: '#51abef', action: 'pass' },
  { label: '10', color: '#f96794', points: 10 },
  { label: 'Буква', color: '#ffb859', points: 0 },
  { label: '0', color: '#aaca4b', action: 'pass' },
  { label: 'Приз', color: '#51abef', action: 'prize' },
  { label: '50', color: '#f96794', points: 50 },
];
const ALPHABET = 'АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ';
const SECTOR_ANGLE = 360 / SECTORS.length;
const POINTER_ANGLE = 90;

const setup = document.querySelector('#setup');
const form = document.querySelector('#setup-form');
const secretInput = document.querySelector('#secret');
const hintInput = document.querySelector('#hint');
const playerCount = document.querySelector('#player-count');
const playerFields = document.querySelector('#player-fields');
const round = document.querySelector('#round');
const roundTitle = document.querySelector('#round-title');
const restart = document.querySelector('#restart');
const clue = document.querySelector('#clue');
const wordBoard = document.querySelector('#word');
const feedback = document.querySelector('#feedback');
const turn = document.querySelector('#turn');
const alphabet = document.querySelector('#alphabet');
const scores = document.querySelector('#scores');
const spin = document.querySelector('#spin');
const wheel = document.querySelector('#wheel');
const sector = document.querySelector('#sector');
const soundToggle = document.querySelector('#sound');
const soundState = document.querySelector('#sound-state');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const spinDuration = Number.parseFloat(getComputedStyle(wheel).getPropertyValue('--spin-duration'));

let game = null;
let rotation = 0;
let spinTimer;
let soundEnabled = true;
try {
  soundEnabled = localStorage.getItem('pole-chudes:sound') !== 'off';
} catch {
  // The toggle still works for the open page.
}

function renderSoundToggle() {
  soundToggle.setAttribute('aria-pressed', String(soundEnabled));
  soundState.textContent = soundEnabled ? 'вкл.' : 'выкл.';
}

function cue(name) {
  if (soundEnabled) playSound(name);
}
const nameInputs = [];

for (let index = 0; index < Number(playerCount.lastElementChild.value); index += 1) {
  const field = document.createElement('div');
  field.className = 'field';
  const label = document.createElement('label');
  const input = document.createElement('input');
  input.id = `player-${index + 1}`;
  input.maxLength = 28;
  input.required = true;
  label.htmlFor = input.id;
  label.textContent = `Игрок ${index + 1}`;
  field.append(label, input);
  playerFields.append(field);
  nameInputs.push(input);
}

function updatePlayerFields() {
  nameInputs.forEach((input, index) => {
    input.disabled = index >= Number(playerCount.value);
    input.parentElement.hidden = input.disabled;
  });
}

const letterButtons = new Map();
for (const letter of ALPHABET) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'letter';
  button.textContent = letter;
  button.addEventListener('click', () => guessLetter(letter));
  alphabet.append(button);
  letterButtons.set(letter, button);
}

const colorStops = SECTORS.map((entry, index) => {
  const start = index * SECTOR_ANGLE;
  const end = start + SECTOR_ANGLE;
  const angle = start * Math.PI / 180;
  const radius = entry.label.length > 3 ? 29 : 38;
  const label = document.createElement('span');
  label.className = 'wheel-label';
  label.classList.toggle('wheel-zero', entry.label === '0');
  label.textContent = entry.label;
  label.style.left = `${50 + radius * Math.sin(angle)}%`;
  label.style.top = `${50 - radius * Math.cos(angle)}%`;
  label.style.rotate = `${start - POINTER_ANGLE}deg`;
  wheel.append(label);
  return `${entry.color} ${start}deg ${end - 0.35}deg, #27343d ${end - 0.35}deg ${end}deg`;
});
wheel.style.background = `conic-gradient(from ${-SECTOR_ANGLE / 2}deg, ${colorStops.join(', ')})`;

function renderRound() {
  const player = game.players[game.activePlayer];
  const finished = game.phase === 'finished';

  wordBoard.replaceChildren(...Array.from(game.word, (letter, index) => {
    const tile = document.createElement('span');
    const revealed = game.guesses.has(letter);
    tile.className = revealed ? 'tile open' : 'tile';
    tile.textContent = revealed ? letter : '◆';
    tile.setAttribute('aria-label', revealed ? letter : `Закрытая буква ${index + 1}`);
    return tile;
  }));

  for (const [letter, button] of letterButtons) {
    const guessed = game.guesses.has(letter);
    button.disabled = guessed || game.phase !== 'choose';
    button.classList.toggle('hit', guessed && game.word.includes(letter));
    button.classList.toggle('miss', guessed && !game.word.includes(letter));
  }

  spin.disabled = game.phase !== 'spin';
  const instructions = {
    spin: 'Крутите барабан.',
    spinning: 'Барабан вращается…',
    choose: 'Выберите букву.',
  };
  if (finished) {
    turn.textContent = `Слово открыто — ${game.word}!`;
  } else {
    turn.textContent = `Ходит ${player.name}. ${instructions[game.phase]}`;
  }

  scores.replaceChildren(...game.players.map((entry, index) => {
    const row = document.createElement('li');
    row.className = 'score';
    row.classList.toggle('current', !finished && index === game.activePlayer);
    const name = document.createElement('span');
    name.textContent = entry.name;
    const points = document.createElement('strong');
    points.textContent = entry.score;
    if (entry.prizes > 0) {
      const prizes = document.createElement('span');
      prizes.className = 'prizes';
      prizes.textContent = `🎁 × ${entry.prizes}`;
      prizes.setAttribute('aria-label', `Число призов: ${entry.prizes}`);
      name.append(' ', prizes);
    }
    row.append(name, points);
    return row;
  }));
}

function startRound(event) {
  event.preventDefault();
  const activeInputs = nameInputs.filter(input => !input.disabled);
  for (const input of [hintInput, ...activeInputs]) {
    if (!input.value.trim()) {
      input.setCustomValidity('Введите текст.');
      input.reportValidity();
      return;
    }
  }

  game = {
    word: secretInput.value.toUpperCase(),
    players: activeInputs.map(input => ({ name: input.value.trim(), score: 0, prizes: 0 })),
    activePlayer: 0,
    guesses: new Set(),
    sector: null,
    phase: 'spin',
  };

  clue.textContent = hintInput.value.trim();
  secretInput.value = '';
  hintInput.value = '';
  feedback.textContent = '';
  sector.textContent = 'Сектор ещё не выбран';
  setup.hidden = true;
  round.hidden = false;
  restart.hidden = false;
  renderRound();
  roundTitle.focus();
}

function spinWheel() {
  if (game?.phase !== 'spin') return;

  const index = Math.floor(Math.random() * SECTORS.length);
  const target = (POINTER_ANGLE - index * SECTOR_ANGLE + 360) % 360;
  rotation += 5 * 360 + (target - rotation % 360 + 360) % 360;

  game.phase = 'spinning';
  feedback.textContent = '';
  sector.textContent = 'Барабан вращается…';
  renderRound();
  wheel.style.transform = `rotate(${rotation}deg)`;
  if (!reducedMotion.matches) cue('spin');
  spinTimer = window.setTimeout(() => landOnSector(SECTORS[index]), reducedMotion.matches ? 0 : spinDuration);
}

function passTurn() {
  game.activePlayer = (game.activePlayer + 1) % game.players.length;
}

function landOnSector(result) {
  const player = game.players[game.activePlayer];
  game.sector = result;
  game.phase = 'spin';
  sector.textContent = `Сектор: ${result.label}`;

  switch (result.action) {
    case 'bankrupt':
      player.score = 0;
      passTurn();
      feedback.textContent = `Банкрот: очки игрока ${player.name} обнулены.`;
      cue('bankrupt');
      break;
    case 'pass':
      passTurn();
      feedback.textContent = 'Сектор «0»: ход переходит дальше.';
      cue('miss');
      break;
    case 'prize':
      player.prizes += 1;
      feedback.textContent = `${player.name} получает приз и крутит барабан снова.`;
      cue('prize');
      break;
    default:
      game.phase = 'choose';
      feedback.textContent = result.points
        ? `За каждое вхождение буквы: ${result.points} очков.`
        : 'Сектор «Буква»: можно открыть букву без очков.';
      cue('stop');
  }

  renderRound();
  if (game.phase === 'choose') {
    alphabet.querySelector('button:not(:disabled)')?.focus();
  } else {
    spin.focus();
  }
}

function guessLetter(letter) {
  if (game?.phase !== 'choose' || game.guesses.has(letter)) return;

  const player = game.players[game.activePlayer];
  const matches = Array.from(game.word).filter(character => character === letter).length;
  game.guesses.add(letter);
  if (matches) {
    const earned = matches * game.sector.points;
    player.score += earned;
    feedback.textContent = `${player.name} открывает «${letter}» × ${matches}${earned ? `, +${earned} к счёту` : ' без очков'}.`;
  } else {
    passTurn();
    feedback.textContent = `Буквы «${letter}» нет в слове.`;
  }

  game.phase = Array.from(game.word).every(character => game.guesses.has(character))
    ? 'finished'
    : 'spin';
  renderRound();
  if (game.phase === 'finished') {
    cue('finish');
    restart.focus();
  } else {
    cue(matches ? 'hit' : 'miss');
    spin.focus();
  }
}

function resetRound() {
  window.clearTimeout(spinTimer);
  stopSound();
  game = null;
  clue.textContent = '';
  wordBoard.replaceChildren();
  scores.replaceChildren();
  feedback.textContent = '';
  turn.textContent = '';
  setup.hidden = false;
  round.hidden = true;
  restart.hidden = true;
  spin.disabled = true;
  sector.textContent = 'Барабан доступен после начала раунда';
  secretInput.focus();
}

function clearFieldError(event) {
  event.target.setCustomValidity('');
}

playerCount.addEventListener('change', updatePlayerFields);
form.addEventListener('input', clearFieldError);
form.addEventListener('submit', startRound);
spin.addEventListener('click', spinWheel);
restart.addEventListener('click', resetRound);
soundToggle.addEventListener('click', () => {
  soundEnabled = !soundEnabled;
  if (!soundEnabled) stopSound();
  try {
    localStorage.setItem('pole-chudes:sound', soundEnabled ? 'on' : 'off');
  } catch {
    // The toggle still works for the open page.
  }
  renderSoundToggle();
});
renderSoundToggle();
updatePlayerFields();
