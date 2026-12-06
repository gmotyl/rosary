import {Avatar, Box, ButtonBase, Typography} from '@mui/material'
import useMediaQuery from '@mui/material/useMediaQuery'
import {keyframes} from '@emotion/react'
import {useEffect, useRef, useState} from 'react'
import {useTranslation} from 'react-i18next'

import {CROSS_BEAD, LAST_HAIL_MARY} from 'src/consts/beads'

const SLOT_COUNT = 13 // 11 beads + 2 visual gaps
const SLOT_ANGLE = (2 * Math.PI) / SLOT_COUNT
const STAGE_SIZE = 320
const RING_RADIUS = 130
const HM_BEAD_SIZE = 22
const OF_BEAD_SIZE = 30
const IMAGE_SIZE = 200
const TRANSITION = 'transform 400ms cubic-bezier(0.4, 0, 0.2, 1)'
// Ring and painting dim, and the veil fades in, over this long (mockup)
const CLOSING_FADE = '700ms'
const RING_DIMMED_OPACITY = 0.28
const SERIF = 'Georgia,"Times New Roman",serif'
const SWIPE_MIN_DISTANCE = 50

// Movement beyond this many px (on either axis) is a drag, not a tap.
const TAP_TOLERANCE = 10
const isDragMove = (dx: number, dy: number) =>
  Math.max(Math.abs(dx), Math.abs(dy)) > TAP_TOLERANCE

// Swipe = moved at least SWIPE_MIN_DISTANCE in any direction; it always advances.
const isSwipe = (dx: number, dy: number) =>
  Math.hypot(dx, dy) >= SWIPE_MIN_DISTANCE

// Slot 0 = OF, slot 1 = gap (between OF and HM1),
// slots 2..11 = HM1..HM10, slot 12 = gap (between HM10 and OF — "Glory Be" position).
// The cross step keeps HM10 at the bottom: the ring does not turn onto it.
const slotForBead = (beadIndex: number): number =>
  beadIndex === 0 ? 0 : Math.min(beadIndex, LAST_HAIL_MARY) + 1

// Slot 0 sits at the top (-π/2). Active bead lands at the bottom (+π/2).
const baseAngle = (slot: number) => -Math.PI / 2 + slot * SLOT_ANGLE
const rotationForActive = (activeSlot: number) =>
  Math.PI / 2 - baseAngle(activeSlot)

const fadeIn = keyframes`
  from { opacity: 0; }
  to { opacity: 1; }
`

const pulse = keyframes`
  0%, 100% {
    transform: scale(1);
    box-shadow: 0 0 0 4px rgba(136, 14, 79, 0.25);
  }
  50% {
    transform: scale(1.18);
    box-shadow: 0 0 0 8px rgba(136, 14, 79, 0.12);
  }
`

interface RosaryLoopProps {
  imageSrc: string
  currentBead: number
  currentMystery: number
  onAdvance: () => void
  onRetreat: () => void
  swipeEnabled?: boolean
}

