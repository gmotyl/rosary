import {vi, describe, it, expect, beforeEach} from 'vitest'
import {renderHook} from '@testing-library/react-hooks'
import {MysteryTypes} from 'src/consts/MysteryTypes'
import {MysteryGroup} from 'src/utils/rosaryGroups'
import {CROSS_BEAD, LAST_HAIL_MARY} from 'src/consts/beads'
import {useIntentions} from '../useIntentions'

// vi.hoisted runs before imports — keep the factory side-effect free.
// intentionListMock is intentionally empty here; beforeEach fills it.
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

const intention1 = {
  id: '123',
  title: 'title',
  description: 'desc',
  currentMystery: MysteryTypes.Joyful1,
}
const intention2 = {
  id: '999',
  title: 'title',
  description: 'desc',
  currentMystery: MysteryTypes.Glorious5,
}

describe('useIntentionList hook', () => {
  beforeEach(() => {
    mocks.saveLocalStorageMock.mockClear()
    mocks.intentionListMock.splice(0, mocks.intentionListMock.length, intention1, intention2)
  })

  it('should return list and save function', () => {
    const {result} = renderHook(() => useIntentions())
    const {intentions, saveIntention} = result.current

    expect(intentions.length).toBe(2)
    expect(saveIntention).toEqual(expect.any(Function))
  })

  it('should save intention', () => {
    const {result} = renderHook(() => useIntentions())
    const {saveIntention} = result.current

    saveIntention(intention1)

    expect(mocks.saveLocalStorageMock).toBeCalledTimes(1)
  })

  it('should delete intention', () => {
    const {result} = renderHook(() => useIntentions())
    const {deleteIntention} = result.current

    deleteIntention(intention1.id)

    expect(mocks.saveLocalStorageMock).toBeCalledWith([intention2])
  })

  it('should get intention', () => {
    const {result} = renderHook(() => useIntentions())
    const {getIntention} = result.current

    const intention = getIntention(intention1.id)

    expect(intention).toEqual(intention1)
  })

})

