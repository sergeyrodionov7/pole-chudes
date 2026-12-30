const SECTORS = [100, 150, 200, 250, 300, 350, 400, 450, 500, 550];
const ALPHABET = 'АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ';
const SECTOR_COLORS = [
  '#9c4938', '#e3b461', '#395d57', '#795284', '#b4533c',
  '#e5c27e', '#436851', '#385978', '#d09059', '#596d4c',
];
const SECTOR_ANGLE = 360 / SECTORS.length;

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
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const spinDuration = Number.parseFloat(getComputedStyle(wheel).getPropertyValue('--spin-duration'));

let game = null;
let rotation = 0;
let spinTimer;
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

const colorStops = SECTORS.map((value, index) => {
  const color = SECTOR_COLORS[index % SECTOR_COLORS.length];
  const start = index * SECTOR_ANGLE;
  const end = start + SECTOR_ANGLE;
  const angle = start * Math.PI / 180;
  const label = document.createElement('span');
  label.className = 'wheel-label';
  label.textContent = value;
  label.style.left = `${50 + 36 * Math.sin(angle)}%`;
  label.style.top = `${50 - 36 * Math.cos(angle)}%`;
  label.style.color = [1, 5, 8].includes(index % SECTOR_COLORS.length) ? '#241b13' : '#fff3da';
  wheel.append(label);
  return `${color} ${start}deg ${end - 0.6}deg, #231d16 ${end - 0.6}deg ${end}deg`;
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
    choose: `Сектор ${game.sector}. Выберите букву.`,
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
    players: activeInputs.map(input => ({ name: input.value.trim(), score: 0 })),
    activePlayer: 0,
    guesses: new Set(),
    sector: 0,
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
  const target = (360 - index * SECTOR_ANGLE) % 360;
  rotation += 5 * 360 + (target - rotation % 360 + 360) % 360;

  game.phase = 'spinning';
  sector.textContent = 'Барабан вращается…';
  renderRound();
  wheel.style.transform = `rotate(${rotation}deg)`;
  spinTimer = window.setTimeout(() => {
    game.sector = SECTORS[index];
    game.phase = 'choose';
    sector.textContent = `Выпало ${game.sector}`;
    renderRound();
    alphabet.querySelector('button:not(:disabled)')?.focus();
  }, reducedMotion.matches ? 0 : spinDuration);
}

function guessLetter(letter) {
  if (game?.phase !== 'choose' || game.guesses.has(letter)) return;

  const player = game.players[game.activePlayer];
  const matches = Array.from(game.word).filter(character => character === letter).length;
  game.guesses.add(letter);
  if (matches) {
    const earned = matches * game.sector;
    player.score += earned;
    feedback.textContent = `${player.name} открывает «${letter}» × ${matches} и получает +${earned}.`;
  } else {
    game.activePlayer = (game.activePlayer + 1) % game.players.length;
    feedback.textContent = `Буквы «${letter}» нет в слове.`;
  }

  game.phase = Array.from(game.word).every(character => game.guesses.has(character))
    ? 'finished'
    : 'spin';
  renderRound();
  if (game.phase === 'finished') {
    restart.focus();
  } else {
    spin.focus();
  }
}

function resetRound() {
  window.clearTimeout(spinTimer);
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
updatePlayerFields();
