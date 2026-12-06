import {IIntention} from 'src/pages/IntentionPage/Interface'
import {MysteryTypes} from 'src/consts/MysteryTypes'
import {CROSS_BEAD, LAST_HAIL_MARY} from 'src/consts/beads'
import {
  groupOf,
  isLastOfGroup,
  MysteryGroup,
  willCompleteRosary,
} from 'src/utils/rosaryGroups'
import {pulse, PulseKind} from 'src/tools/haptics'

export type FishKind = 'decade' | 'part' | 'rosary'
// Non-null only when leaving the cross completed a decade;
// part is the group just finished (set only when fish === 'part')
export type ClosingResult = {fish: FishKind; part?: MysteryGroup} | null

// Actions come from the caller's useIntentions instance: a second instance here
// would keep its own state and the screen would not re-render on navigation
type PrayerActions = {
  prayNext: (intention: IIntention) => void
  prayPrev: (intention: IIntention) => void
}

// Decided from the state BEFORE prayNext is applied. Only the cross step
// completes a decade (same rule as tapBead), so only it can show a fish.
const closingResult = (intention: IIntention): ClosingResult => {
  if ((intention.currentBead ?? 0) !== CROSS_BEAD) return null
  if (willCompleteRosary(intention)) return {fish: 'rosary'}
  if (isLastOfGroup(intention.currentMystery)) {
    return {fish: 'part', part: groupOf(intention.currentMystery)}
  }
  return {fish: 'decade'}
}

const advancePulseKind = (
  intention: IIntention,
  closing: ClosingResult,
): PulseKind => {
  if (closing) return closing.fish === 'decade' ? 'decade' : 'rosary'
  return (intention.currentBead ?? 0) === LAST_HAIL_MARY ? 'cross' : 'bead'
}

export const usePrayerNavigation = (
  intention: IIntention,
  {prayNext, prayPrev}: PrayerActions,
) => {
  const isComplete = intention.currentMystery === MysteryTypes.Complete

  const advance = (): ClosingResult => {
    if (isComplete) return null
    const closing = closingResult(intention)
    const kind = advancePulseKind(intention, closing)
    prayNext(intention)
    pulse(kind)
    return closing
  }

  const retreat = () => {
    if ((intention.currentBead ?? 0) <= 0) return
    prayPrev(intention)
    pulse('bead')
  }

  return {advance, retreat, isComplete}
}
