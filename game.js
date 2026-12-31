import { playSound, stopSound } from './sound.js?v=2';

const SECTORS = [
  { label: '10', color: '#ffb859', points: 10 },
  { label: 'Банкрот', color: '#aaca4b', action: 'bankrupt' },
  { label: '100', color: '#51abef', points: 100 },
  { label: '10', color: '#aaca4b', points: 10 },
  { label: '0', color: '#51abef', action: 'pass' },
  { label: '50', color: '#ffb859', points: 50 },
  { label: '10', color: '#f96794', points: 10 },
  { label: 'Буква', color: '#ffb859', action: 'tile' },
  { label: '0', color: '#aaca4b', action: 'pass' },
  { label: '50', color: '#ffb859', points: 50 },
  { label: 'Приз', color: '#51abef', action: 'prize' },
  { label: '50', color: '#f96794', points: 50 },
];
const ALPHABET = 'АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ';
const SECTOR_ANGLE = 360 / SECTORS.length;
const POINTER_ANGLE = 90;
const PRIZE_LETTER_POINTS = 100;

const studio = document.querySelector('.studio');
const setup = document.querySelector('#setup');
const form = document.querySelector('#setup-form');
const secretInput = document.querySelector('#secret');
const secretEntry = document.querySelector('#secret-entry');
const secretMask = document.querySelector('#secret-mask');
const toggleSecret = document.querySelector('#toggle-secret');
const hintInput = document.querySelector('#hint');
const playerCount = document.querySelector('#player-count');
const playerFields = document.querySelector('#player-fields');
const round = document.querySelector('#round');
const status = document.querySelector('#game-status');
const scorePanel = document.querySelector('#score-panel');
const roundTitle = document.querySelector('#round-title');
const restart = document.querySelector('#restart');
const victory = document.querySelector('#victory');
const victoryTitle = document.querySelector('#victory-title');
const victoryName = document.querySelector('#victory-name');
const victoryPoints = document.querySelector('#victory-points');
const clue = document.querySelector('#clue');
const wordBoard = document.querySelector('#word');
const feedback = document.querySelector('#feedback');
const turn = document.querySelector('#turn');
const alphabet = document.querySelector('#alphabet');
const scores = document.querySelector('#scores');
const spin = document.querySelector('#spin');
const nameWordButton = document.querySelector('#name-word');
const wordDialog = document.querySelector('#word-dialog');
const answerForm = document.querySelector('#answer-form');
const answerInput = document.querySelector('#word-answer');
const cancelAnswer = document.querySelector('#cancel-answer');
const wheel = document.querySelector('#wheel');
const prizeChoice = document.querySelector('#prize-choice');
const takePrizeButton = document.querySelector('#take-prize');
const stayButton = document.querySelector('#stay');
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

function setSecretVisibility(visible) {
  secretEntry.classList.toggle('masked', !visible);
  toggleSecret.textContent = visible ? 'Скрыть' : 'Показать';
  toggleSecret.setAttribute('aria-label', visible ? 'Скрыть секретное слово' : 'Показать секретное слово');
}

