import {vi, describe, it, expect, afterEach} from 'vitest'
import {act, render, fireEvent, waitFor} from '@testing-library/react'
import {BrowserRouter} from 'react-router-dom'
import {MysteryTypes} from 'src/consts/MysteryTypes'
import {CROSS_BEAD} from 'src/consts/beads'
import {DECADE_FISH_MS} from 'src/components/FishCelebration/FishCelebration'
import {willCompleteRosary} from 'src/utils/rosaryGroups'
import {PrayCard} from '../PrayCard'

// vi.hoisted runs before imports — cannot reference imported enums here.
// MysteryTypes.Luminous3 = 10, MysteryTypes.Complete = 23 (raw numeric values).
const mocks = vi.hoisted(() => ({
  intention: {
    id: 'test',
    title: 'My intention',
    description: 'desc',
    currentMystery: 10 as number,
    currentBead: 4,
    decadesPrayed: 0,
    completedRosaries: 7,
  },
  tapBead: vi.fn(),
  jumpToMystery: vi.fn(),
  jumpToGroup: vi.fn(),
  restart: vi.fn(),
  prayNext: vi.fn(),
  prayPrev: vi.fn(),
  // Set by the mocked hook: re-renders the screen after a fake state change
  refresh: (() => undefined) as () => void,
}))

vi.mock('src/hooks', async () => {
  const {useReducer} = await import('react')
  return {
    useIntentions: () => {
      const [, refresh] = useReducer((n: number) => n + 1, 0)
      mocks.refresh = refresh
      return {
        getIntention: () => mocks.intention,
        tapBead: mocks.tapBead,
        jumpToMystery: mocks.jumpToMystery,
        jumpToGroup: mocks.jumpToGroup,
        restart: mocks.restart,
        prayNext: mocks.prayNext,
        prayPrev: mocks.prayPrev,
      }
    },
  }
})

const renderInRouter = (ui: React.ReactElement) =>
  render(<BrowserRouter>{ui}</BrowserRouter>)

// Fakes only the bead/mystery step of useIntentions.prayNext on the shared
// mock intention: it never resets a full decadesPrayed mask nor increments
// completedRosaries (PrayCard.realHook.test.tsx covers those with the real hook)
const fakePrayNext = (intention: typeof mocks.intention) => {
  if (intention.currentBead < CROSS_BEAD) {
    intention.currentBead += 1
    return
  }
  const completes = willCompleteRosary(intention)
  intention.decadesPrayed |= 1 << (intention.currentMystery - 1)
  intention.currentMystery = completes
    ? MysteryTypes.Complete
    : intention.currentMystery + 1
  intention.currentBead = 0
}

// Renders a live screen: every prayNext mutates the intention and re-renders
const renderLive = (mystery: MysteryTypes, bead: number, decadesPrayed = 0) => {
  Object.assign(mocks.intention, {
    currentMystery: mystery,
    currentBead: bead,
    decadesPrayed,
  })
  mocks.prayNext.mockReset()
  mocks.prayNext.mockImplementation((i: typeof mocks.intention) => {
    fakePrayNext(i)
    mocks.refresh()
  })
  return renderInRouter(<PrayCard id="test" />)
}

const activeDot = (getByTestId: (id: string) => HTMLElement, idx: number) =>
  getByTestId(`decade-dot-${idx}`).getAttribute('data-state')

