import {FC, useCallback, useEffect, useRef} from 'react'
import {useTranslation} from 'react-i18next'
import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import useMediaQuery from '@mui/material/useMediaQuery'
import {alpha, keyframes} from '@mui/material/styles'

import {FishIcon} from 'src/components/Icons'
import {MysteryGroup, nextGroup} from 'src/utils/rosaryGroups'
import {formatMonthCounter} from './monthLocative'

// Whole overlay lifetime; the fade runs over its last fifth (as in the mockup)
export const CELEBRATION_MS = 5000
// Ordinary decade fish: swims across, then the next Our Father
export const DECADE_FISH_MS = 2600

const SERIF = 'Georgia,"Times New Roman",serif'

// Mockup keyframes: fish swims in from the left, pulses twice, text rises,
// the overlay fades at the end
const swim = keyframes`
  from { transform: translateX(-260px); opacity: 0; }
  to { transform: none; opacity: 1; }
`
const pulse = keyframes`
  50% { transform: scale(1.12); }
`
const rise = keyframes`
  from { transform: translateY(12px); opacity: 0; }
  to { transform: none; opacity: 1; }
`
// Decade fish (mockup): in from the left, holds, out to the right
const swimAcross = keyframes`
  0% { transform: translateX(-220px); opacity: 0; }
  25%, 70% { transform: none; opacity: 1; }
  100% { transform: translateX(220px); opacity: 0; }
`
const fade = keyframes`
  0% { opacity: 1; }
  80% { opacity: 1; }
  100% { opacity: 0; }
`

// kind stays optional for 'month' so Rose's call site keeps compiling until
// it passes the kind explicitly
export type FishCelebrationProps =
  | {
      open: boolean
      kind?: 'month'
      prayed: number
      daysInMonth: number
      // Month name already inflected by the caller, e.g. "październiku"
      monthLabel: string
      onClose: () => void
    }
  | {open: boolean; kind: 'decade' | 'rosary'; onClose: () => void}
  | {open: boolean; kind: 'part'; part: MysteryGroup; onClose: () => void}

// Self-close delay per kind; part and rosary wait for a tap or key
const autoCloseMs = (kind: FishCelebrationProps['kind']): number | null => {
  if (kind === 'decade') return DECADE_FISH_MS
  if (kind === 'part' || kind === 'rosary') return null
  return CELEBRATION_MS
}

// Rosary-mode fish text and the optional "next part" line. Glorious 5 always
// completes the rosary, so a glorious part has no text of its own: it reads
// as the rosary fish.
const closingTexts = (
  props: FishCelebrationProps,
  t: (key: string) => string,
): {text: string; next?: string} => {
  if (props.kind === 'decade') return {text: t('prayer.fish.decade')}
  if (props.kind === 'part' && props.part !== MysteryGroup.Glorious) {
    return {
      text: t(`prayer.fish.partDone.${props.part}`),
      next: t(`prayer.fish.partNext.${nextGroup(props.part)}`),
    }
  }
  return {text: t('prayer.fish.rosary')}
}

