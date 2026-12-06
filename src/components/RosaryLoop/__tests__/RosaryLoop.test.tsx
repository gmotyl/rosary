import {describe, it, expect, vi} from 'vitest'
import {render, fireEvent, within, act} from '@testing-library/react'

import i18n from 'src/i18n'
import {MysteryTypes} from 'src/consts/MysteryTypes'
import {CROSS_BEAD, LAST_HAIL_MARY} from 'src/consts/beads'
import {RosaryLoop} from '../RosaryLoop'

// The closing captions are asserted in Polish, so use the real i18n instance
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

const SLOT_ANGLE = (2 * Math.PI) / 13

// Current ring rotation in radians, read from the rotator's transform
const rotationOf = (el: HTMLElement): number => {
  const match = /rotate\((-?[\d.e-]+)rad\)/.exec(getComputedStyle(el).transform)
  expect(match).not.toBeNull()
  return Number(match![1])
}

const baseProps = {
  imageSrc: '/img/1.jpg',
  currentMystery: MysteryTypes.Joyful1,
  onAdvance: vi.fn(),
  onRetreat: vi.fn(),
}

// jsdom's PointerEvent drops clientX/clientY, so dispatch a MouseEvent under the
// pointer event type (React's onPointerDown/onPointerUp still receive it) and
// assert it really carries its coordinates so the swipe tests cannot pass vacuously.
const pointer = (
  el: Element,
  type: 'pointerdown' | 'pointerup',
  clientX: number,
  clientY: number,
  isPrimary = true,
) => {
  const event = new MouseEvent(type, {
    clientX,
    clientY,
    bubbles: true,
    cancelable: true,
  })
  // MouseEvent has no isPrimary; browsers set it on every pointer event
  Object.defineProperty(event, 'isPrimary', {value: isPrimary})
  expect(event.clientX).toBe(clientX)
  expect(event.clientY).toBe(clientY)
  fireEvent(el, event)
}

const drag = (start: Element, end: Element, dx: number, dy: number) => {
  pointer(start, 'pointerdown', 200, 100)
  pointer(end, 'pointerup', 200 + dx, 100 + dy)
}

