import {act, fireEvent, render, screen} from '@testing-library/react'
import {vi} from 'vitest'
import '@testing-library/jest-dom'

import i18n from 'src/i18n'
import {StylesProvider} from 'src/app/StylesProvider'
import {MysteryGroup} from 'src/utils/rosaryGroups'
import {FishCelebration} from '..'
import {CELEBRATION_MS, DECADE_FISH_MS} from '../FishCelebration'

// Celebration strings are asserted in Polish, so use the real i18n instance
vi.unmock('react-i18next')

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)'

const mockMatchMedia = (reduced: boolean) => {
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: reduced && query === REDUCED_MOTION,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }))
}

const renderCelebration = (onClose = vi.fn()) => {
  render(
    <StylesProvider>
      <FishCelebration
        open
        prayed={23}
        daysInMonth={31}
        monthLabel="w październiku"
        onClose={onClose}
      />
    </StylesProvider>,
  )
  return onClose
}

type KindProps =
  | {kind: 'decade' | 'rosary'}
  | {kind: 'part'; part: MysteryGroup}

const renderKind = (props: KindProps, onClose = vi.fn()) => {
  const view = render(
    <StylesProvider>
      <FishCelebration open {...props} onClose={onClose} />
    </StylesProvider>,
  )
  return {onClose, ...view}
}

// The fish text sits in one serif element with a line break in it
const expectSerifText = (text: string) => {
  const el = screen.getByTestId('fish-text')
  expect(el.textContent).toBe(text)
  expect(getComputedStyle(el).fontFamily).toMatch(/Georgia/)
  expect(getComputedStyle(el).whiteSpace).toBe('pre-line')
}