export const RosaryLoop: React.FC<RosaryLoopProps> = ({
  imageSrc,
  currentBead,
  currentMystery,
  onAdvance,
  onRetreat,
  swipeEnabled = true,
}) => {
  const {t} = useTranslation()
  // noSsr reads the query on the first render, so no fade flashes in
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)', {
    noSsr: true,
  })
  const animated = !reducedMotion
  const activeSlot = slotForBead(currentBead)
  const onCross = currentBead === CROSS_BEAD

  // Cumulative rotation grows/shrinks unbounded so CSS interpolates the path
  // we choose (forward through the gap, backward, or snap on jump).
  const [rotation, setRotation] = useState(() => rotationForActive(activeSlot))
  const [transitionsOn, setTransitionsOn] = useState(true)
  const [imageOpacity, setImageOpacity] = useState(1)
  const [displayedSrc, setDisplayedSrc] = useState(imageSrc)
  const prevBeadRef = useRef(currentBead)
  const prevMysteryRef = useRef(currentMystery)
  const swipeStartRef = useRef<{x: number; y: number} | null>(null)
  const suppressClickRef = useRef(false)
  // Frame that turns transitions back on after a jump snap. Later bead
  // changes must not cancel it, or the ring keeps snapping afterwards.
  const restoreFrameRef = useRef<number | null>(null)

  useEffect(
    () => () => {
      if (restoreFrameRef.current !== null)
        cancelAnimationFrame(restoreFrameRef.current)
    },
    [],
  )

  useEffect(() => {
    const prevBead = prevBeadRef.current
    const prevMystery = prevMysteryRef.current
    if (prevBead === currentBead && prevMystery === currentMystery) return

    // Update refs up front so the same-slot early return below does not skip
    // them and leave stale prev values for the next render.
    prevBeadRef.current = currentBead
    prevMysteryRef.current = currentMystery

    const mysteryChanged = prevMystery !== currentMystery
    const beadDelta = currentBead - prevBead
    // HM10 and the cross share a slot, so moving between them does not turn
    const sameSlot = slotForBead(prevBead) === slotForBead(currentBead)

    if (!mysteryChanged && sameSlot) return

    if (!mysteryChanged && beadDelta === 1) {
      setRotation((r) => r - SLOT_ANGLE)
    } else if (!mysteryChanged && beadDelta === -1) {
      setRotation((r) => r + SLOT_ANGLE)
    } else if (
      mysteryChanged &&
      slotForBead(prevBead) === slotForBead(LAST_HAIL_MARY) &&
      currentBead === 0
    ) {
      // Forward through the gap to the next Our Father, from HM10 (old data)
      // or from the cross
      setRotation((r) => r - 2 * SLOT_ANGLE)
    } else {
      setTransitionsOn(false)
      setRotation(rotationForActive(slotForBead(currentBead)))
      if (restoreFrameRef.current !== null)
        cancelAnimationFrame(restoreFrameRef.current)
      restoreFrameRef.current = requestAnimationFrame(() => {
        restoreFrameRef.current = null
        setTransitionsOn(true)
      })
    }
  }, [currentBead, currentMystery])

  useEffect(() => {
    if (imageSrc === displayedSrc) return
    setImageOpacity(0)
    const t = setTimeout(() => {
      setDisplayedSrc(imageSrc)
      setImageOpacity(1)
    }, 200)
    return () => clearTimeout(t)
  }, [imageSrc, displayedSrc])

  // Latest onAdvance for the window listeners, which outlive the render
  // that registered them.
  const onAdvanceRef = useRef(onAdvance)
  onAdvanceRef.current = onAdvance
  // Removes the window listeners of the gesture in progress, if any.
  const endGestureRef = useRef<(() => void) | null>(null)

  useEffect(() => () => endGestureRef.current?.(), [])

  const handlePointerDown = (e: React.PointerEvent) => {
    // A second finger must not overwrite the start point of the first
    if (!e.isPrimary) return
    // A new gesture clears any suppression left by a swipe with no trailing click.
    suppressClickRef.current = false
    endGestureRef.current?.()
    if (!swipeEnabled) {
      swipeStartRef.current = null
      return
    }
    const start = {x: e.clientX, y: e.clientY}
    swipeStartRef.current = start
    const pointerId = e.pointerId

    // Mouse has no implicit pointer capture, so a release outside the stage
    // never reaches it. Capturing on the stage would retarget the click away
    // from the beads, so listen on window for the end of this gesture instead.
    const onUp = (ev: PointerEvent) => {
      if (!ev.isPrimary || ev.pointerId !== pointerId) return
      endGesture()
      if (swipeStartRef.current !== start) return
      swipeStartRef.current = null
      const dx = ev.clientX - start.x
      const dy = ev.clientY - start.y
      // Any drag beyond tap tolerance is a gesture, not a tap: its trailing
      // click must not advance, whether or not it qualified as a swipe.
      if (isDragMove(dx, dy)) suppressClickRef.current = true
      if (isSwipe(dx, dy)) onAdvanceRef.current()
    }
    const onCancel = (ev: PointerEvent) => {
      if (!ev.isPrimary || ev.pointerId !== pointerId) return
      endGesture()
      if (swipeStartRef.current === start) swipeStartRef.current = null
    }
    const endGesture = () => {
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onCancel)
      if (endGestureRef.current === endGesture) endGestureRef.current = null
    }
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onCancel)
    endGestureRef.current = endGesture
  }

  // Capture phase: swallow the click that follows a swipe ending over the
  // image or a bead, so the swipe does not advance twice.
  // A touch swipe has no trailing click, so suppression can stay armed until
  // the next pointerdown. Keyboard activation (Enter/Space) yields a click with
  // detail 0 and no pointerdown, so such clicks always pass through.
  const handleClickCapture = (e: React.MouseEvent) => {
    if (e.detail === 0 || !suppressClickRef.current) return
    suppressClickRef.current = false
    e.stopPropagation()
  }

  const closingFade = animated ? ` ${CLOSING_FADE} ease` : null

  return (
    <>
      <Box
        sx={{
          position: 'relative',
          width: STAGE_SIZE,
          height: STAGE_SIZE,
          mx: 'auto',
          userSelect: 'none',
        }}
        // none so vertical swipes reach us instead of starting a browser scroll
        // (which would end the gesture with pointercancel); page scroll must start
        // outside the stage. Inline rather than sx because jsdom drops
        // touch-action from stylesheets
        style={{touchAction: 'none'}}
        onPointerDown={handlePointerDown}
        onClickCapture={handleClickCapture}
        // A native image drag on desktop would end the gesture with
        // pointercancel instead of pointerup, losing the swipe
        onDragStart={(e: React.DragEvent) => e.preventDefault()}
        data-testid="rosary-loop"
      >
        <Box
          onClick={onAdvance}
          data-testid="rosary-image"
          sx={{
            position: 'absolute',
            top: '50%',
            left: '50%',
            width: IMAGE_SIZE,
            height: IMAGE_SIZE,
            marginLeft: `-${IMAGE_SIZE / 2}px`,
            marginTop: `-${IMAGE_SIZE / 2}px`,
            borderRadius: '50%',
            overflow: 'hidden',
            boxShadow: 4,
            cursor: 'pointer',
            opacity: imageOpacity,
            transition: 'opacity 200ms ease-in-out',
          }}
        >
          <Avatar
            src={displayedSrc}
            alt=""
            data-testid="rosary-picture"
            sx={{
              width: '100%',
              height: '100%',
              // Darkened under the veil at the cross step
              filter: onCross ? 'saturate(.4) brightness(.55)' : 'none',
              transition: closingFade ? `filter${closingFade}` : 'none',
            }}
          />
          {onCross && (
            <Box
              data-testid="closing-veil"
              data-animated={animated ? 'true' : 'false'}
              sx={{
                position: 'absolute',
                inset: 0,
                display: 'grid',
                placeItems: 'center',
                textAlign: 'center',
                backgroundColor: 'rgba(251, 248, 242, 0.88)',
                color: 'primary.main',
                ...(animated && {
                  animation: `${fadeIn}${closingFade} both`,
                }),
              }}
            >
              <Box>
                <Box
                  component="svg"
                  data-testid="closing-cross"
                  aria-hidden="true"
                  width={34}
                  height={48}
                  viewBox="0 0 34 48"
                  sx={{display: 'block', mx: 'auto', mb: 0.5}}
                >
                  <path
                    d="M14 0h6v14h14v6H20v28h-6V20H0v-6h14z"
                    fill="currentColor"
                  />
                </Box>
                {(['glory', 'fatima'] as const).map((key) => (
                  <Typography
                    key={key}
                    component="p"
                    sx={{
                      fontFamily: SERIF,
                      fontWeight: 600,
                      fontSize: 17,
                      lineHeight: 1.25,
                      mt: key === 'fatima' ? 0.25 : 0,
                    }}
                  >
                    {t(`prayer.closing.${key}`)}
                  </Typography>
                ))}
              </Box>
            </Box>
          )}
        </Box>

        <Box
          data-testid="bead-rotator"
          sx={{
            position: 'absolute',
            inset: 0,
            transform: `rotate(${rotation}rad)`,
            transition: !transitionsOn
              ? 'none'
              : closingFade
              ? `${TRANSITION}, opacity${closingFade}`
              : TRANSITION,
            // Dimmed at the cross step; the beads still show the decade prayed
            opacity: onCross ? RING_DIMMED_OPACITY : 1,
            pointerEvents: 'none',
          }}
        >
          {Array.from({length: 11}, (_, beadIndex) => {
            const slot = slotForBead(beadIndex)
            const angle = baseAngle(slot)
            const cx = STAGE_SIZE / 2
            const cy = STAGE_SIZE / 2
            const x = cx + Math.cos(angle) * RING_RADIUS
            const y = cy + Math.sin(angle) * RING_RADIUS
            const size = beadIndex === 0 ? OF_BEAD_SIZE : HM_BEAD_SIZE

            const isActive = beadIndex === currentBead
            // At the cross the Our Father belongs to the next decade: left empty
            const isPast =
              beadIndex < currentBead && !(onCross && beadIndex === 0)
            const isNext = beadIndex === currentBead + 1
            const isPrev = beadIndex === currentBead - 1
            const clickable = isNext || isPrev

            const onClick = isNext ? onAdvance : isPrev ? onRetreat : undefined
            const state = isActive ? 'active' : isPast ? 'past' : 'future'

            return (
              <Box
                key={beadIndex}
                data-testid={`bead-${beadIndex}`}
                data-state={state}
                data-bead-kind={beadIndex === 0 ? 'of' : 'hm'}
                sx={{
                  position: 'absolute',
                  left: x - size / 2,
                  top: y - size / 2,
                  width: size,
                  height: size,
                }}
              >
                <ButtonBase
                  disabled={!clickable}
                  onClick={onClick}
                  focusRipple
                  sx={{
                    width: '100%',
                    height: '100%',
                    borderRadius: '50%',
                    border: '2px solid',
                    borderColor: 'primary.main',
                    backgroundColor:
                      isPast || isActive ? 'primary.main' : 'background.paper',
                    pointerEvents: clickable ? 'auto' : 'none',
                    cursor: clickable ? 'pointer' : 'default',
                    animation: isActive
                      ? `${pulse} 1.4s ease-in-out infinite`
                      : 'none',
                    boxShadow: isActive
                      ? '0 0 0 4px rgba(136, 14, 79, 0.25)'
                      : 'none',
                  }}
                />
              </Box>
            )
          })}
        </Box>
      </Box>
      {/* Rendered at every bead so its line is always reserved: content
          below the stage does not shift at the cross. Off the cross it is
          invisible and hidden from assistive tech. */}
      <Typography
        data-testid="closing-hint"
        aria-hidden={onCross ? undefined : true}
        sx={{
          mt: 1,
          textAlign: 'center',
          fontSize: 12,
          color: 'text.secondary',
          visibility: onCross ? 'visible' : 'hidden',
        }}
      >
        {t('prayer.closing.hint')}
      </Typography>
    </>
  )
}
