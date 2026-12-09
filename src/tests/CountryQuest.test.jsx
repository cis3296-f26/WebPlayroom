import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import CountryQuest from '../game_containers/CountryQuest.jsx'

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