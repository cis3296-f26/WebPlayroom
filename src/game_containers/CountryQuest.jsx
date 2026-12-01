import { useState, useEffect } from 'react'
import { QUESTIONS } from './countryQuestions'
import './CountryQuest.css'

const DIFFICULTY = {
  easy:   { label: 'Easy',   color: '#2e9e5b', hint: true,  time: 0,  note: 'Hints' },
  medium: { label: 'Medium', color: '#d9780f', hint: false, time: 40, note: '40 sec' },
  hard:   { label: 'Hard',   color: '#b3322f', hint: false, time: 20, note: '20 sec' },
}

const TIMEOUT = '__timeout__'

// Background images
const first = (files) => Object.values(files)[0]
const SELECT_BG = first(import.meta.glob('./cq_difficulty_bg.*', { eager: true, import: 'default' }))
const PLAY_BG = first(import.meta.glob('./cq_question_bg.*', { eager: true, import: 'default' }))
const bgStyle = (url) => (url ? { backgroundImage: `url("${url}")` } : undefined)

// Scoring
const ROUND_SIZE = 5
const MAX_POINTS = 15
const STREAK_STEP = 0.1
const MAX_STREAK_STEPS = 4
const PERFECT_BONUS = 10
const MAX_TOTAL =
  MAX_POINTS * (ROUND_SIZE + (STREAK_STEP * (ROUND_SIZE - 1) * ROUND_SIZE) / 2) + PERFECT_BONUS

const fmt = (n) => Number(n.toFixed(1))

const pointsFor = (level, timeLeft) => {
  const limit = DIFFICULTY[level].time
  if (!limit) return MAX_POINTS // easy: flat
  return Math.max(1, Math.ceil((MAX_POINTS * timeLeft) / limit))
}

