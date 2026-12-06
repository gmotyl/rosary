import {IIntention} from 'src/pages/IntentionPage/Interface'
import {useLocalStorage} from 'react-use'
import {useTranslation} from 'react-i18next'
import {TFunction} from 'i18next'

import {pipe, filter, map} from 'lodash/fp'
import {MysteryTypes} from 'src/consts/MysteryTypes'
import {CROSS_BEAD} from 'src/consts/beads'
import {
  ALL_DECADES_MASK,
  bitForMystery,
  MysteryGroup,
  firstMysteryOfGroup,
  willCompleteRosary,
} from 'src/utils/rosaryGroups'
import {useState} from 'react'

const removeId = (id: string) => filter<IIntention>((x) => x.id !== id)
const isSameId = (id: string) => (x: IIntention) => x.id === id

// A saved bead outside 0..CROSS_BEAD (or not an integer) reads as the Our Father.
// A missing bead stays missing: callers already treat it as 0.
const sanitizeBead = (intention: IIntention): IIntention => {
  // A non-object entry passes through untouched instead of crashing the read
  if (intention === null || typeof intention !== 'object') return intention
  const bead: unknown = intention.currentBead
  if (bead === undefined) return intention
  const valid =
    typeof bead === 'number' &&
    Number.isInteger(bead) &&
    bead >= 0 &&
    bead <= CROSS_BEAD
  return valid ? intention : {...intention, currentBead: 0}
}

const buildDefaultIntention = (t: TFunction): IIntention => ({
  id: 'default',
  title: t('prayer.default.title'),
  description: t('prayer.default.description'),
  currentMystery: MysteryTypes.Joyful1,
})

export const useIntentions = (initialIntentions?: IIntention[]) => {
  const {t} = useTranslation()
  const seed = initialIntentions ?? [buildDefaultIntention(t)]
  const [intentionList, saveIntentionList] = useLocalStorage<IIntention[]>(
    'rosary-intentions',
    seed,
  )
  const [intentions, saveIntentions] = useState<IIntention[]>(() =>
    (intentionList ?? []).map(sanitizeBead),
  )
  const saveList = (x: IIntention[]) => {
    saveIntentions([...x])
    saveIntentionList(x)
  }

  const deleteIntention = (id: string) =>
    pipe(
      removeId(id), //
      saveList,
    )(intentions)

  const saveIntention = (intention: IIntention) =>
    saveList([...intentions, intention])

  const getIntention = (id: string) =>
    intentions.find(isSameId(id)) || buildDefaultIntention(t)

  const updateIntention = (intention: IIntention) =>
    pipe(
      map((x: IIntention) => (x.id === intention.id ? intention : x)),
      saveList,
    )(intentions)

  const completeDecade = (intention: IIntention) => {
    const bit = bitForMystery(intention.currentMystery)
    const mask = (intention.decadesPrayed ?? 0) | bit

    if (!willCompleteRosary(intention)) {
      updateIntention({
        ...intention,
        currentMystery: intention.currentMystery + 1,
        currentBead: 0,
        decadesPrayed: mask,
      })
      return
    }

    if (mask === ALL_DECADES_MASK) {
      updateIntention({
        ...intention,
        currentMystery: MysteryTypes.Complete,
        currentBead: 0,
        decadesPrayed: 0,
        completedRosaries: (intention.completedRosaries ?? 0) + 1,
      })
      return
    }

    // at Glorious5 but mask isn't full — partial rosary
    updateIntention({
      ...intention,
      currentMystery: MysteryTypes.Complete,
      currentBead: 0,
      decadesPrayed: mask,
    })
  }

  // Bead model: 12 saved steps per decade.
  //   currentBead = 0       → OF active
  //   currentBead = 1..10   → HM1..HM10 active
  //   currentBead = 11      → cross step (Glory Be / O my Jesus)
  //   tap with index = 12   → completeDecade, only from the cross step
  const tapBead = (intention: IIntention, beadIndex: number) => {
    if (beadIndex <= CROSS_BEAD) {
      updateIntention({...intention, currentBead: beadIndex})
      return
    }
    // A decade completes only from the cross step, so no caller can skip it
    if ((intention.currentBead ?? 0) !== CROSS_BEAD) return
    completeDecade(intention)
  }

  const jumpToMystery = (intention: IIntention, mystery: MysteryTypes) => {
    updateIntention({
      ...intention,
      currentMystery: mystery,
      currentBead: 0,
    })
  }

  const jumpToGroup = (intention: IIntention, group: MysteryGroup) => {
    updateIntention({
      ...intention,
      currentMystery: firstMysteryOfGroup(group),
      currentBead: 0,
    })
  }

  const restart = (intention: IIntention) => {
    updateIntention({
      ...intention,
      currentMystery: MysteryTypes.Joyful1,
      currentBead: 0,
      decadesPrayed: 0,
    })
  }

  const prayNext = (intention: IIntention) => {
    const next = (intention.currentBead ?? 0) + 1
    tapBead(intention, next)
  }

  // Boundary: at Joyful1 + OF (mystery 0 of cycle, bead 0) → no-op.
  // Backward navigation never clears decadesPrayed bits — completed decades stay completed.
  const prayPrev = (intention: IIntention) => {
    const curr = intention.currentBead ?? 0
    if (curr <= 0) return
    updateIntention({...intention, currentBead: curr - 1})
  }

  return {
    intentions,
    saveIntention,
    deleteIntention,
    getIntention,
    tapBead,
    jumpToMystery,
    jumpToGroup,
    restart,
    prayNext,
    prayPrev,
  }
}