describe('RosaryLoop', () => {
  it('renders 11 beads (1 OF + 10 HM)', () => {
    const {getAllByTestId} = render(
      <RosaryLoop {...baseProps} currentBead={0} />,
    )
    expect(getAllByTestId(/^bead-\d+$/)).toHaveLength(11)
  })

  it('marks the OF bead (index 0) as active when currentBead = 0', () => {
    const {getByTestId} = render(<RosaryLoop {...baseProps} currentBead={0} />)
    expect(getByTestId('bead-0')).toHaveAttribute('data-state', 'active')
    expect(getByTestId('bead-0')).toHaveAttribute('data-bead-kind', 'of')
  })

  it('marks past/active/future correctly when currentBead = 4', () => {
    const {getByTestId} = render(<RosaryLoop {...baseProps} currentBead={4} />)
    expect(getByTestId('bead-0')).toHaveAttribute('data-state', 'past')
    expect(getByTestId('bead-3')).toHaveAttribute('data-state', 'past')
    expect(getByTestId('bead-4')).toHaveAttribute('data-state', 'active')
    expect(getByTestId('bead-5')).toHaveAttribute('data-state', 'future')
    expect(getByTestId('bead-10')).toHaveAttribute('data-state', 'future')
  })

  it('clicking the next-adjacent bead calls onAdvance', () => {
    const onAdvance = vi.fn()
    const {getByTestId} = render(
      <RosaryLoop {...baseProps} onAdvance={onAdvance} currentBead={3} />,
    )
    fireEvent.click(getByTestId('bead-4').querySelector('button')!)
    expect(onAdvance).toHaveBeenCalledTimes(1)
  })

  it('clicking the previous-adjacent bead calls onRetreat', () => {
    const onRetreat = vi.fn()
    const {getByTestId} = render(
      <RosaryLoop {...baseProps} onRetreat={onRetreat} currentBead={3} />,
    )
    fireEvent.click(getByTestId('bead-2').querySelector('button')!)
    expect(onRetreat).toHaveBeenCalledTimes(1)
  })

  it('non-adjacent beads are not clickable', () => {
    const onAdvance = vi.fn()
    const onRetreat = vi.fn()
    const {getByTestId} = render(
      <RosaryLoop
        {...baseProps}
        onAdvance={onAdvance}
        onRetreat={onRetreat}
        currentBead={3}
      />,
    )
    fireEvent.click(getByTestId('bead-7').querySelector('button')!)
    fireEvent.click(getByTestId('bead-0').querySelector('button')!)
    expect(onAdvance).not.toHaveBeenCalled()
    expect(onRetreat).not.toHaveBeenCalled()
  })

  it('clicking the active bead is a no-op', () => {
    const onAdvance = vi.fn()
    const onRetreat = vi.fn()
    const {getByTestId} = render(
      <RosaryLoop
        {...baseProps}
        onAdvance={onAdvance}
        onRetreat={onRetreat}
        currentBead={5}
      />,
    )
    fireEvent.click(getByTestId('bead-5').querySelector('button')!)
    expect(onAdvance).not.toHaveBeenCalled()
    expect(onRetreat).not.toHaveBeenCalled()
  })

  it('clicking the central image calls onAdvance', () => {
    const onAdvance = vi.fn()
    const {getByTestId} = render(
      <RosaryLoop {...baseProps} onAdvance={onAdvance} currentBead={2} />,
    )
    fireEvent.click(getByTestId('rosary-image'))
    expect(onAdvance).toHaveBeenCalledTimes(1)
  })

  it('at currentBead = 0 only bead-1 is the next-clickable (no prev)', () => {
    const onAdvance = vi.fn()
    const onRetreat = vi.fn()
    const {getByTestId} = render(
      <RosaryLoop
        {...baseProps}
        onAdvance={onAdvance}
        onRetreat={onRetreat}
        currentBead={0}
      />,
    )
    fireEvent.click(getByTestId('bead-1').querySelector('button')!)
    expect(onAdvance).toHaveBeenCalledTimes(1)
    expect(onRetreat).not.toHaveBeenCalled()
  })

  it('at currentBead = 10 only bead-9 is the prev-clickable (no next within decade)', () => {
    const onAdvance = vi.fn()
    const onRetreat = vi.fn()
    const {getByTestId} = render(
      <RosaryLoop
        {...baseProps}
        onAdvance={onAdvance}
        onRetreat={onRetreat}
        currentBead={10}
      />,
    )
    fireEvent.click(getByTestId('bead-9').querySelector('button')!)
    expect(onRetreat).toHaveBeenCalledTimes(1)
    expect(onAdvance).not.toHaveBeenCalled()
  })

  it('swipe in any direction advances', () => {
    const onAdvance = vi.fn()
    const onRetreat = vi.fn()
    const {getByTestId} = render(
      <RosaryLoop
        {...baseProps}
        onAdvance={onAdvance}
        onRetreat={onRetreat}
        currentBead={2}
      />,
    )
    const stage = getByTestId('rosary-loop')
    const image = getByTestId('rosary-image')
    const directions: Array<[string, number, number]> = [
      ['left', -80, 10],
      ['right', 80, 0],
      ['up', 0, -80],
      ['down', 0, 80],
      ['diagonal', 40, 40],
    ]
    directions.forEach(([, dx, dy], i) => {
      drag(stage, stage, dx, dy)
      expect(onAdvance).toHaveBeenCalledTimes(2 * i + 1)
      // A trailing pointer click is suppressed, so each gesture advances once.
      drag(image, image, dx, dy)
      fireEvent.click(image, {detail: 1})
      expect(onAdvance).toHaveBeenCalledTimes(2 * i + 2)
    })
    expect(onRetreat).not.toHaveBeenCalled()
  })

  it('short drags do not advance', () => {
    const onAdvance = vi.fn()
    const {getByTestId} = render(
      <RosaryLoop {...baseProps} onAdvance={onAdvance} currentBead={2} />,
    )
    const stage = getByTestId('rosary-loop')
    drag(stage, stage, -30, 0)
    drag(stage, stage, 0, 40)
    drag(stage, stage, 30, -30)
    expect(onAdvance).not.toHaveBeenCalled()
  })

  it('swipe ending on a bead advances once', () => {
    const onAdvance = vi.fn()
    const {getByTestId} = render(
      <RosaryLoop {...baseProps} onAdvance={onAdvance} currentBead={2} />,
    )
    const stage = getByTestId('rosary-loop')
    const nextBead = getByTestId('bead-3').querySelector('button')!
    // detail: 1 marks a pointer-generated click, as browsers report it
    drag(stage, nextBead, -80, 10)
    fireEvent.click(nextBead, {detail: 1})
    expect(onAdvance).toHaveBeenCalledTimes(1)

    const image = getByTestId('rosary-image')
    drag(image, image, -80, 10)
    fireEvent.click(image, {detail: 1})
    expect(onAdvance).toHaveBeenCalledTimes(2)
  })

  it('tap on next bead still advances once', () => {
    const onAdvance = vi.fn()
    const {getByTestId} = render(
      <RosaryLoop {...baseProps} onAdvance={onAdvance} currentBead={2} />,
    )
    const stage = getByTestId('rosary-loop')
    const nextBead = getByTestId('bead-3').querySelector('button')!
    // A swipe with no trailing click must not swallow a later tap.
    drag(stage, stage, -80, 0)
    expect(onAdvance).toHaveBeenCalledTimes(1)
    drag(nextBead, nextBead, 0, 0)
    fireEvent.click(nextBead, {detail: 1})
    expect(onAdvance).toHaveBeenCalledTimes(2)
  })

  it('swipe disabled does nothing', () => {
    const onAdvance = vi.fn()
    const {getByTestId} = render(
      <RosaryLoop
        {...baseProps}
        onAdvance={onAdvance}
        currentBead={2}
        swipeEnabled={false}
      />,
    )
    const stage = getByTestId('rosary-loop')
    drag(stage, stage, -80, 10)
    expect(onAdvance).not.toHaveBeenCalled()
  })

  it('a second finger does not disturb the swipe', () => {
    const onAdvance = vi.fn()
    const {getByTestId} = render(
      <RosaryLoop {...baseProps} onAdvance={onAdvance} currentBead={2} />,
    )
    const stage = getByTestId('rosary-loop')
    pointer(stage, 'pointerdown', 200, 100)
    // Secondary pointer must neither overwrite the start point nor end the gesture
    pointer(stage, 'pointerdown', 120, 100, false)
    pointer(stage, 'pointerup', 120, 100, false)
    expect(onAdvance).not.toHaveBeenCalled()
    pointer(stage, 'pointerup', 120, 100)
    expect(onAdvance).toHaveBeenCalledTimes(1)
  })

  it('moved drags below the swipe threshold do not click through', () => {
    const onAdvance = vi.fn()
    const {getByTestId} = render(
      <RosaryLoop {...baseProps} onAdvance={onAdvance} currentBead={2} />,
    )
    const image = getByTestId('rosary-image')
    // detail: 1 marks a pointer-generated click, as browsers report it
    drag(image, image, -30, 0) // leftward
    fireEvent.click(image, {detail: 1})
    drag(image, image, 0, 40) // vertical
    fireEvent.click(image, {detail: 1})
    drag(image, image, 25, -25) // diagonal
    fireEvent.click(image, {detail: 1})
    expect(onAdvance).not.toHaveBeenCalled()
  })

  it('keyboard click after a swipe with no trailing click still advances', () => {
    const onAdvance = vi.fn()
    const {getByTestId} = render(
      <RosaryLoop {...baseProps} onAdvance={onAdvance} currentBead={2} />,
    )
    const stage = getByTestId('rosary-loop')
    const nextBead = getByTestId('bead-3').querySelector('button')!
    // Touch swipe: no click follows, so suppression is left armed.
    drag(stage, stage, -80, 0)
    expect(onAdvance).toHaveBeenCalledTimes(1)
    // Enter/Space on a focused bead: a click with detail 0 and no pointerdown.
    fireEvent.click(nextBead, {detail: 0})
    expect(onAdvance).toHaveBeenCalledTimes(2)
  })

  it('a tap with tiny jitter still clicks', () => {
    const onAdvance = vi.fn()
    const {getByTestId} = render(
      <RosaryLoop {...baseProps} onAdvance={onAdvance} currentBead={2} />,
    )
    const image = getByTestId('rosary-image')
    drag(image, image, 3, -3)
    fireEvent.click(image, {detail: 1})
    expect(onAdvance).toHaveBeenCalledTimes(1)
  })

  it('mouse swipe released outside the stage still advances', () => {
    const onAdvance = vi.fn()
    const {getByTestId} = render(
      <RosaryLoop {...baseProps} onAdvance={onAdvance} currentBead={2} />,
    )
    const stage = getByTestId('rosary-loop')
    // Mouse has no implicit pointer capture, so the release lands outside.
    pointer(stage, 'pointerdown', 200, 100)
    pointer(document.body, 'pointerup', 100, 100)
    expect(onAdvance).toHaveBeenCalledTimes(1)
    // The gesture is over: another stray release must not advance again.
    pointer(document.body, 'pointerup', 100, 100)
    expect(onAdvance).toHaveBeenCalledTimes(1)
  })

  it('removes window gesture listeners on completion and unmount', () => {
    const add = vi.spyOn(window, 'addEventListener')
    const remove = vi.spyOn(window, 'removeEventListener')
    const {getByTestId, unmount} = render(
      <RosaryLoop {...baseProps} currentBead={2} />,
    )
    const stage = getByTestId('rosary-loop')
    const added = () =>
      add.mock.calls.filter(([t]) => t === 'pointerup' || t === 'pointercancel')
    const removed = () =>
      remove.mock.calls.filter(
        ([t]) => t === 'pointerup' || t === 'pointercancel',
      )

    pointer(stage, 'pointerdown', 200, 100)
    expect(added()).toHaveLength(2)
    pointer(stage, 'pointerup', 200, 100)
    expect(removed()).toHaveLength(2)
    expect(removed().map(([, fn]) => fn)).toEqual(added().map(([, fn]) => fn))

    pointer(stage, 'pointerdown', 200, 100)
    expect(added()).toHaveLength(4)
    unmount()
    expect(removed()).toHaveLength(4)
    expect(removed().map(([, fn]) => fn)).toEqual(added().map(([, fn]) => fn))
    add.mockRestore()
    remove.mockRestore()
  })

  it('native image drag is prevented on the stage', () => {
    const {getByTestId} = render(<RosaryLoop {...baseProps} currentBead={2} />)
    // A native HTML5 drag would end the pointer gesture with pointercancel
    const notPrevented = fireEvent.dragStart(getByTestId('rosary-image'))
    expect(notPrevented).toBe(false)
  })

  it('stage captures touch gestures', () => {
    const {getByTestId} = render(<RosaryLoop {...baseProps} currentBead={2} />)
    // jsdom's CSS parser ignores touch-action, so read the inline style property.
    expect((getByTestId('rosary-loop') as HTMLElement).style.touchAction).toBe(
      'none',
    )
  })
})