describe('tapBead', () => {
  it('saves intention with currentBead set to N when N <= 11', () => {
    const intention = {
      id: 'a',
      title: 't',
      description: 'd',
      currentMystery: MysteryTypes.Joyful1,
    }
    mocks.intentionListMock.splice(0, mocks.intentionListMock.length, intention)

    const {result} = renderHook(() => useIntentions())
    result.current.tapBead(intention, 5)

    expect(mocks.saveLocalStorageMock).toHaveBeenCalledWith([
      expect.objectContaining({id: 'a', currentBead: 5}),
    ])
  })

  it('advances mystery and sets bit when N === 12 and not on Glorious5', () => {
    const intention = {
      id: 'b',
      title: 't',
      description: 'd',
      currentMystery: MysteryTypes.Luminous3,
      currentBead: 11,
      decadesPrayed: 0,
    }
    mocks.intentionListMock.splice(0, mocks.intentionListMock.length, intention)

    const {result} = renderHook(() => useIntentions())
    result.current.tapBead(intention, 12)

    expect(mocks.saveLocalStorageMock).toHaveBeenCalledWith([
      expect.objectContaining({
        id: 'b',
        currentMystery: MysteryTypes.Luminous4,
        currentBead: 0,
        decadesPrayed: 1 << (MysteryTypes.Luminous3 - 1),
      }),
    ])
  })

  it('preserves prior bits when advancing decades', () => {
    const priorMask =
      (1 << (MysteryTypes.Joyful1 - 1)) | (1 << (MysteryTypes.Joyful2 - 1))
    const intention = {
      id: 'c',
      title: 't',
      description: 'd',
      currentMystery: MysteryTypes.Joyful3,
      currentBead: CROSS_BEAD,
      decadesPrayed: priorMask,
    }
    mocks.intentionListMock.splice(0, mocks.intentionListMock.length, intention)

    const {result} = renderHook(() => useIntentions())
    result.current.tapBead(intention, 12)

    expect(mocks.saveLocalStorageMock).toHaveBeenCalledWith([
      expect.objectContaining({
        currentMystery: MysteryTypes.Joyful4,
        decadesPrayed: priorMask | (1 << (MysteryTypes.Joyful3 - 1)),
      }),
    ])
  })

  it('increments completedRosaries and resets when all 20 bits become set', () => {
    const allButLast = 0xfffff & ~(1 << (MysteryTypes.Glorious5 - 1))
    const intention = {
      id: 'd',
      title: 't',
      description: 'd',
      currentMystery: MysteryTypes.Glorious5,
      currentBead: 11,
      decadesPrayed: allButLast,
      completedRosaries: 4,
    }
    mocks.intentionListMock.splice(0, mocks.intentionListMock.length, intention)

    const {result} = renderHook(() => useIntentions())
    result.current.tapBead(intention, 12)

    expect(mocks.saveLocalStorageMock).toHaveBeenCalledWith([
      expect.objectContaining({
        currentMystery: MysteryTypes.Complete,
        currentBead: 0,
        decadesPrayed: 0,
        completedRosaries: 5,
      }),
    ])
  })

  it('does NOT increment completedRosaries when reaching Glorious5 with skipped decades', () => {
    const intention = {
      id: 'e',
      title: 't',
      description: 'd',
      currentMystery: MysteryTypes.Glorious5,
      currentBead: 11,
      decadesPrayed: 1 << (MysteryTypes.Joyful1 - 1),
      completedRosaries: 0,
    }
    mocks.intentionListMock.splice(0, mocks.intentionListMock.length, intention)

    const {result} = renderHook(() => useIntentions())
    result.current.tapBead(intention, 12)

    expect(mocks.saveLocalStorageMock).toHaveBeenCalledWith([
      expect.objectContaining({
        currentMystery: MysteryTypes.Complete,
        decadesPrayed:
          (1 << (MysteryTypes.Joyful1 - 1)) |
          (1 << (MysteryTypes.Glorious5 - 1)),
        completedRosaries: 0,
      }),
    ])
  })
  it('tapping past the cross from bead 10 does not complete the decade', () => {
    const intention = {
      id: 'f',
      title: 't',
      description: 'd',
      currentMystery: MysteryTypes.Joyful3,
      currentBead: LAST_HAIL_MARY,
      decadesPrayed: 0,
    }
    mocks.intentionListMock.splice(0, mocks.intentionListMock.length, intention)

    const {result} = renderHook(() => useIntentions())
    result.current.tapBead(intention, CROSS_BEAD + 1)

    expect(mocks.saveLocalStorageMock).not.toHaveBeenCalled()
  })
})

describe('jumpToMystery', () => {
  it('sets currentMystery and resets currentBead', () => {
    const priorMask = 1 << (MysteryTypes.Joyful1 - 1)
    const intention = {
      id: 'jm',
      title: 't',
      description: 'd',
      currentMystery: MysteryTypes.Joyful2,
      currentBead: 4,
      decadesPrayed: priorMask,
    }
    mocks.intentionListMock.splice(0, mocks.intentionListMock.length, intention)

    const {result} = renderHook(() => useIntentions())
    result.current.jumpToMystery(intention, MysteryTypes.Sorrowful3)

    expect(mocks.saveLocalStorageMock).toHaveBeenCalledWith([
      expect.objectContaining({
        currentMystery: MysteryTypes.Sorrowful3,
        currentBead: 0,
        decadesPrayed: priorMask,
      }),
    ])
  })
})

