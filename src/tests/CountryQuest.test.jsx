import { afterEach, describe, it, expect, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import CountryQuest from '../game_containers/CountryQuest.jsx'
import { QUESTIONS } from '../game_containers/countryQuestions.js'

afterEach(() => vi.useRealTimers())

function currentQuestion(level) {
  const prompt = screen.getByRole('heading', { level: 2 }).textContent
  return QUESTIONS[level].find(question => question.prompt === prompt)
}

describe('Country Quest difficulty settings', () => {
  it('starts on the difficulty picker with Easy, Medium and Hard options', () => {
    render(<CountryQuest />)
    expect(screen.getByRole('heading', { name: 'CountryQuest' })).toBeInTheDocument()
    expect(screen.getByText(/choose your difficulty/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Easy/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Medium/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Hard/i })).toBeInTheDocument()
  })

  it('does not show a question before a difficulty is chosen', () => {
    render(<CountryQuest />)
    expect(screen.queryByText(/question 1 of/i)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /show hint/i })).not.toBeInTheDocument()
  })

  it.each([
    { level: 'Easy', hasHint: true, timer: null },
    { level: 'Medium', hasHint: false, timer: '40' },
    { level: 'Hard', hasHint: false, timer: '20' },
  ])('choosing $level starts a 5-question round with the right rules', async ({ level, hasHint, timer }) => {
    const user = userEvent.setup()
    render(<CountryQuest />)
    await user.click(screen.getByRole('button', { name: new RegExp(`^${level}`, 'i') }))

    expect(screen.getByText('Question 1 of 5')).toBeInTheDocument()
    expect(screen.queryByText(/choose your difficulty/i)).not.toBeInTheDocument()

    if (hasHint) {
      expect(screen.getByRole('button', { name: /show hint/i })).toBeInTheDocument()
    } else {
      expect(screen.queryByRole('button', { name: /show hint/i })).not.toBeInTheDocument()
      expect(screen.getByText(timer)).toBeInTheDocument()
    }
  })

  it('"Change difficulty" returns to the picker so a new level can be chosen', async () => {
    const user = userEvent.setup()
    render(<CountryQuest />)
    await user.click(screen.getByRole('button', { name: /^Hard/i }))
    await user.click(screen.getByRole('button', { name: /change difficulty/i }))

    expect(screen.getByText(/choose your difficulty/i)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /^Easy/i }))
    expect(screen.getByText('Easy')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /show hint/i })).toBeInTheDocument()
  })
})

describe('Country Quest rounds', () => {
  it('shows the hint and gives a perfect round bonus after five correct answers', async () => {
    const user = userEvent.setup()
    render(<CountryQuest />)
    await user.click(screen.getByRole('button', { name: /^Easy/i }))
    await user.click(screen.getByRole('button', { name: 'Show hint' }))
    expect(screen.getByText(`Hint: ${currentQuestion('easy').hint}`)).toBeVisible()

    for (let i = 0; i < 5; i++) {
      const question = currentQuestion('easy')
      const answer = screen.getByRole('button', { name: question.answer, exact: true })
      await user.click(answer)
      expect(answer).toBeDisabled()
      expect(screen.getByText(/Correct! \+15 points/)).toBeVisible()
      await user.click(screen.getByRole('button', { name: i === 4 ? 'See results' : 'Next question' }))
    }

    expect(screen.getByRole('heading', { name: 'Round complete!' })).toBeVisible()
    expect(screen.getByText('Correct answers: 5 / 5')).toBeVisible()
    expect(screen.getByText('Streak bonus: +15')).toBeVisible()
    expect(screen.getByText('Perfect round bonus: +10')).toBeVisible()
    expect(screen.getByText('100 / 100')).toBeVisible()

    await user.click(screen.getByRole('button', { name: 'Play again' }))
    expect(screen.getByText('Question 1 of 5')).toBeVisible()
    expect(screen.getByText('Score: 0')).toBeVisible()
  })

  it('clears the streak and reveals the right answer after a wrong answer', async () => {
    const user = userEvent.setup()
    render(<CountryQuest />)
    await user.click(screen.getByRole('button', { name: /^Easy/i }))
    await user.click(screen.getByRole('button', { name: currentQuestion('easy').answer, exact: true }))
    expect(screen.getByText('Streak: 1')).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Next question' }))

    const question = currentQuestion('easy')
    const wrong = question.options.find(option => option !== question.answer)
    await user.click(screen.getByRole('button', { name: wrong, exact: true }))
    expect(screen.getByText(`Not quite. The answer is ${question.answer}.`)).toBeVisible()
    expect(screen.getByText('Streak: 0')).toBeVisible()
    expect(screen.getByText('Score: 15')).toBeVisible()
  })

  it('ends a timed question on expiry and starts a fresh timer on the next question', async () => {
    vi.useFakeTimers()
    render(<CountryQuest />)
    fireEvent.click(screen.getByRole('button', { name: /^Hard/i }))

    for (let i = 0; i < 20; i++) {
      await act(async () => vi.advanceTimersByTimeAsync(1000))
    }
    const { answer } = currentQuestion('hard')
    expect(screen.getByText(`Time's up! The answer is ${answer}.`)).toBeVisible()
    expect(screen.getByRole('button', { name: answer, exact: true })).toBeDisabled()
    expect(screen.getByText('Score: 0')).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: 'Next question' }))
    expect(screen.getByText('Question 2 of 5')).toBeVisible()
    expect(screen.getByText('20')).toBeVisible()
  })
})
