import {vi, describe, it, expect, beforeEach, afterEach} from 'vitest'
import {renderHook, act} from '@testing-library/react-hooks'
import {MysteryTypes} from 'src/consts/MysteryTypes'
import {CROSS_BEAD, LAST_HAIL_MARY} from 'src/consts/beads'
import {
  ALL_DECADES_MASK,
  bitForMystery,
  MysteryGroup,
} from 'src/utils/rosaryGroups'
import {PULSE_PATTERNS} from 'src/tools/haptics'
import {IIntention} from 'src/pages/IntentionPage/Interface'
import {useIntentions} from '../useIntentions'
import {usePrayerNavigation} from '../usePrayerNavigation'

// vi.hoisted runs before imports — keep the factory side-effect free.
const mocks = vi.hoisted(() => ({
  intentionListMock: [] as any[],
  saveLocalStorageMock: vi.fn(),
}))

vi.mock('react-use', () => ({
  useLocalStorage: (_key: string, _defaultValue: any) => [
    mocks.intentionListMock,
    mocks.saveLocalStorageMock,
  ],
}))

const ID = 'nav'

const installVibrate = () => {
  const vibrate = vi.fn(() => true)
  Object.defineProperty(navigator, 'vibrate', {
    configurable: true,
    writable: true,
    value: vibrate,
  })
  return vibrate
}

const removeVibrate = () => {
  // jsdom has no navigator.vibrate; make sure nothing leaks between tests
  delete (navigator as {vibrate?: unknown}).vibrate
}

// Mirrors PrayCard: one useIntentions instance shared with the navigation hook
const renderNavigation = (intention: IIntention) => {
  mocks.intentionListMock.splice(0, mocks.intentionListMock.length, intention)
  return renderHook(() => {
    const intentions = useIntentions()
    const current = intentions.getIntention(ID)
    return {current, ...usePrayerNavigation(current, intentions)}
  })
}

const base: IIntention = {
  id: ID,
  title: 'title',
  description: 'desc',
  currentMystery: MysteryTypes.Joyful1,
}