describe('jumpToGroup', () => {
  it('jumps to the first mystery of the named group, preserves bitmask', () => {
    const priorMask = 1 << (MysteryTypes.Joyful1 - 1)
    const intention = {
      id: 'jg',
      title: 't',
      description: 'd',
      currentMystery: MysteryTypes.Joyful2,
      currentBead: 7,
      decadesPrayed: priorMask,
    }
    mocks.intentionListMock.splice(0, mocks.intentionListMock.length, intention)

    const {result} = renderHook(() => useIntentions())
    result.current.jumpToGroup(intention, MysteryGroup.Sorrowful)

    expect(mocks.saveLocalStorageMock).toHaveBeenCalledWith([
      expect.objectContaining({
        currentMystery: MysteryTypes.Sorrowful1,
        currentBead: 0,
        decadesPrayed: priorMask,
      }),
    ])
  })
})

describe('restart', () => {
  it('resets to Joyful1, currentBead 0, and clears the bitmask', () => {
    const intention = {
      id: 'r',
      title: 't',
      description: 'd',
      currentMystery: MysteryTypes.Complete,
      currentBead: 0,
      decadesPrayed: 0xabcde,
      completedRosaries: 3,
    }
    mocks.intentionListMock.splice(0, mocks.intentionListMock.length, intention)

    const {result} = renderHook(() => useIntentions())
    result.current.restart(intention)

    expect(mocks.saveLocalStorageMock).toHaveBeenCalledWith([
      expect.objectContaining({
        currentMystery: MysteryTypes.Joyful1,
        currentBead: 0,
        decadesPrayed: 0,
        completedRosaries: 3,
      }),
    ])
  })
})

describe('prayNext (linear "Next" button)', () => {
  it('advances by one bead when below 10', () => {
    const intention = {
      id: 'pn1',
      title: 't',
      description: 'd',
      currentMystery: MysteryTypes.Joyful1,
      currentBead: 3,
    }
    mocks.intentionListMock.splice(0, mocks.intentionListMock.length, intention)

    const {result} = renderHook(() => useIntentions())
    result.current.prayNext(intention)

    expect(mocks.saveLocalStorageMock).toHaveBeenCalledWith([
      expect.objectContaining({currentBead: 4}),
    ])
  })

  it('treats undefined currentBead as 0 (OF) — first tap goes to bead 1 (HM1)', () => {
    const intention = {
      id: 'pn3',
      title: 't',
      description: 'd',
      currentMystery: MysteryTypes.Joyful1,
    }
    mocks.intentionListMock.splice(0, mocks.intentionListMock.length, intention)

    const {result} = renderHook(() => useIntentions())
    result.current.prayNext(intention)

    expect(mocks.saveLocalStorageMock).toHaveBeenCalledWith([
      expect.objectContaining({currentBead: 1}),
    ])
  })
})

describe('prayPrev (backward navigation)', () => {
  it('decrements currentBead by one when above 0', () => {
    const intention = {
      id: 'pp1',
      title: 't',
      description: 'd',
      currentMystery: MysteryTypes.Joyful1,
      currentBead: 4,
    }
    mocks.intentionListMock.splice(0, mocks.intentionListMock.length, intention)

    const {result} = renderHook(() => useIntentions())
    result.current.prayPrev(intention)

    expect(mocks.saveLocalStorageMock).toHaveBeenCalledWith([
      expect.objectContaining({currentBead: 3}),
    ])
  })

  it('is a no-op at currentBead 0 (boundary)', () => {
    const intention = {
      id: 'pp2',
      title: 't',
      description: 'd',
      currentMystery: MysteryTypes.Joyful1,
      currentBead: 0,
    }
    mocks.intentionListMock.splice(0, mocks.intentionListMock.length, intention)

    const {result} = renderHook(() => useIntentions())
    result.current.prayPrev(intention)

    expect(mocks.saveLocalStorageMock).not.toHaveBeenCalled()
  })

  it('treats undefined currentBead as 0 — boundary no-op', () => {
    const intention = {
      id: 'pp3',
      title: 't',
      description: 'd',
      currentMystery: MysteryTypes.Sorrowful2,
    }
    mocks.intentionListMock.splice(0, mocks.intentionListMock.length, intention)

    const {result} = renderHook(() => useIntentions())
    result.current.prayPrev(intention)

    expect(mocks.saveLocalStorageMock).not.toHaveBeenCalled()
  })

  it('does not clear decadesPrayed bits when stepping back', () => {
    const priorMask =
      (1 << (MysteryTypes.Joyful1 - 1)) | (1 << (MysteryTypes.Joyful2 - 1))
    const intention = {
      id: 'pp4',
      title: 't',
      description: 'd',
      currentMystery: MysteryTypes.Joyful3,
      currentBead: 5,
      decadesPrayed: priorMask,
    }
    mocks.intentionListMock.splice(0, mocks.intentionListMock.length, intention)

    const {result} = renderHook(() => useIntentions())
    result.current.prayPrev(intention)

    expect(mocks.saveLocalStorageMock).toHaveBeenCalledWith([
      expect.objectContaining({
        currentBead: 4,
        decadesPrayed: priorMask,
      }),
    ])
  })
})

