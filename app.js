(() => {
  const cells = [...document.querySelectorAll('.cell')];
  const statusText = document.getElementById('status-text');
  const turnMarker = document.getElementById('turn-marker');
  const panelX = document.getElementById('score-x-panel');
  const panelO = document.getElementById('score-o-panel');
  const line = document.getElementById('win-line');
  const modeButtons = [document.getElementById('friend-mode'), document.getElementById('computer-mode')];
  const winSets = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];

  let board = Array(9).fill('');
  let current = 'X';
  let active = true;
  let vsComputer = false;
  let thinking = false;
  let scores = { X: 0, O: 0 };
  let round = 1;
  let timer = null;

  function playerName(mark) {
    return mark === 'X' ? 'Player One' : (vsComputer ? 'The Guardian' : 'Player Two');
  }

  function updateScoreboard() {
    document.getElementById('score-x').textContent = scores.X;
    document.getElementById('score-o').textContent = scores.O;
    document.getElementById('player-o-name').textContent = vsComputer ? 'TEMPLE GUARDIAN' : 'PLAYER TWO';
    panelX.classList.toggle('active-player', active && current === 'X');
    panelO.classList.toggle('active-player', active && current === 'O' && !thinking);
  }

  function setStatus(message, marker = current) {
    statusText.textContent = message;
    turnMarker.textContent = marker === 'X' ? '×' : marker === 'O' ? '○' : '✦';
    turnMarker.classList.toggle('o-turn', marker === 'O');
  }

  function refreshBoard() {
    cells.forEach((cell, index) => {
      const mark = board[index];
      cell.innerHTML = mark ? `<span class="mark mark-${mark.toLowerCase()}" aria-hidden="true">${mark === 'X' ? '×' : '○'}</span>` : '';
      const row = Math.floor(index / 3) + 1;
      const column = index % 3 + 1;
      cell.setAttribute('aria-label', `Row ${row}, column ${column}, ${mark ? mark === 'X' ? 'X' : 'O' : 'empty'}`);
      cell.disabled = !active || thinking || Boolean(mark);
      cell.classList.remove('winner');
    });
    updateScoreboard();
  }

  function winningSet(position = board) {
    return winSets.find(([a, b, c]) => position[a] && position[a] === position[b] && position[b] === position[c]);
  }

  function showWinningLine(set) {
    const coords = {
      0: [50, 50], 1: [150, 50], 2: [250, 50],
      3: [50, 150], 4: [150, 150], 5: [250, 150],
      6: [50, 250], 7: [150, 250], 8: [250, 250]
    };
    const [start, , end] = set;
    line.setAttribute('x1', coords[start][0]);
    line.setAttribute('y1', coords[start][1]);
    line.setAttribute('x2', coords[end][0]);
    line.setAttribute('y2', coords[end][1]);
    line.classList.remove('draw');
    void line.getBoundingClientRect();
    line.classList.add('draw');
    set.forEach(index => cells[index].classList.add('winner'));
  }

  function finishGame() {
    const winning = winningSet();
    active = false;
    if (winning) {
      scores[current] += 1;
      refreshBoard();
      showWinningLine(winning);
      setStatus(`${playerName(current)} wins the round!`, current);
    } else {
      refreshBoard();
      setStatus('A lovely draw. Well played!', '');
    }
  }

  function play(index) {
    if (!active || thinking || board[index]) return;
    board[index] = current;
    if (winningSet() || board.every(Boolean)) {
      finishGame();
      return;
    }
    current = current === 'X' ? 'O' : 'X';
    refreshBoard();
    setStatus(`${playerName(current)}'s turn`, current);
    if (vsComputer && current === 'O') queueComputerMove();
  }

  // Minimax makes the guardian impossible to beat, but it never misses a draw.
  function bestComputerMove() {
    let bestScore = -Infinity;
    let bestMoves = [];
    for (let index = 0; index < board.length; index += 1) {
      if (board[index]) continue;
      board[index] = 'O';
      const score = minimax(board, false, 0);
      board[index] = '';
      if (score > bestScore) {
        bestScore = score;
        bestMoves = [index];
      } else if (score === bestScore) {
        bestMoves.push(index);
      }
    }
    return bestMoves[Math.floor(Math.random() * bestMoves.length)];
  }

  function minimax(position, maximizing, depth) {
    const winning = winningSet(position);
    if (winning) return position[winning[0]] === 'O' ? 10 - depth : depth - 10;
    if (position.every(Boolean)) return 0;
    let best = maximizing ? -Infinity : Infinity;
    for (let index = 0; index < position.length; index += 1) {
      if (position[index]) continue;
      position[index] = maximizing ? 'O' : 'X';
      const score = minimax(position, !maximizing, depth + 1);
      position[index] = '';
      best = maximizing ? Math.max(best, score) : Math.min(best, score);
    }
    return best;
  }

  function queueComputerMove() {
    thinking = true;
    updateScoreboard();
    setStatus('The Guardian is thinking…', 'O');
    cells.forEach(cell => { cell.disabled = true; });
    timer = window.setTimeout(() => {
      thinking = false;
      timer = null;
      const move = bestComputerMove();
      if (Number.isInteger(move) && active) play(move);
    }, 470);
  }

  function newRound(increment = true) {
    if (timer !== null) window.clearTimeout(timer);
    timer = null;
    thinking = false;
    if (increment) round += 1;
    document.getElementById('round-label').textContent = `ROUND ${String(round).padStart(2, '0')}`;
    board = Array(9).fill('');
    current = 'X';
    active = true;
    line.classList.remove('draw');
    line.setAttribute('x1', 0);
    line.setAttribute('y1', 0);
    line.setAttribute('x2', 0);
    line.setAttribute('y2', 0);
    refreshBoard();
    setStatus("Player One's turn", 'X');
  }

  cells.forEach((cell, index) => cell.addEventListener('click', () => play(index)));
  document.getElementById('new-round').addEventListener('click', () => newRound());
  document.getElementById('reset-score').addEventListener('click', () => {
    scores = { X: 0, O: 0 };
    round = 1;
    newRound(false);
  });

  modeButtons.forEach((button, index) => {
    button.addEventListener('click', () => {
      const nextMode = index === 1;
      if (nextMode === vsComputer) return;
      vsComputer = nextMode;
      modeButtons.forEach((mode, i) => {
        const selected = i === index;
        mode.classList.toggle('active', selected);
        mode.setAttribute('aria-pressed', String(selected));
      });
      newRound(false);
    });
  });

  refreshBoard();
  setStatus("Player One's turn", 'X');
})();
