// Covers the table when the game ends, like the Snake game's game-over screen
//   winner      - 1 or 2
//   name        - what to call the winner (defaults to "Player 1" or "Player 2")
//   message     - how the game ended, from the rules (e.g. "Player 2 sank the 8 too early...")
//   onPlayAgain - starts a new game
export default function WinOverlay ({ winner, name = `Player ${winner}`, message, onPlayAgain }) {
  // The title already says who won, so drop a trailing "<name> wins!" sentence from the rules' message
  const ending = ` ${name} wins!`
  const reason = message.endsWith(ending) ? message.slice(0, -ending.length) : message

  return (
    <div className='pool-overlay' role='dialog' aria-label='Game over'>
      <p className='pool-overlay-title'>{name} wins!</p>
      <p className='pool-overlay-message'>{reason}</p>
      <button className='game-button' onClick={onPlayAgain}>Play again</button>
    </div>
  )
}