describe('RosaryLoop cross step', () => {
  const originalMatchMedia = window.matchMedia

  beforeAll(async () => {
    await i18n.changeLanguage('pl')
  })

  beforeEach(() => {
    mockMatchMedia(false)
  })

  afterEach(() => {
    window.matchMedia = originalMatchMedia
  })

  it('cross step dims the ring and fills all ten Hail Marys', () => {
    const {getByTestId} = render(
      <RosaryLoop {...baseProps} currentBead={CROSS_BEAD} />,
    )
    expect(getByTestId('bead-rotator')).toHaveStyle({opacity: '0.28'})
    for (let bead = 1; bead <= LAST_HAIL_MARY; bead++) {
      expect(getByTestId(`bead-${bead}`)).toHaveAttribute('data-state', 'past')
    }
    // The Our Father belongs to the next decade: it stays empty
    expect(getByTestId('bead-0')).toHaveAttribute('data-state', 'future')
    // No bead pulses: the cross itself is the active step
    expect(
      getByTestId('bead-rotator').querySelector('[data-state="active"]'),
    ).toBeNull()

    // Outside the cross the ring is not dimmed
    const other = render(<RosaryLoop {...baseProps} currentBead={4} />)
    expect(within(other.container).getByTestId('bead-rotator')).not.toHaveStyle(
      {
        opacity: '0.28',
      },
    )
  })

  it('cross step shows the veil with both closing prayers', () => {
    const {getByTestId, queryByTestId, rerender} = render(
      <RosaryLoop {...baseProps} currentBead={LAST_HAIL_MARY} />,
    )
    expect(queryByTestId('closing-veil')).toBeNull()
    expect(getByTestId('rosary-picture')).not.toHaveStyle({
      filter: 'saturate(.4) brightness(.55)',
    })

    rerender(<RosaryLoop {...baseProps} currentBead={CROSS_BEAD} />)
    const image = getByTestId('rosary-image')
    const veil = within(image).getByTestId('closing-veil')
    // The painting is darkened under a parchment veil
    expect(getByTestId('rosary-picture')).toHaveStyle({
      filter: 'saturate(.4) brightness(.55)',
    })
    expect(veil).toHaveStyle({backgroundColor: 'rgba(251, 248, 242, 0.88)'})
    expect(within(veil).getByTestId('closing-cross')).toBeInTheDocument()
    const glory = within(veil).getByText('Chwała Ojcu')
    const fatima = within(veil).getByText('O mój Jezu')
    for (const caption of [glory, fatima]) {
      expect(getComputedStyle(caption).fontFamily).toMatch(/Georgia/)
    }
    // Cross first, then Glory Be, then O my Jesus
    expect(
      within(veil).getByTestId('closing-cross').compareDocumentPosition(glory) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    expect(
      glory.compareDocumentPosition(fatima) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
  })

  it('cross step shows the continue hint', () => {
    const {getByTestId, rerender} = render(
      <RosaryLoop {...baseProps} currentBead={LAST_HAIL_MARY} />,
    )
    // Off the cross the hint only holds its space: hidden from sight and AT
    expect(getByTestId('closing-hint')).not.toBeVisible()
    expect(getByTestId('closing-hint')).toHaveAttribute('aria-hidden', 'true')

    rerender(<RosaryLoop {...baseProps} currentBead={CROSS_BEAD} />)
    const hint = getByTestId('closing-hint')
    expect(hint).toBeVisible()
    expect(hint).not.toHaveAttribute('aria-hidden')
    expect(hint).toHaveTextContent('Dotknij, aby kontynuować')
    // Below the stage, not on top of it
    const stage = getByTestId('rosary-loop')
    expect(stage).not.toContainElement(hint)
    expect(
      stage.compareDocumentPosition(hint) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
  })

  it('the continue hint keeps its space off the cross', () => {
    // Rendered at every bead, so nothing below the stage shifts at the cross
    const {getByTestId, rerender} = render(
      <RosaryLoop {...baseProps} currentBead={0} />,
    )
    const offCross = getByTestId('closing-hint')
    expect(offCross).toHaveStyle({visibility: 'hidden'})
    expect(offCross).toHaveAttribute('aria-hidden', 'true')
    // Same text in place, so the reserved line has the hint's height
    expect(offCross.textContent).toBe('Dotknij, aby kontynuować')

    rerender(<RosaryLoop {...baseProps} currentBead={CROSS_BEAD} />)
    const onCross = getByTestId('closing-hint')
    expect(onCross).toBe(offCross)
    expect(onCross).toHaveStyle({visibility: 'visible'})
  })

  it('entering and leaving the cross within a mystery does not rotate', () => {
    const {getByTestId, rerender} = render(
      <RosaryLoop {...baseProps} currentBead={LAST_HAIL_MARY} />,
    )
    const rotator = getByTestId('bead-rotator')
    const atTen = rotationOf(rotator)

    rerender(<RosaryLoop {...baseProps} currentBead={CROSS_BEAD} />)
    expect(rotationOf(rotator)).toBeCloseTo(atTen)
    rerender(<RosaryLoop {...baseProps} currentBead={LAST_HAIL_MARY} />)
    expect(rotationOf(rotator)).toBeCloseTo(atTen)

    // Opening the screen on the cross keeps the Hail Mary 10 rotation too
    const reopened = render(
      <RosaryLoop {...baseProps} currentBead={CROSS_BEAD} />,
    )
    expect(
      rotationOf(within(reopened.container).getByTestId('bead-rotator')),
    ).toBeCloseTo(atTen)
  })

  it('leaving the cross to the next mystery turns two slots', () => {
    const {getByTestId, rerender} = render(
      <RosaryLoop {...baseProps} currentBead={CROSS_BEAD} />,
    )
    const rotator = getByTestId('bead-rotator')
    const atCross = rotationOf(rotator)

    rerender(
      <RosaryLoop
        {...baseProps}
        currentMystery={MysteryTypes.Joyful2}
        currentBead={0}
      />,
    )
    // Forward through the gap, animated rather than snapped
    expect(rotationOf(rotator)).toBeCloseTo(atCross - 2 * SLOT_ANGLE)
    expect(getComputedStyle(rotator).transition).not.toBe('none')
  })

  it('cross veil has no fade under reduced motion', () => {
    const animated = render(
      <RosaryLoop {...baseProps} currentBead={CROSS_BEAD} />,
    )
    const fadingVeil = animated.getByTestId('closing-veil')
    expect(fadingVeil).toHaveAttribute('data-animated', 'true')
    expect(getComputedStyle(fadingVeil).animation).not.toBe('')
    expect(
      getComputedStyle(animated.getByTestId('bead-rotator')).transition,
    ).toMatch(/opacity/)
    animated.unmount()

    mockMatchMedia(true)
    const {getByTestId} = render(
      <RosaryLoop {...baseProps} currentBead={CROSS_BEAD} />,
    )
    const veil = getByTestId('closing-veil')
    expect(veil).toHaveAttribute('data-animated', 'false')
    expect(getComputedStyle(veil).animation).toBe('')
    // The ring dims at once too
    expect(
      getComputedStyle(getByTestId('bead-rotator')).transition,
    ).not.toMatch(/opacity/)
  })

  it('tapping the cross advances and the previous bead retreats', () => {
    const onAdvance = vi.fn()
    const onRetreat = vi.fn()
    const {getByTestId} = render(
      <RosaryLoop
        {...baseProps}
        onAdvance={onAdvance}
        onRetreat={onRetreat}
        currentBead={CROSS_BEAD}
      />,
    )
    fireEvent.click(getByTestId('closing-veil'))
    expect(onAdvance).toHaveBeenCalledTimes(1)
    expect(onRetreat).not.toHaveBeenCalled()

    // Back to Hail Mary 10 is the previous bead, as from any other bead
    fireEvent.click(getByTestId('bead-10').querySelector('button')!)
    expect(onRetreat).toHaveBeenCalledTimes(1)
    expect(onAdvance).toHaveBeenCalledTimes(1)

    // There is no bead after the cross: the Our Father is not clickable
    fireEvent.click(getByTestId('bead-0').querySelector('button')!)
    expect(onAdvance).toHaveBeenCalledTimes(1)
  })
})

describe('RosaryLoop ring transitions after a jump', () => {
  // Hold animation frames so a bead change can land before the restore frame
  let frames: Map<number, FrameRequestCallback>
  let nextId: number

  beforeEach(() => {
    frames = new Map()
    nextId = 1
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      const id = nextId++
      frames.set(id, cb)
      return id
    })
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation((id) => {
      frames.delete(id)
    })
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  const flushFrames = () =>
    act(() => {
      const pending = [...frames.values()]
      frames.clear()
      pending.forEach((cb) => cb(0))
    })

  it('keeps ring transitions when the cross is tapped before the next frame after a jump', () => {
    const {getByTestId, rerender} = render(
      <RosaryLoop {...baseProps} currentBead={0} />,
    )
    const rotator = getByTestId('bead-rotator')

    // Non-adjacent jump: snaps with transitions off until the next frame
    rerender(
      <RosaryLoop
        {...baseProps}
        currentMystery={MysteryTypes.Joyful3}
        currentBead={LAST_HAIL_MARY}
      />,
    )
    expect(getComputedStyle(rotator).transition).toBe('none')

    // Same-slot step lands before that frame fires
    rerender(
      <RosaryLoop
        {...baseProps}
        currentMystery={MysteryTypes.Joyful3}
        currentBead={CROSS_BEAD}
      />,
    )
    flushFrames()
    expect(getComputedStyle(rotator).transition).not.toBe('none')
  })

  it('keeps ring transitions when an adjacent bead is tapped before the next frame after a jump', () => {
    const {getByTestId, rerender} = render(
      <RosaryLoop {...baseProps} currentBead={0} />,
    )
    const rotator = getByTestId('bead-rotator')

    rerender(<RosaryLoop {...baseProps} currentBead={5} />)
    expect(getComputedStyle(rotator).transition).toBe('none')
    rerender(<RosaryLoop {...baseProps} currentBead={6} />)
    flushFrames()
    expect(getComputedStyle(rotator).transition).not.toBe('none')
  })
})