describe('usePrayerNavigation', () => {
  let vibrate: ReturnType<typeof installVibrate>

  beforeEach(() => {
    window.localStorage.clear()
    mocks.saveLocalStorageMock.mockClear()
    vibrate = installVibrate()
  })

  afterEach(() => {
    removeVibrate()
  })

  // advance() returns the closing result; capture it from inside act()
  const advanceOnce = (result: {current: {advance: () => unknown}}) => {
    let closing: unknown
    act(() => {
      closing = result.current.advance()
    })
    return closing
  }

  it('bead advance pulses bead and shows no fish', () => {
    const {result} = renderNavigation({...base, currentBead: 4})
    const closing = advanceOnce(result)
    expect(result.current.current.currentBead).toBe(5)
    expect(closing).toBeNull()
    expect(vibrate).toHaveBeenCalledTimes(1)
    expect(vibrate).toHaveBeenCalledWith(PULSE_PATTERNS.bead)
  })

  it('entering the cross pulses cross', () => {
    const {result} = renderNavigation({...base, currentBead: LAST_HAIL_MARY})
    const closing = advanceOnce(result)
    expect(result.current.current.currentBead).toBe(CROSS_BEAD)
    expect(result.current.current.currentMystery).toBe(MysteryTypes.Joyful1)
    expect(closing).toBeNull()
    expect(vibrate).toHaveBeenCalledTimes(1)
    expect(vibrate).toHaveBeenCalledWith(PULSE_PATTERNS.cross)
  })

  it('leaving the cross mid-part pulses decade and returns the decade fish', () => {
    const {result} = renderNavigation({
      ...base,
      currentBead: CROSS_BEAD,
      decadesPrayed: 0,
    })
    const closing = advanceOnce(result)
    expect(result.current.current.currentMystery).toBe(MysteryTypes.Joyful2)
    expect(result.current.current.currentBead).toBe(0)
    expect(closing).toEqual({fish: 'decade'})
    expect(vibrate).toHaveBeenCalledTimes(1)
    expect(vibrate).toHaveBeenCalledWith(PULSE_PATTERNS.decade)
  })

  it('leaving the cross at the end of a part pulses rosary and returns the part fish', () => {
    const cases: [MysteryTypes, MysteryGroup][] = [
      [MysteryTypes.Joyful5, MysteryGroup.Joyful],
      [MysteryTypes.Luminous5, MysteryGroup.Luminous],
      [MysteryTypes.Sorrowful5, MysteryGroup.Sorrowful],
    ]
    for (const [mystery, part] of cases) {
      vibrate.mockClear()
      const {result} = renderNavigation({
        ...base,
        currentMystery: mystery,
        currentBead: CROSS_BEAD,
        decadesPrayed: 0,
      })
      const closing = advanceOnce(result)
      expect(result.current.current.currentMystery).toBe(mystery + 1)
      expect(closing).toEqual({fish: 'part', part})
      expect(vibrate).toHaveBeenCalledTimes(1)
      expect(vibrate).toHaveBeenCalledWith(PULSE_PATTERNS.rosary)
    }
  })

  it('leaving the cross that completes the rosary returns the rosary fish', () => {
    // last missing decade is Joyful1: finishing it fills the mask
    const {result} = renderNavigation({
      ...base,
      currentBead: CROSS_BEAD,
      decadesPrayed: ALL_DECADES_MASK & ~bitForMystery(MysteryTypes.Joyful1),
    })
    const closing = advanceOnce(result)
    expect(result.current.current.currentMystery).toBe(MysteryTypes.Complete)
    expect(result.current.isComplete).toBe(true)
    expect(closing).toEqual({fish: 'rosary'})
    expect(vibrate).toHaveBeenCalledTimes(1)
    expect(vibrate).toHaveBeenCalledWith(PULSE_PATTERNS.rosary)
  })

  it('the rosary fish beats the part fish', () => {
    // Sorrowful5 is a part end, but it is also the last missing decade
    const {result} = renderNavigation({
      ...base,
      currentMystery: MysteryTypes.Sorrowful5,
      currentBead: CROSS_BEAD,
      decadesPrayed:
        ALL_DECADES_MASK & ~bitForMystery(MysteryTypes.Sorrowful5),
    })
    const closing = advanceOnce(result)
    expect(result.current.current.currentMystery).toBe(MysteryTypes.Complete)
    expect(closing).toEqual({fish: 'rosary'})
    expect(vibrate).toHaveBeenCalledWith(PULSE_PATTERNS.rosary)
  })

  it('advance from the cross completing a partial rosary at Glorious5 pulses rosary', () => {
    const {result} = renderNavigation({
      ...base,
      currentMystery: MysteryTypes.Glorious5,
      currentBead: CROSS_BEAD,
      decadesPrayed: 0,
    })
    const closing = advanceOnce(result)
    expect(result.current.current.currentMystery).toBe(MysteryTypes.Complete)
    expect(closing).toEqual({fish: 'rosary'})
    expect(vibrate).toHaveBeenCalledWith(PULSE_PATTERNS.rosary)
  })

  it('a bead past the cross from corrupt storage shows no fish', () => {
    // Bypass useIntentions' read sanitisation: hand the hook a raw bead 12,
    // which tapBead would refuse to complete
    const prayNext = vi.fn()
    const {result} = renderHook(() =>
      usePrayerNavigation(
        {...base, currentBead: CROSS_BEAD + 1},
        {prayNext, prayPrev: vi.fn()},
      ),
    )
    const closing = advanceOnce(result)
    expect(closing).toBeNull()
    expect(vibrate).not.toHaveBeenCalledWith(PULSE_PATTERNS.decade)
    expect(vibrate).not.toHaveBeenCalledWith(PULSE_PATTERNS.rosary)
  })

  it('advance on a complete intention is a no-op', () => {
    const {result} = renderNavigation({
      ...base,
      currentMystery: MysteryTypes.Complete,
    })
    expect(result.current.isComplete).toBe(true)
    const closing = advanceOnce(result)
    expect(result.current.current.currentMystery).toBe(MysteryTypes.Complete)
    expect(closing).toBeNull()
    expect(mocks.saveLocalStorageMock).not.toHaveBeenCalled()
    expect(vibrate).not.toHaveBeenCalled()
  })

  it('retreat pulses bead', () => {
    const {result} = renderNavigation({...base, currentBead: 4})
    act(() => result.current.retreat())
    expect(result.current.current.currentBead).toBe(3)
    expect(vibrate).toHaveBeenCalledTimes(1)
    expect(vibrate).toHaveBeenCalledWith(PULSE_PATTERNS.bead)
  })

  it('back from the cross pulses bead', () => {
    const {result} = renderNavigation({...base, currentBead: CROSS_BEAD})
    act(() => result.current.retreat())
    expect(result.current.current.currentBead).toBe(LAST_HAIL_MARY)
    expect(vibrate).toHaveBeenCalledTimes(1)
    expect(vibrate).toHaveBeenCalledWith(PULSE_PATTERNS.bead)
  })

  it('retreat at bead 0 is silent', () => {
    const {result} = renderNavigation({...base, currentBead: 0})
    act(() => result.current.retreat())
    expect(result.current.current.currentBead).toBe(0)
    expect(mocks.saveLocalStorageMock).not.toHaveBeenCalled()
    expect(vibrate).not.toHaveBeenCalled()
  })
})