function updateSecretMask() {
  secretMask.textContent = '•'.repeat(secretInput.value.length);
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
  const noPlayersLeft = game.activePlayer === -1;
  const choosingLetter = game.phase === 'choose';
  const choosingTile = game.phase === 'choose-tile';

  for (const [index, tile] of Array.from(wordBoard.children).entries()) {
    const letter = game.word[index];
    const revealed = finished || game.guesses.has(letter);
    tile.classList.toggle('open', revealed);
    tile.disabled = revealed || !choosingTile;
    tile.firstElementChild.textContent = revealed ? letter : '❄';
    tile.setAttribute('aria-label', revealed ? letter : `Закрытая ячейка ${index + 1}`);
  }

  for (const [letter, button] of letterButtons) {
    const guessed = game.guesses.has(letter);
    button.disabled = guessed || !choosingLetter;
    button.classList.toggle('hit', guessed && game.word.includes(letter));
    button.classList.toggle('miss', guessed && !game.word.includes(letter));
  }

  spin.disabled = game.phase !== 'spin';
  nameWordButton.disabled = !canNameWord();
  spin.inert = game.phase === 'choose-prize';
  prizeChoice.inert = game.phase !== 'choose-prize';
  const instructions = {
    spin: 'Крутите барабан.',
    spinning: 'Барабан вращается…',
    choose: 'Выберите букву из алфавита.',
    'choose-tile': 'Нажмите на закрытую ячейку.',
    'choose-prize': 'Выберите, забрать приз или остаться в игре.',
  };
  if (finished) {
    turn.textContent = noPlayersLeft
      ? `Раунд завершён. Загаданное слово — ${game.word}.`
      : `Слово открыто — ${game.word}!`;
  } else {
    turn.textContent = `Ходит ${player.name}. ${instructions[game.phase]}`;
  }

  scores.replaceChildren(...game.players.map((entry, index) => {
    const row = document.createElement('li');
    row.className = 'score';
    row.classList.toggle('current', !finished && index === game.activePlayer);
    row.classList.toggle('withdrawn', Boolean(entry.exitReason));
    const name = document.createElement('span');
    name.textContent = entry.name;
    const points = document.createElement('strong');
    points.textContent = entry.score;
    if (entry.exitReason) {
      const badge = document.createElement('span');
      badge.className = 'exit-badge';
      badge.textContent = entry.exitReason === 'prize' ? 'Приз получен' : 'Выбыл';
      name.append(' ', badge);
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
    players: activeInputs.map(input => ({ name: input.value.trim(), score: 0, exitReason: null })),
    activePlayer: 0,
    guesses: new Set(),
    pointsPerLetter: 0,
    phase: 'spin',
  };

  clue.textContent = hintInput.value.trim();
  wordBoard.style.setProperty('--tile-columns', Math.min(game.word.length, 12));
  wordBoard.replaceChildren(...Array.from(game.word, letter => {
    const tile = document.createElement('button');
    tile.type = 'button';
    tile.className = 'tile';
    tile.append(document.createElement('span'));
    tile.addEventListener('click', () => guessLetter(letter));
    return tile;
  }));
  secretInput.value = '';
  updateSecretMask();
  setSecretVisibility(false);
  hintInput.value = '';
  feedback.textContent = '';
  setup.hidden = true;
  status.hidden = false;
  round.hidden = false;
  scorePanel.hidden = false;
  studio.classList.add('in-round');
  restart.hidden = false;
  renderRound();
  focusSpin();
}

function spinWheel() {
  if (game?.phase !== 'spin') return;

  const index = Math.floor(Math.random() * SECTORS.length);
  const target = (POINTER_ANGLE - index * SECTOR_ANGLE + 360) % 360;
  rotation += 5 * 360 + (target - rotation % 360 + 360) % 360;

  game.phase = 'spinning';
  feedback.textContent = '';
  renderRound();
  wheel.style.transform = `rotate(${rotation}deg)`;
  if (!reducedMotion.matches) cue('spin');
  spinTimer = window.setTimeout(() => landOnSector(SECTORS[index]), reducedMotion.matches ? 0 : spinDuration);
}

function passTurn() {
  const { players, activePlayer } = game;
  for (let offset = 1; offset <= players.length; offset += 1) {
    const index = (activePlayer + offset) % players.length;
    if (!players[index].exitReason) {
      game.activePlayer = index;
      return;
    }
  }
  game.activePlayer = -1;
  game.phase = 'finished';
}

function focusAlphabet() {
  window.scrollTo(0, 0);
  alphabet.querySelector('button:not(:disabled)')?.focus({ preventScroll: true });
}

function focusSpin() {
  window.scrollTo(0, 0);
  spin.focus({ preventScroll: true });
}

function takePrize() {
  if (game?.phase !== 'choose-prize') return;

  const { name } = game.players[game.activePlayer];
  leaveRound('prize', `${name} забирает приз и выходит из раунда.`);
}

function leaveRound(reason, message) {
  game.players[game.activePlayer].exitReason = reason;
  game.phase = 'spin';
  feedback.textContent = message;
  passTurn();
  renderRound();
  if (game.phase === 'finished') {
    showRoundResult();
  } else {
    focusSpin();
  }
}

function canNameWord() {
  return ['spin', 'choose', 'choose-tile'].includes(game?.phase);
}

function openWordDialog() {
  if (!canNameWord()) return;

  answerForm.reset();
  wordDialog.showModal();
}

function guessWord(event) {
  event.preventDefault();
  if (!canNameWord() || !wordDialog.open) return;

  const answer = answerInput.value.toUpperCase();
  const { name } = game.players[game.activePlayer];
  wordDialog.close();
  if (answer !== game.word) {
    cue('miss');
    leaveRound('wrong-word', `${name} назвал неверное слово и выходит из раунда.`);
    return;
  }

  game.phase = 'finished';
  feedback.textContent = `${name} угадал слово целиком.`;
  renderRound();
  showRoundResult();
}

function stayForLetter() {
  if (game?.phase !== 'choose-prize') return;

  game.phase = 'choose';
  game.pointsPerLetter = PRIZE_LETTER_POINTS;
  feedback.textContent = `За каждое вхождение буквы: ${PRIZE_LETTER_POINTS} очков.`;
  renderRound();
  focusAlphabet();
}

function landOnSector(result) {
  const player = game.players[game.activePlayer];
  game.phase = 'spin';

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
      game.phase = 'choose-prize';
      feedback.textContent = 'Сектор «Приз».';
      cue('prize');
      break;
    case 'tile':
      game.phase = 'choose-tile';
      game.pointsPerLetter = 0;
      feedback.textContent = 'Сектор «Буква»: откройте букву на табло без очков.';
      cue('stop');
      break;
    default:
      game.phase = 'choose';
      game.pointsPerLetter = result.points;
      feedback.textContent = `За каждое вхождение буквы: ${result.points} очков.`;
      cue('stop');
  }

  renderRound();
  if (game.phase === 'choose') {
    focusAlphabet();
  } else if (game.phase === 'choose-tile') {
    window.scrollTo(0, 0);
    wordBoard.querySelector('button:not(:disabled)')?.focus({ preventScroll: true });
  } else if (game.phase === 'choose-prize') {
    window.scrollTo(0, 0);
    takePrizeButton.focus({ preventScroll: true });
  } else {
    focusSpin();
  }
}

function guessLetter(letter) {
  if ((game?.phase !== 'choose' && game?.phase !== 'choose-tile') || game.guesses.has(letter)) return;

  const player = game.players[game.activePlayer];
  const matches = Array.from(game.word).filter(character => character === letter).length;
  game.guesses.add(letter);
  if (matches) {
    const earned = matches * game.pointsPerLetter;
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
    showRoundResult();
  } else {
    cue(matches ? 'hit' : 'miss');
    focusSpin();
  }
}

function showRoundResult() {
  const winner = game.players[game.activePlayer];
  if (!winner) {
    cue('finish');
    roundTitle.focus();
    return;
  }

  victoryTitle.textContent = 'Победитель раунда';
  victoryName.textContent = winner.name;
  victoryPoints.textContent = `Счёт ${winner.score.toLocaleString('ru')}`;
  victory.hidden = false;
  cue('victory');
  victory.focus();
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
  status.hidden = true;
  round.hidden = true;
  scorePanel.hidden = true;
  victory.hidden = true;
  studio.classList.remove('in-round');
  restart.hidden = true;
  spin.disabled = true;
  secretInput.focus();
}

function clearFieldError(event) {
  event.target.setCustomValidity('');
}

playerCount.addEventListener('change', updatePlayerFields);
secretInput.addEventListener('input', updateSecretMask);
toggleSecret.addEventListener('click', () => {
  setSecretVisibility(secretEntry.classList.contains('masked'));
});
setSecretVisibility(false);
updateSecretMask();
toggleSecret.hidden = false;
form.addEventListener('input', clearFieldError);
form.addEventListener('submit', startRound);
spin.addEventListener('click', spinWheel);
nameWordButton.addEventListener('click', openWordDialog);
answerForm.addEventListener('submit', guessWord);
cancelAnswer.addEventListener('click', () => wordDialog.close());
takePrizeButton.addEventListener('click', takePrize);
stayButton.addEventListener('click', stayForLetter);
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