describe('cross step (bead 11)', () => {
  const base = {id: 'x', title: 't', description: 'd'}
  const seed = (intention: any) =>
    mocks.intentionListMock.splice(0, mocks.intentionListMock.length, intention)

  it('advancing from Hail Mary 10 enters the cross step without completing the decade', () => {
    const priorMask = 1 << (MysteryTypes.Joyful1 - 1)
    const intention = {
      ...base,
      currentMystery: MysteryTypes.Joyful3,
      currentBead: LAST_HAIL_MARY,
      decadesPrayed: priorMask,
    }
    seed(intention)

    const {result} = renderHook(() => useIntentions())
    result.current.prayNext(intention)

    expect(CROSS_BEAD).toBe(11)
    expect(mocks.saveLocalStorageMock).toHaveBeenCalledTimes(1)
    expect(mocks.saveLocalStorageMock).toHaveBeenCalledWith([
      expect.objectContaining({
        currentMystery: MysteryTypes.Joyful3,
        currentBead: CROSS_BEAD,
        decadesPrayed: priorMask,
      }),
    ])
  })

  it('advancing from the cross completes the decade and moves to the next mystery', () => {
    const priorMask = 1 << (MysteryTypes.Joyful1 - 1)
    const intention = {
      ...base,
      currentMystery: MysteryTypes.Joyful3,
      currentBead: CROSS_BEAD,
      decadesPrayed: priorMask,
    }
    seed(intention)

    const {result} = renderHook(() => useIntentions())
    result.current.prayNext(intention)

    expect(mocks.saveLocalStorageMock).toHaveBeenCalledWith([
      expect.objectContaining({
        currentMystery: MysteryTypes.Joyful4,
        currentBead: 0,
        decadesPrayed: priorMask | (1 << (MysteryTypes.Joyful3 - 1)),
      }),
    ])
  })

  it('advancing from the cross on the last decade completes the rosary', () => {
    // Joyful 5 is the last unprayed decade: completing it fills the mask
    const allButJoyful5 = 0xfffff & ~(1 << (MysteryTypes.Joyful5 - 1))
    const intention = {
      ...base,
      currentMystery: MysteryTypes.Joyful5,
      currentBead: CROSS_BEAD,
      decadesPrayed: allButJoyful5,
      completedRosaries: 2,
    }
    seed(intention)

    const {result} = renderHook(() => useIntentions())
    result.current.prayNext(intention)

    expect(mocks.saveLocalStorageMock).toHaveBeenCalledWith([
      expect.objectContaining({
        currentMystery: MysteryTypes.Complete,
        currentBead: 0,
        decadesPrayed: 0,
        completedRosaries: 3,
      }),
    ])
  })

  it('advancing from the cross at Glorious 5 with a partial mask completes partially', () => {
    const priorMask = 1 << (MysteryTypes.Joyful1 - 1)
    const intention = {
      ...base,
      currentMystery: MysteryTypes.Glorious5,
      currentBead: CROSS_BEAD,
      decadesPrayed: priorMask,
      completedRosaries: 0,
    }
    seed(intention)

    const {result} = renderHook(() => useIntentions())
    result.current.prayNext(intention)

    expect(mocks.saveLocalStorageMock).toHaveBeenCalledWith([
      expect.objectContaining({
        currentMystery: MysteryTypes.Complete,
        currentBead: 0,
        decadesPrayed: priorMask | (1 << (MysteryTypes.Glorious5 - 1)),
        completedRosaries: 0,
      }),
    ])
  })

  it('going back from the cross returns to Hail Mary 10', () => {
    const intention = {
      ...base,
      currentMystery: MysteryTypes.Sorrowful2,
      currentBead: CROSS_BEAD,
      decadesPrayed: 0,
    }
    seed(intention)

    const {result} = renderHook(() => useIntentions())
    result.current.prayPrev(intention)

    expect(mocks.saveLocalStorageMock).toHaveBeenCalledWith([
      expect.objectContaining({
        currentMystery: MysteryTypes.Sorrowful2,
        currentBead: LAST_HAIL_MARY,
        decadesPrayed: 0,
      }),
    ])
  })

  it('jumping from the cross does not count the decade', () => {
    const priorMask = 1 << (MysteryTypes.Joyful1 - 1)
    const intention = {
      ...base,
      currentMystery: MysteryTypes.Joyful3,
      currentBead: CROSS_BEAD,
      decadesPrayed: priorMask,
    }
    seed(intention)

    const {result} = renderHook(() => useIntentions())
    result.current.jumpToMystery(intention, MysteryTypes.Luminous2)
    result.current.jumpToGroup(intention, MysteryGroup.Glorious)

    expect(mocks.saveLocalStorageMock).toHaveBeenNthCalledWith(1, [
      expect.objectContaining({
        currentMystery: MysteryTypes.Luminous2,
        currentBead: 0,
        decadesPrayed: priorMask,
      }),
    ])
    expect(mocks.saveLocalStorageMock).toHaveBeenNthCalledWith(2, [
      expect.objectContaining({
        currentMystery: MysteryTypes.Glorious1,
        currentBead: 0,
        decadesPrayed: priorMask,
      }),
    ])
  })

  it('an out-of-range stored bead reads as 0', () => {
    const stored = [
      {...base, id: 's0', currentMystery: MysteryTypes.Joyful1, currentBead: 0},
      {...base, id: 's10', currentMystery: MysteryTypes.Joyful1, currentBead: 10},
      {...base, id: 's11', currentMystery: MysteryTypes.Joyful1, currentBead: 11},
      {...base, id: 's12', currentMystery: MysteryTypes.Joyful1, currentBead: 12},
      {...base, id: 'sneg', currentMystery: MysteryTypes.Joyful1, currentBead: -1},
      {...base, id: 'snan', currentMystery: MysteryTypes.Joyful1, currentBead: NaN},
      {...base, id: 'sstr', currentMystery: MysteryTypes.Joyful1, currentBead: '5'},
    ]
    mocks.intentionListMock.splice(0, mocks.intentionListMock.length, ...stored)

    const {result} = renderHook(() => useIntentions())
    const beadOf = (id: string) => result.current.getIntention(id).currentBead

    expect(beadOf('s0')).toBe(0)
    expect(beadOf('s10')).toBe(10)
    expect(beadOf('s11')).toBe(11)
    expect(beadOf('s12')).toBe(0)
    expect(beadOf('sneg')).toBe(0)
    expect(beadOf('snan')).toBe(0)
    expect(beadOf('sstr')).toBe(0)
  })

  it('a malformed stored intention entry does not crash the read', () => {
    const keep = {...base, id: 'keep', currentMystery: MysteryTypes.Joyful1, currentBead: 4}
    mocks.intentionListMock.splice(0, mocks.intentionListMock.length, keep, null)

    const {result} = renderHook(() => useIntentions())

    expect(result.error).toBeUndefined()
    expect(result.current.getIntention('keep').currentBead).toBe(4)
  })
})
