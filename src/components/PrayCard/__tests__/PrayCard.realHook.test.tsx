import {vi, describe, it, expect, beforeEach, afterEach} from 'vitest'
import {act, render, fireEvent} from '@testing-library/react'
import {BrowserRouter} from 'react-router-dom'
import {MysteryTypes} from 'src/consts/MysteryTypes'
import {CROSS_BEAD} from 'src/consts/beads'
import {DECADE_FISH_MS} from 'src/components/FishCelebration/FishCelebration'
import {ALL_DECADES_MASK} from 'src/utils/rosaryGroups'
import {IIntention} from 'src/pages/IntentionPage/Interface'
import {PrayCard} from '../PrayCard'

// Unlike PrayCard.test.tsx, useIntentions is the real hook here, backed by
// jsdom localStorage. Only useAdvanceKeys is wrapped, to record `enabled`.
const keys = vi.hoisted(() => ({enabled: [] as boolean[]}))

vi.mock('src/hooks/useAdvanceKeys', async () => {
  const actual = await vi.importActual<
    typeof import('src/hooks/useAdvanceKeys')
  >('src/hooks/useAdvanceKeys')
  return {
    ...actual,
    useAdvanceKeys: (advance: () => void, enabled: boolean) => {
      keys.enabled.push(enabled)
      actual.useAdvanceKeys(advance, enabled)
    },
  }
})

const STORAGE_KEY = 'rosary-intentions'

const seed = (intention: Partial<IIntention>) => {
  const full: IIntention = {
    id: 'test',
    title: 'My intention',
    description: 'desc',
    currentMystery: MysteryTypes.Joyful1,
    ...intention,
  }
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify([full]))
}

const stored = (): IIntention =>
  JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '[]')[0]

const renderCard = () =>
  render(
    <BrowserRouter>
      <PrayCard id="test" />
    </BrowserRouter>,
  )

const lastEnabled = () => keys.enabled[keys.enabled.length - 1]

describe('PrayCard with the real progress hook', () => {
  beforeEach(() => {
    window.localStorage.clear()
    keys.enabled.length = 0
  })

  afterEach(() => {
    vi.useRealTimers()
    window.localStorage.clear()
  })

  it('completing a full rosary shows the rosary fish over the complete screen and counts it', () => {
    seed({
      currentMystery: MysteryTypes.Glorious5,
      currentBead: CROSS_BEAD,
      decadesPrayed: ALL_DECADES_MASK,
      completedRosaries: 2,
    })
    const {getByTestId, getByText, queryByTestId} = renderCard()
    expect(lastEnabled()).toBe(true)

    fireEvent.click(getByTestId('pray-next-button'))

    expect(getByTestId('fish-text').textContent).toBe('prayer.fish.rosary')
    // The complete screen is already underneath
    expect(getByTestId('pray-reload-button')).toBeTruthy()
    expect(getByTestId('completed-rosaries').textContent).toContain('3')
    expect(stored()).toMatchObject({
      currentMystery: MysteryTypes.Complete,
      currentBead: 0,
      decadesPrayed: 0,
      completedRosaries: 3,
    })
    expect(lastEnabled()).toBe(false)

    fireEvent.click(getByTestId('fish-celebration'))
    expect(queryByTestId('fish-celebration')).toBeNull()
    expect(getByText('prayer.rosaryCompleteTitle')).toBeTruthy()
  })

  it('leaving the Joyful 3 cross shows the decade fish, then Joyful 4 on its Our Father', () => {
    vi.useFakeTimers()
    seed({currentMystery: MysteryTypes.Joyful3, currentBead: CROSS_BEAD})
    const {getByTestId, queryByTestId} = renderCard()

    fireEvent.click(getByTestId('pray-next-button'))
    expect(getByTestId('fish-text').textContent).toBe('prayer.fish.decade')
    expect(stored()).toMatchObject({
      currentMystery: MysteryTypes.Joyful4,
      currentBead: 0,
      decadesPrayed: 1 << (MysteryTypes.Joyful3 - 1),
    })

    act(() => {
      vi.advanceTimersByTime(DECADE_FISH_MS)
    })
    expect(queryByTestId('fish-celebration')).toBeNull()
    expect(getByTestId('rosary-header-subtitle').textContent).toContain(
      'joyful4',
    )
    expect(getByTestId('bead-0').getAttribute('data-state')).toBe('active')
  })

  it('advance keys are disabled while a fish is open and re-enabled after it closes', () => {
    vi.useFakeTimers()
    seed({currentMystery: MysteryTypes.Joyful3, currentBead: CROSS_BEAD})
    const {getByTestId, queryByTestId} = renderCard()
    expect(lastEnabled()).toBe(true)

    fireEvent.click(getByTestId('pray-next-button'))
    expect(getByTestId('fish-celebration')).toBeTruthy()
    expect(lastEnabled()).toBe(false)

    act(() => {
      vi.advanceTimersByTime(DECADE_FISH_MS)
    })
    expect(queryByTestId('fish-celebration')).toBeNull()
    expect(lastEnabled()).toBe(true)
  })
})