describe('PrayCard', () => {
  it('renders the header, decade dots, the rosary loop, and Next button', () => {
    mocks.intention.currentMystery = MysteryTypes.Luminous3
    const {getByTestId, getByText} = renderInRouter(<PrayCard id="test" />)
    expect(getByTestId('rosary-header')).toBeTruthy()
    expect(getByTestId('decade-dots')).toBeTruthy()
    expect(getByTestId('rosary-loop')).toBeTruthy()
    expect(getByText(/prayer\.next/)).toBeTruthy()
  })

  it('Next button calls prayNext', () => {
    mocks.intention.currentMystery = MysteryTypes.Luminous3
    const {getByText} = renderInRouter(<PrayCard id="test" />)
    fireEvent.click(getByText(/prayer\.next/))
    expect(mocks.prayNext).toHaveBeenCalledWith(mocks.intention)
  })

  it('tapping the next-adjacent bead calls prayNext (advance)', () => {
    mocks.intention.currentMystery = MysteryTypes.Luminous3
    mocks.intention.currentBead = 4
    const {getByTestId} = renderInRouter(<PrayCard id="test" />)
    // currentBead = 4, so bead-5 is the next-adjacent
    fireEvent.click(getByTestId('bead-5').querySelector('button')!)
    expect(mocks.prayNext).toHaveBeenCalledWith(mocks.intention)
  })

  it('tapping the previous-adjacent bead calls prayPrev (retreat)', () => {
    mocks.intention.currentMystery = MysteryTypes.Luminous3
    mocks.intention.currentBead = 4
    const {getByTestId} = renderInRouter(<PrayCard id="test" />)
    fireEvent.click(getByTestId('bead-3').querySelector('button')!)
    expect(mocks.prayPrev).toHaveBeenCalledWith(mocks.intention)
  })

  it('tapping a decade dot calls jumpToMystery for that decade in the current group', () => {
    mocks.intention.currentMystery = MysteryTypes.Luminous3
    const {getByTestId} = renderInRouter(<PrayCard id="test" />)
    fireEvent.click(getByTestId('decade-dot-1'))
    expect(mocks.jumpToMystery).toHaveBeenCalledWith(
      mocks.intention,
      MysteryTypes.Luminous1,
    )
  })

  it('opens the group menu and jumps to a group on selection', () => {
    mocks.intention.currentMystery = MysteryTypes.Luminous3
    const {getByTestId} = renderInRouter(<PrayCard id="test" />)
    fireEvent.click(getByTestId('rosary-header-trigger'))
    fireEvent.click(getByTestId('group-menu-glorious'))
    expect(mocks.jumpToGroup).toHaveBeenCalled()
  })

  it('shows Restart instead of Next at Complete sentinel and dispatches restart()', () => {
    mocks.intention.currentMystery = MysteryTypes.Complete
    const {getByText, queryByText} = renderInRouter(<PrayCard id="test" />)
    expect(queryByText(/prayer\.next/)).toBeNull()
    fireEvent.click(getByText(/prayer\.restart/))
    expect(mocks.restart).toHaveBeenCalledWith(mocks.intention)
  })

  it('renders completed rosary count when > 0', () => {
    mocks.intention.currentMystery = MysteryTypes.Luminous3
    mocks.intention.completedRosaries = 7
    const {getByText} = renderInRouter(<PrayCard id="test" />)
    expect(getByText(/7/)).toBeTruthy()
  })

  it('every click path in PrayCard vibrates once', () => {
    window.localStorage.clear()
    const vibrate = vi.fn(() => true)
    Object.defineProperty(navigator, 'vibrate', {
      configurable: true,
      writable: true,
      value: vibrate,
    })
    try {
      mocks.intention.currentMystery = MysteryTypes.Luminous3
      mocks.intention.currentBead = 4
      const {getByTestId, getByText} = renderInRouter(<PrayCard id="test" />)
      const clickPaths = [
        () => fireEvent.click(getByText(/prayer\.next/)),
        () => fireEvent.click(getByTestId('rosary-image')),
        () => fireEvent.click(getByTestId('bead-5').querySelector('button')!),
        () => fireEvent.click(getByTestId('bead-3').querySelector('button')!),
      ]
      for (const click of clickPaths) {
        vibrate.mockClear()
        click()
        expect(vibrate).toHaveBeenCalledTimes(1)
      }
    } finally {
      // jsdom has no navigator.vibrate; do not leak the stub
      delete (navigator as {vibrate?: unknown}).vibrate
    }
  })

  it('Enter on the focused Next button advances exactly once', () => {
    mocks.intention.currentMystery = MysteryTypes.Luminous3
    mocks.intention.currentBead = 4
    const {getByTestId} = renderInRouter(<PrayCard id="test" />)
    const next = getByTestId('pray-next-button')
    next.focus()
    expect(document.activeElement).toBe(next)
    for (const key of ['Enter', ' ']) {
      mocks.prayNext.mockClear()
      // jsdom does not synthesize the native click a browser fires for
      // Enter/Space on a button, so model both: the keydown (which the key
      // hook must ignore) and the resulting click
      fireEvent.keyDown(next, {key})
      fireEvent.click(next)
      expect(mocks.prayNext).toHaveBeenCalledTimes(1)
    }
  })

  it('keys in the open group menu do not advance', () => {
    mocks.intention.currentMystery = MysteryTypes.Luminous3
    const {getByTestId} = renderInRouter(<PrayCard id="test" />)
    fireEvent.click(getByTestId('rosary-header-trigger'))
    const item = getByTestId('group-menu-glorious')
    mocks.prayNext.mockClear()
    for (const key of ['ArrowDown', 'PageDown', 'Enter', ' ']) {
      fireEvent.keyDown(item, {key})
    }
    expect(mocks.prayNext).not.toHaveBeenCalled()
  })

  it('Space after picking a part with the mouse advances instead of reopening the menu', async () => {
    mocks.intention.currentMystery = MysteryTypes.Luminous3
    const {getByTestId, queryByRole} = renderInRouter(<PrayCard id="test" />)
    // jsdom does not focus on mousedown; model the browser: a mousedown
    // focuses its focusable target unless its default is prevented
    const pointerClick = (el: HTMLElement) => {
      if (fireEvent.mouseDown(el)) {
        el.closest<HTMLElement>('[tabindex]')?.focus()
      }
      fireEvent.mouseUp(el)
      fireEvent.click(el)
    }
    pointerClick(getByTestId('rosary-header-trigger'))
    pointerClick(getByTestId('group-menu-glorious'))
    // Wait out the exit transition: the menu unmounts and restores focus
    await waitFor(() =>
      expect(document.querySelector('[role="menu"]')).toBeNull(),
    )
    mocks.prayNext.mockClear()
    const target = (document.activeElement ?? document.body) as HTMLElement
    fireEvent.keyDown(target, {key: ' '})
    expect(queryByRole('menu')).toBeNull()
    expect(mocks.prayNext).toHaveBeenCalledTimes(1)
  })

  it('a full Space press on the focused group trigger opens the menu without changing progress', () => {
    mocks.intention.currentMystery = MysteryTypes.Luminous3
    mocks.intention.currentBead = 4
    const {getByTestId, getByRole} = renderInRouter(<PrayCard id="test" />)
    const trigger = getByTestId('rosary-header-trigger')
    trigger.focus()
    mocks.jumpToGroup.mockClear()
    mocks.jumpToMystery.mockClear()
    mocks.prayNext.mockClear()
    // The keyup lands wherever focus is on release, which the opening menu moves
    fireEvent.keyDown(document.activeElement!, {key: ' '})
    fireEvent.keyUp(document.activeElement!, {key: ' '})
    expect(getByRole('menu')).toBeTruthy()
    expect(mocks.jumpToGroup).not.toHaveBeenCalled()
    expect(mocks.jumpToMystery).not.toHaveBeenCalled()
    expect(mocks.prayNext).not.toHaveBeenCalled()
  })

  it('an advance key on the page body advances', () => {
    mocks.intention.currentMystery = MysteryTypes.Luminous3
    mocks.prayNext.mockClear()
    renderInRouter(<PrayCard id="test" />)
    fireEvent.keyDown(document.body, {key: 'ArrowRight'})
    expect(mocks.prayNext).toHaveBeenCalledTimes(1)
  })

  it('renders gilt verse block with mystery-verse and mystery-reference when not complete', () => {
    mocks.intention.currentMystery = MysteryTypes.Joyful1
    const {getByTestId} = renderInRouter(<PrayCard id="test" />)
    // t() returns keys as strings in test env; key for Joyful1 verse contains 'joyful1'
    expect(getByTestId('mystery-verse').textContent).toContain('joyful1')
    expect(getByTestId('mystery-reference').textContent).toContain(
      'joyful1.description',
    )
  })

  describe('closing step', () => {
    afterEach(() => {
      mocks.prayNext.mockReset()
      vi.useRealTimers()
    })

    it('advancing past Hail Mary 10 shows the cross for the same mystery', () => {
      const {getByTestId, getByText} = renderLive(MysteryTypes.Joyful3, 10)
      fireEvent.click(getByText(/prayer\.next/))
      expect(mocks.intention.currentBead).toBe(CROSS_BEAD)
      expect(getByTestId('closing-veil')).toBeTruthy()
      expect(getByTestId('rosary-header-subtitle').textContent).toContain(
        'joyful3',
      )
      expect(activeDot(getByTestId, 3)).toBe('active')
    })

    it('leaving the cross shows the decade fish, then the next Our Father', () => {
      vi.useFakeTimers()
      const {getByTestId, getByText, queryByTestId} = renderLive(
        MysteryTypes.Joyful3,
        CROSS_BEAD,
      )
      fireEvent.click(getByText(/prayer\.next/))
      expect(getByTestId('fish-celebration')).toBeTruthy()
      expect(getByTestId('fish-text').textContent).toBe('prayer.fish.decade')
      act(() => {
        vi.advanceTimersByTime(DECADE_FISH_MS)
      })
      expect(queryByTestId('fish-celebration')).toBeNull()
      expect(mocks.intention.currentMystery).toBe(MysteryTypes.Joyful4)
      expect(getByTestId('bead-0').getAttribute('data-state')).toBe('active')
      expect(activeDot(getByTestId, 4)).toBe('active')
    })

    it("leaving the cross of a part's last mystery shows the part fish", () => {
      vi.useFakeTimers()
      const {getByTestId, getByText, queryByTestId} = renderLive(
        MysteryTypes.Joyful5,
        CROSS_BEAD,
      )
      fireEvent.click(getByText(/prayer\.next/))
      expect(getByTestId('fish-text').textContent).toBe(
        'prayer.fish.partDone.joyful',
      )
      // The part fish waits for a tap
      act(() => {
        vi.advanceTimersByTime(DECADE_FISH_MS * 3)
      })
      expect(getByTestId('fish-celebration')).toBeTruthy()
      fireEvent.click(getByTestId('fish-celebration'))
      expect(queryByTestId('fish-celebration')).toBeNull()
      expect(mocks.intention.currentMystery).toBe(MysteryTypes.Luminous1)
      expect(getByTestId('bead-0').getAttribute('data-state')).toBe('active')
    })

    it('completing the rosary shows the rosary fish over the complete screen', () => {
      const {getByTestId, getByText, queryByTestId} = renderLive(
        MysteryTypes.Glorious5,
        CROSS_BEAD,
      )
      fireEvent.click(getByText(/prayer\.next/))
      expect(mocks.intention.currentMystery).toBe(MysteryTypes.Complete)
      expect(getByTestId('fish-text').textContent).toBe('prayer.fish.rosary')
      // The complete screen is already underneath
      expect(getByTestId('pray-reload-button')).toBeTruthy()
      fireEvent.click(getByTestId('fish-celebration'))
      expect(queryByTestId('fish-celebration')).toBeNull()
      expect(getByText('prayer.rosaryCompleteTitle')).toBeTruthy()
    })

    it('the input that closes a fish does not advance a bead', () => {
      const {getByTestId, getByText, queryByTestId} = renderLive(
        MysteryTypes.Joyful5,
        CROSS_BEAD,
      )
      const vibrate = vi.fn(() => true)
      Object.defineProperty(navigator, 'vibrate', {
        configurable: true,
        writable: true,
        value: vibrate,
      })
      try {
        // Each advance key closes the fish: no advance, no pulse
        for (const key of ['ArrowRight', 'Enter', ' ', 'PageDown']) {
          Object.assign(mocks.intention, {
            currentMystery: MysteryTypes.Joyful5,
            currentBead: CROSS_BEAD,
          })
          fireEvent.click(getByText(/prayer\.next/))
          expect(getByTestId('fish-celebration')).toBeTruthy()
          mocks.prayNext.mockClear()
          vibrate.mockClear()
          fireEvent.keyDown(document.body, {key})
          expect(queryByTestId('fish-celebration')).toBeNull()
          expect(mocks.prayNext).not.toHaveBeenCalled()
          expect(vibrate).not.toHaveBeenCalled()
          expect(mocks.intention.currentBead).toBe(0)
        }

        // Once closed, the next key advances again
        fireEvent.keyDown(document.body, {key: 'ArrowRight'})
        expect(mocks.intention.currentBead).toBe(1)

        // Tap closes the fish: no advance
        Object.assign(mocks.intention, {
          currentMystery: MysteryTypes.Luminous2,
          currentBead: CROSS_BEAD,
        })
        fireEvent.click(getByText(/prayer\.next/))
        expect(getByTestId('fish-celebration')).toBeTruthy()
        mocks.prayNext.mockClear()
        fireEvent.click(getByTestId('fish-celebration'))
        expect(queryByTestId('fish-celebration')).toBeNull()
        expect(mocks.prayNext).not.toHaveBeenCalled()
        expect(mocks.intention.currentBead).toBe(0)
      } finally {
        delete (navigator as {vibrate?: unknown}).vibrate
      }
    })
  })
})