describe('FishCelebration', () => {
  const originalMatchMedia = window.matchMedia

  beforeAll(async () => {
    await i18n.changeLanguage('pl')
  })

  beforeEach(() => {
    mockMatchMedia(false)
  })

  afterEach(() => {
    vi.useRealTimers()
    window.matchMedia = originalMatchMedia
  })

  it('shows fish, praise text and month counter', () => {
    renderCelebration()

    const overlay = screen.getByTestId('fish-celebration')
    expect(overlay.querySelector('svg')).toBeInTheDocument()
    expect(
      screen.getByText('Chwała Panu! Dziesiątka odmówiona.'),
    ).toBeInTheDocument()
    expect(screen.getByText('23 z 31 dni w październiku')).toBeInTheDocument()
    // Slide-in and pulses are on when motion is allowed
    expect(screen.getByTestId('fish-celebration-fish')).toHaveAttribute(
      'data-animated',
      'true',
    )
  })

  it('tap closes immediately', () => {
    vi.useFakeTimers()
    const onClose = renderCelebration()

    fireEvent.click(screen.getByTestId('fish-celebration'))
    expect(onClose).toHaveBeenCalledTimes(1)

    // The pending auto-hide must not fire a second close
    act(() => {
      vi.advanceTimersByTime(10000)
    })
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('key press closes immediately', () => {
    const onClose = renderCelebration()

    fireEvent.keyDown(window, {key: 'Enter'})
    expect(onClose).toHaveBeenCalledTimes(1)

    fireEvent.keyDown(window, {key: ' '})
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('auto-hides after about 5 seconds', () => {
    vi.useFakeTimers()
    const onClose = renderCelebration()

    act(() => {
      vi.advanceTimersByTime(4000)
    })
    expect(onClose).not.toHaveBeenCalled()

    act(() => {
      vi.advanceTimersByTime(1000)
    })
    expect(onClose).toHaveBeenCalledTimes(1)

    // A tap during or after the fade does not close twice
    fireEvent.click(screen.getByTestId('fish-celebration'))
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('no slide or pulse under reduced motion', () => {
    mockMatchMedia(true)
    renderCelebration()

    const fish = screen.getByTestId('fish-celebration-fish')
    expect(fish).toHaveAttribute('data-animated', 'false')
    expect(fish.style.animation).toBe('')
    expect(getComputedStyle(fish).animationName || 'none').toMatch(/^(none|)$/)
  })

  it('a dismissing key never reaches the page behind and focus moves in', () => {
    const onClose = vi.fn()
    const behindKey = vi.fn()
    const behindClick = vi.fn()
    const windowKey = vi.fn()
    window.addEventListener('keydown', windowKey)
    const ui = (open: boolean) => (
      <StylesProvider>
        <button onKeyDown={behindKey} onClick={behindClick}>
          behind
        </button>
        <FishCelebration
          open={open}
          prayed={23}
          daysInMonth={31}
          monthLabel="w październiku"
          onClose={onClose}
        />
      </StylesProvider>
    )
    const {rerender} = render(ui(false))
    const behind = screen.getByRole('button', {name: 'behind'})
    behind.focus()

    rerender(ui(true))
    // Focus left the control behind, so Enter cannot activate it
    expect(screen.getByTestId('fish-celebration')).toHaveFocus()

    // Even a key aimed at the control behind is consumed by the overlay
    const notPrevented = fireEvent.keyDown(behind, {key: 'Enter'})
    expect(notPrevented).toBe(false)
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(behindKey).not.toHaveBeenCalled()
    expect(windowKey).not.toHaveBeenCalled()
    expect(behindClick).not.toHaveBeenCalled()

    // Closing hands focus back to where it was
    rerender(ui(false))
    expect(behind).toHaveFocus()
    window.removeEventListener('keydown', windowKey)
  })

  it('decade fish shows its text and closes after 2.6 s', () => {
    expect(DECADE_FISH_MS).toBe(2600)
    vi.useFakeTimers()
    const {onClose} = renderKind({kind: 'decade'})

    // Full-screen parchment overlay
    const overlay = screen.getByTestId('fish-celebration')
    expect(overlay).toHaveStyle({position: 'fixed', inset: '0'})
    expect(getComputedStyle(overlay).backgroundColor).toMatch(
      /^rgba\(.*0\.94\)$/,
    )
    // The filled fish swims in
    const fish = screen.getByTestId('fish-celebration-fish')
    expect(fish.querySelector('svg')).toHaveAttribute('data-filled', 'true')
    expect(fish).toHaveAttribute('data-motion', 'swim')
    expect(getComputedStyle(fish).animation).toMatch(/2600ms/)
    expectSerifText('Odmówione\nChwała Panu!')
    // No month counter and no part hint on a decade fish
    expect(screen.queryByText(/dni w/)).toBeNull()
    expect(screen.queryByTestId('fish-next')).toBeNull()

    act(() => {
      vi.advanceTimersByTime(DECADE_FISH_MS - 1)
    })
    expect(onClose).not.toHaveBeenCalled()
    act(() => {
      vi.advanceTimersByTime(1)
    })
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('decade fish closes at once on a tap or key', () => {
    vi.useFakeTimers()
    const tapped = renderKind({kind: 'decade'})
    fireEvent.click(screen.getByTestId('fish-celebration'))
    expect(tapped.onClose).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByTestId('fish-celebration'))
    fireEvent.keyDown(window, {key: 'Enter'})
    act(() => {
      vi.advanceTimersByTime(10000)
    })
    expect(tapped.onClose).toHaveBeenCalledTimes(1)
    tapped.unmount()

    const keyed = renderKind({kind: 'decade'})
    fireEvent.keyDown(window, {key: ' '})
    expect(keyed.onClose).toHaveBeenCalledTimes(1)
    act(() => {
      vi.advanceTimersByTime(10000)
    })
    expect(keyed.onClose).toHaveBeenCalledTimes(1)
  })

  it('decade fish does not close after unmount', () => {
    vi.useFakeTimers()
    const unmounted = renderKind({kind: 'decade'})
    act(() => {
      vi.advanceTimersByTime(DECADE_FISH_MS - 100)
    })
    unmounted.unmount()
    act(() => {
      vi.advanceTimersByTime(DECADE_FISH_MS)
    })
    expect(unmounted.onClose).not.toHaveBeenCalled()

    // Closed by the parent (open=false) before the timer: no late close
    const onClose = vi.fn()
    const ui = (open: boolean) => (
      <StylesProvider>
        <FishCelebration open={open} kind="decade" onClose={onClose} />
      </StylesProvider>
    )
    const {rerender} = render(ui(true))
    act(() => {
      vi.advanceTimersByTime(DECADE_FISH_MS - 100)
    })
    rerender(ui(false))
    act(() => {
      vi.advanceTimersByTime(DECADE_FISH_MS)
    })
    expect(onClose).not.toHaveBeenCalled()
  })

  it('part fish names the finished part and the next one', () => {
    const cases: [MysteryGroup, string, string][] = [
      [
        MysteryGroup.Joyful,
        'Część radosna ukończona\nChwała Panu!',
        'Dotknij, aby przejść do części światła',
      ],
      [
        MysteryGroup.Luminous,
        'Część światła ukończona\nChwała Panu!',
        'Dotknij, aby przejść do części bolesnej',
      ],
      [
        MysteryGroup.Sorrowful,
        'Część bolesna ukończona\nChwała Panu!',
        'Dotknij, aby przejść do części chwalebnej',
      ],
    ]
    for (const [part, done, next] of cases) {
      const view = renderKind({kind: 'part', part})
      expectSerifText(done)
      expect(screen.getByTestId('fish-next')).toHaveTextContent(next)
      // The fish settles in and stays
      expect(screen.getByTestId('fish-celebration-fish')).toHaveAttribute(
        'data-motion',
        'settle',
      )
      view.unmount()
    }

    // Agreed deviation: Glorious 5 always completes the rosary, so there is
    // no Glorious part text; a stray glorious part falls back to the rosary one
    expect(i18n.exists('prayer.fish.partDone.glorious')).toBe(false)
    renderKind({kind: 'part', part: MysteryGroup.Glorious})
    expectSerifText('Różaniec ukończony\nChwała Panu!')
    expect(screen.queryByTestId('fish-next')).toBeNull()
  })

  it('part fish waits for a tap', () => {
    vi.useFakeTimers()
    const {onClose} = renderKind({kind: 'part', part: MysteryGroup.Joyful})
    act(() => {
      vi.advanceTimersByTime(10000)
    })
    expect(onClose).not.toHaveBeenCalled()
    expect(screen.getByTestId('fish-celebration')).toBeInTheDocument()
    // It does not fade away by itself either
    expect(
      getComputedStyle(screen.getByTestId('fish-celebration')).animation,
    ).toBe('')

    fireEvent.click(screen.getByTestId('fish-celebration'))
    expect(onClose).toHaveBeenCalledTimes(1)
    fireEvent.keyDown(window, {key: 'Enter'})
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('rosary fish shows rosary complete and waits for a tap', () => {
    vi.useFakeTimers()
    const {onClose} = renderKind({kind: 'rosary'})
    expectSerifText('Różaniec ukończony\nChwała Panu!')
    expect(screen.queryByTestId('fish-next')).toBeNull()
    expect(screen.getByTestId('fish-celebration-fish')).toHaveAttribute(
      'data-motion',
      'settle',
    )
    act(() => {
      vi.advanceTimersByTime(10000)
    })
    expect(onClose).not.toHaveBeenCalled()
    expect(
      getComputedStyle(screen.getByTestId('fish-celebration')).animation,
    ).toBe('')

    fireEvent.click(screen.getByTestId('fish-celebration'))
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('month fish keeps its counter and 5 s close', () => {
    vi.useFakeTimers()
    const onClose = vi.fn()
    render(
      <StylesProvider>
        <FishCelebration
          open
          kind="month"
          prayed={23}
          daysInMonth={31}
          monthLabel="w październiku"
          onClose={onClose}
        />
      </StylesProvider>,
    )
    expect(CELEBRATION_MS).toBe(5000)
    expect(
      screen.getByText('Chwała Panu! Dziesiątka odmówiona.'),
    ).toBeInTheDocument()
    expect(screen.getByText('23 z 31 dni w październiku')).toBeInTheDocument()
    expect(screen.getByTestId('fish-celebration-fish')).toHaveAttribute(
      'data-motion',
      'swim',
    )
    act(() => {
      vi.advanceTimersByTime(DECADE_FISH_MS)
    })
    expect(onClose).not.toHaveBeenCalled()
    act(() => {
      vi.advanceTimersByTime(CELEBRATION_MS - DECADE_FISH_MS)
    })
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('reduced motion: no swim, decade fish still closes', () => {
    mockMatchMedia(true)
    vi.useFakeTimers()
    const {onClose} = renderKind({kind: 'decade'})

    const fish = screen.getByTestId('fish-celebration-fish')
    expect(fish).toHaveAttribute('data-motion', 'none')
    expect(getComputedStyle(fish).animation).toBe('')
    // No fade of the overlay either: it is there at once and goes at once
    expect(
      getComputedStyle(screen.getByTestId('fish-celebration')).animation,
    ).toBe('')
    // The text does not rise either
    const textBlock = screen.getByTestId('fish-text').parentElement!
    expect(getComputedStyle(textBlock).animation).toBe('')

    act(() => {
      vi.advanceTimersByTime(DECADE_FISH_MS)
    })
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})