const shuffle = (arr) => {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

function CountryQuest() {
  const [difficulty, setDifficulty] = useState(null)
  const [round, setRound] = useState([])
  const [index, setIndex] = useState(0)
  const [score, setScore] = useState(0)
  const [streak, setStreak] = useState(0)
  const [streakTotal, setStreakTotal] = useState(0)
  const [correctCount, setCorrectCount] = useState(0)
  const [lastPoints, setLastPoints] = useState(0)
  const [lastBonus, setLastBonus] = useState(0)
  const [hintShown, setHintShown] = useState(false)
  const [picked, setPicked] = useState(null)
  const [timeLeft, setTimeLeft] = useState(0)
  const [finished, setFinished] = useState(false)

  const start = (level) => {
    setDifficulty(level)
    setRound(
      shuffle(QUESTIONS[level])
        .slice(0, ROUND_SIZE)
        .map((q) => ({ ...q, options: shuffle(q.options) }))
    )
    setIndex(0)
    setScore(0)
    setStreak(0)
    setStreakTotal(0)
    setCorrectCount(0)
    setLastPoints(0)
    setLastBonus(0)
    setHintShown(false)
    setPicked(null)
    setTimeLeft(DIFFICULTY[level].time)
    setFinished(false)
  }

  const reset = () => setDifficulty(null)

  // Countdown
  useEffect(() => {
    if (!difficulty || finished || picked !== null) return
    if (!DIFFICULTY[difficulty].time) return
    if (timeLeft <= 0) {
      setPicked(TIMEOUT)
      setStreak(0)
      return
    }
    const id = setTimeout(() => setTimeLeft((t) => t - 1), 1000)
    return () => clearTimeout(id)
  }, [timeLeft, difficulty, finished, picked])

  const choose = (option) => {
    if (picked !== null) return
    setPicked(option)
    if (option === round[index].answer) {
      const base = pointsFor(difficulty, timeLeft)
      const bonus = base * STREAK_STEP * Math.min(streak, MAX_STREAK_STEPS)
      setScore((s) => s + base + bonus)
      setStreakTotal((t) => t + bonus)
      setCorrectCount((c) => c + 1)
      setStreak(streak + 1)
      setLastPoints(base)
      setLastBonus(bonus)
    } else {
      setStreak(0)
    }
  }

  const next = () => {
    if (index + 1 === round.length) {
      setFinished(true)
    } else {
      setIndex(index + 1)
      setPicked(null)
      setHintShown(false)
      setTimeLeft(DIFFICULTY[difficulty].time)
    }
  }

  // difficulty
  if (!difficulty) {
    return (
      <div className="cq-bg" style={bgStyle(SELECT_BG)}>
        <div className="cq-page">
          <button className="game-button cq-back" onClick={() => window.history.back()}>
            &larr; Back
          </button>
          <h1 className="cq-title">CountryQuest</h1>
          <p className="cq-subtitle">Choose your difficulty</p>
          <div className="cq-levels">
            {Object.entries(DIFFICULTY).map(([key, d]) => (
              <button
                key={key}
                className="game-button cq-level"
                style={{ '--accent': d.color }}
                onClick={() => start(key)}
              >
                <span className="cq-level-name">{d.label}</span>
                <span className="cq-level-note">{d.note}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    )
  }

  const d = DIFFICULTY[difficulty]

  // results
  if (finished) {
    const perfect = correctCount === round.length ? PERFECT_BONUS : 0
    const total = score + perfect
    return (
      <div className="cq-bg" style={bgStyle(PLAY_BG)}>
        <div className="cq-page cq-results" style={{ '--accent': d.color }}>
          <div className="cq-header cq-header-center">
            <span className="cq-badge">{d.label}</span>
          </div>
          <h1 className="cq-title">Round complete!</h1>
          <div className="cq-bigscore">{Math.round(total)} / {MAX_TOTAL}</div>
          <p>Correct answers: {correctCount} / {round.length}</p>
          <p>Answer points: {fmt(score - streakTotal)}</p>
          <p>Streak bonus: +{fmt(streakTotal)}</p>
          {perfect > 0 && <p><strong>Perfect round bonus: +{perfect}</strong></p>}
          <div className="cq-actions">
            <button className="game-button cq-big" onClick={() => start(difficulty)}>Play again</button>
            <button className="game-button cq-big" onClick={reset}>Change difficulty</button>
          </div>
        </div>
      </div>
    )
  }

  // question
  const q = round[index]
  const answered = picked !== null
  const lowTime = d.time > 0 && timeLeft <= 5 && !answered

  return (
    <div className="cq-bg" style={bgStyle(PLAY_BG)}>
      <div className="cq-page" style={{ '--accent': d.color }}>
        <div className="cq-header">
          <div className="cq-header-left">
            <span className="cq-badge">{d.label}</span>
            <span className="cq-progress">Question {index + 1} of {round.length}</span>
          </div>
          {d.time > 0 && (
            <div className="cq-timer">
              <span className={`cq-timer-num ${lowTime ? 'low' : ''}`}>{timeLeft}</span>s
            </div>
          )}
        </div>

        <div className="cq-stats">
          <span>Score: {Math.round(score)}</span>
          <span>Streak: {streak}</span>
          {!answered && <span>Worth: {pointsFor(difficulty, timeLeft)} pts</span>}
        </div>

        <h2 className="cq-prompt">{q.prompt}</h2>

        <div className="cq-answers">
          {q.options.map((opt) => {
            let cls = 'game-button cq-big cq-answer'
            if (answered) {
              if (opt === q.answer) cls += ' correct'
              else if (opt === picked) cls += ' wrong'
              else cls += ' dim'
            }
            return (
              <button
                key={opt}
                className={cls}
                disabled={answered}
                onClick={() => choose(opt)}
              >
                {opt}
              </button>
            )
          })}
        </div>

        <div className="cq-feedback">
          {answered &&
            (picked === TIMEOUT
              ? `Time's up! The answer is ${q.answer}.`
              : picked === q.answer
                ? `Correct! +${lastPoints} points${lastBonus ? ` (+${fmt(lastBonus)} streak bonus)` : ''}`
                : `Not quite. The answer is ${q.answer}.`)}
        </div>

        {d.hint && !answered && (
          <div className="cq-hintbox">
            <button
              className="game-button cq-big small"
              onClick={() => setHintShown(true)}
              disabled={hintShown}
            >
              Show hint
            </button>
            {hintShown && <p className="cq-hint">Hint: {q.hint}</p>}
          </div>
        )}

        <div className="cq-actions">
          {answered && (
            <button className="game-button cq-big" onClick={next}>
              {index + 1 === round.length ? 'See results' : 'Next question'}
            </button>
          )}
          <button className="game-button cq-big" onClick={reset}>Change difficulty</button>
        </div>
      </div>
    </div>
  )
}

export default CountryQuest