export const FishCelebration: FC<FishCelebrationProps> = (props) => {
  const {open, onClose} = props
  const kind = props.kind ?? 'month'
  const closeAfterMs = autoCloseMs(kind)
  const {t} = useTranslation()
  // noSsr reads the query on the first render, so no animation flashes in
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)', {
    noSsr: true,
  })
  const animated = !reducedMotion

  // Keep the latest onClose without restarting the timer on every render
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose
  // One close per showing: a tap during the fade must not close twice
  const closedRef = useRef(false)

  const close = useCallback(() => {
    if (closedRef.current) return
    closedRef.current = true
    onCloseRef.current()
  }, [])

  const overlayRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return undefined
    closedRef.current = false
    const timer =
      closeAfterMs === null ? undefined : window.setTimeout(close, closeAfterMs)
    // Window capture runs before anything else sees the key: the dismissing
    // key must not also activate the control behind or advance a bead
    const onKeyDown = (e: KeyboardEvent) => {
      e.preventDefault()
      e.stopPropagation()
      close()
    }
    window.addEventListener('keydown', onKeyDown, true)
    // Take focus off the page behind while covering it, hand it back after
    const previous =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null
    overlayRef.current?.focus({preventScroll: true})
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('keydown', onKeyDown, true)
      if (previous?.isConnected) previous.focus({preventScroll: true})
    }
  }, [open, close, closeAfterMs])

  if (!open) return null

  // Month keeps its original look: a step-end "fade" even under reduced motion
  const overlayAnimation =
    kind === 'month'
      ? `${fade} ${CELEBRATION_MS}ms ${animated ? 'ease' : 'step-end'} forwards`
      : kind === 'decade' && animated
      ? `${fade} ${DECADE_FISH_MS}ms ease forwards`
      : undefined

  const fishMotion = !animated
    ? 'none'
    : kind === 'part' || kind === 'rosary'
    ? 'settle'
    : 'swim'
  const fishAnimation =
    fishMotion === 'none'
      ? undefined
      : kind === 'decade'
      ? `${swimAcross} ${DECADE_FISH_MS}ms cubic-bezier(.2,.8,.2,1) both`
      : kind === 'month'
      ? `${swim} .7s cubic-bezier(.2,.8,.2,1) both, ${pulse} 1s ease-in-out .7s 2`
      : `${swim} 1.4s cubic-bezier(.2,.8,.2,1) both`

  return (
    <Box
      ref={overlayRef}
      tabIndex={-1}
      data-testid="fish-celebration"
      role="status"
      aria-live="polite"
      onClick={close}
      sx={(theme) => ({
        position: 'fixed',
        inset: 0,
        zIndex: theme.zIndex.modal,
        display: 'grid',
        placeItems: 'center',
        textAlign: 'center',
        cursor: 'pointer',
        outline: 'none',
        bgcolor: alpha(theme.palette.background.default, 0.94),
        ...(overlayAnimation && {animation: overlayAnimation}),
      })}
    >
      <Box>
        <Box
          data-testid="fish-celebration-fish"
          data-animated={animated ? 'true' : 'false'}
          data-motion={fishMotion}
          sx={{
            display: 'inline-block',
            ...(fishAnimation && {animation: fishAnimation}),
          }}
        >
          <FishIcon filled width={150} height={100} />
        </Box>
        {props.kind === undefined || props.kind === 'month' ? (
          <MonthTexts
            prayed={props.prayed}
            daysInMonth={props.daysInMonth}
            monthLabel={props.monthLabel}
            animated={animated}
          />
        ) : (
          <ClosingTexts {...closingTexts(props, t)} animated={animated} />
        )}
      </Box>
    </Box>
  )
}

const ClosingTexts: FC<{text: string; next?: string; animated: boolean}> = ({
  text,
  next,
  animated,
}) => (
  <Box
    sx={{
      mt: 1.75,
      ...(animated && {animation: `${rise} .7s ease .2s both`}),
    }}
  >
    <Typography
      data-testid="fish-text"
      component="p"
      sx={{
        fontFamily: SERIF,
        fontWeight: 600,
        fontSize: 22,
        lineHeight: 1.3,
        color: 'primary.main',
        whiteSpace: 'pre-line',
      }}
    >
      {text}
    </Typography>
    {next && (
      <Typography
        data-testid="fish-next"
        sx={{fontSize: 13, color: 'text.secondary', mt: 0.75}}
      >
        {next}
      </Typography>
    )}
  </Box>
)

const MonthTexts: FC<{
  prayed: number
  daysInMonth: number
  monthLabel: string
  animated: boolean
}> = ({prayed, daysInMonth, monthLabel, animated}) => {
  const {t} = useTranslation()
  return (
    <>
      <Box
        sx={{
          mt: 1.75,
          ...(animated && {animation: `${rise} .7s ease .2s both`}),
        }}
      >
        <Typography
          variant="h5"
          component="p"
          sx={{
            fontSize: 22,
            lineHeight: 1.3,
            color: 'primary.main',
            whiteSpace: 'pre-line',
          }}
        >
          {t('rose.celebration.praise')}
        </Typography>
        <Typography sx={{fontSize: 14, color: 'text.secondary', mt: 0.75}}>
          {formatMonthCounter(prayed, daysInMonth, monthLabel, t)}
        </Typography>
      </Box>
      <Typography sx={{fontSize: 11, color: 'text.secondary', mt: 3.5}}>
        {t('rose.celebration.hint')}
      </Typography>
    </>
  )
}
