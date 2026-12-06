import {
  Box,
  BottomNavigation,
  BottomNavigationAction,
  Button,
  Card,
  CardActions,
  CardContent,
  Typography,
} from '@mui/material'
import RestartAltIcon from '@mui/icons-material/RestartAlt'
import MenuBookIcon from '@mui/icons-material/MenuBook'
import {makeStyles} from '@mui/styles'
import {useRef, useState} from 'react'
import {useTranslation} from 'react-i18next'

import {getMystery} from 'src/consts/rosary'
import {useIntentions} from 'src/hooks'
import {ClosingResult, usePrayerNavigation} from 'src/hooks/usePrayerNavigation'
import {useAdvanceKeys} from 'src/hooks/useAdvanceKeys'
import {MysteryTypes} from 'src/consts/MysteryTypes'
import {DecadeDots} from 'src/components/DecadeDots'
import {RosaryHeader} from 'src/components/RosaryHeader'
import {RosaryLoop} from 'src/components/RosaryLoop'
import {ResetConfirmDialog} from 'src/components/ResetConfirmDialog'
import {MysteryIndexSheet} from 'src/components/MysteryIndexSheet'
import {FishCelebration} from 'src/components/FishCelebration'

const useStyles = makeStyles((theme) => ({
  card: {
    display: 'flex',
    flexDirection: 'column',
    width: '100%',
  },
}))

interface PrayCardProps {
  id: string
}

export const PrayCard: React.ComponentType<PrayCardProps> = ({id}) => {
  const {t} = useTranslation()
  const {
    getIntention,
    jumpToMystery,
    jumpToGroup,
    restart,
    prayNext,
    prayPrev,
  } = useIntentions()
  const intention = getIntention(id)
  const classes = useStyles()
  const [resetOpen, setResetOpen] = useState(false)
  const [indexOpen, setIndexOpen] = useState(false)
  const {
    advance: advanceBead,
    retreat,
    isComplete,
  } = usePrayerNavigation(intention, {
    prayNext,
    prayPrev,
  })
  // Fish shown after leaving the cross; the state behind it has already moved on
  const [fish, setFish] = useState<ClosingResult>(null)
  // Read synchronously by advance: the input that closes a fish must not also
  // advance a bead, even before the re-render disables the key listener
  const fishRef = useRef<ClosingResult>(null)
  fishRef.current = fish

  const advance = () => {
    if (fishRef.current) return
    const closing = advanceBead()
    if (closing) {
      fishRef.current = closing
      setFish(closing)
    }
  }

  useAdvanceKeys(advance, !isComplete && !fish)
  const displayMystery = isComplete
    ? MysteryTypes.Glorious5
    : intention.currentMystery
  const mystery = getMystery(displayMystery, t)

  return (
    <Box sx={{display: 'flex', flexDirection: 'column', pb: 8}}>
      <Card className={classes.card}>
        <CardContent sx={{pb: 0}}>
          <RosaryHeader
            currentMystery={displayMystery}
            mysteryTitle={mystery.title}
            onJumpToGroup={(group) => jumpToGroup(intention, group)}
          />
          <DecadeDots
            currentMystery={displayMystery}
            onJumpToMystery={(m) => jumpToMystery(intention, m)}
          />
        </CardContent>

        {!isComplete && (
          <RosaryLoop
            imageSrc={mystery.image}
            currentBead={intention.currentBead ?? 0}
            currentMystery={intention.currentMystery}
            onAdvance={advance}
            onRetreat={retreat}
          />
        )}

        {!isComplete && mystery.verse && (
          <Box
            sx={{
              mx: 2,
              my: 1,
              px: 2.25,
              py: 2,
              bgcolor: 'rgba(195,154,78,0.12)',
              borderLeft: '3px solid',
              borderColor: 'secondary.main',
              borderRadius: 1,
              textAlign: 'left',
            }}
          >
            <Typography
              data-testid="mystery-verse"
              sx={{
                fontFamily: 'Georgia,serif',
                fontStyle: 'italic',
                fontSize: 16,
                lineHeight: 1.5,
              }}
            >
              "{mystery.verse}"
            </Typography>
            <Typography
              data-testid="mystery-reference"
              sx={{
                mt: 1,
                fontSize: 11.5,
                letterSpacing: '0.16em',
                textTransform: 'uppercase',
                color: 'text.secondary',
                fontWeight: 700,
              }}
            >
              {mystery.reference}
            </Typography>
          </Box>
        )}

        {(isComplete || (intention.completedRosaries ?? 0) > 0) && (
          <CardContent sx={{textAlign: 'center', py: 1}}>
            {isComplete && (
              <Typography
                variant="h5"
                component="h2"
                sx={{color: 'primary.main'}}
              >
                {t('prayer.rosaryCompleteTitle')}
              </Typography>
            )}
            {(intention.completedRosaries ?? 0) > 0 && (
              <Typography
                variant="caption"
                color="text.secondary"
                data-testid="completed-rosaries"
                sx={{display: 'block', mt: 1}}
              >
                {t('intentions.completedRosariesLabel')}:{' '}
                {intention.completedRosaries}
              </Typography>
            )}
          </CardContent>
        )}

        <CardActions sx={{justifyContent: 'center', pb: 2}}>
          {isComplete ? (
            <Button
              size="large"
              variant="contained"
              color="primary"
              data-testid="pray-reload-button"
              onClick={() => restart(intention)}
            >
              {t('prayer.restart')} 🔁
            </Button>
          ) : (
            <Button
              size="large"
              variant="contained"
              color="primary"
              data-testid="pray-next-button"
              onClick={advance}
              sx={{minWidth: 160, borderRadius: 6}}
            >
              {t('prayer.next')} ⏭
            </Button>
          )}
        </CardActions>
      </Card>

      <BottomNavigation
        showLabels
        sx={{
          position: 'fixed',
          bottom: 0,
          left: 0,
          right: 0,
          zIndex: (theme) => theme.zIndex.appBar,
          borderTop: 1,
          borderColor: 'divider',
          bgcolor: 'background.paper',
        }}
      >
        <BottomNavigationAction
          data-testid="reset-tab"
          label={t('prayer.resetTab')}
          icon={<RestartAltIcon />}
          onClick={() => setResetOpen(true)}
        />
        <BottomNavigationAction
          data-testid="index-tab"
          label={t('prayer.indexTab')}
          icon={<MenuBookIcon />}
          onClick={() => setIndexOpen(true)}
        />
      </BottomNavigation>

      <ResetConfirmDialog
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        onConfirm={() => {
          restart(intention)
          setResetOpen(false)
        }}
      />
      {fish &&
        (fish.fish === 'part' && fish.part ? (
          <FishCelebration
            open
            kind="part"
            part={fish.part}
            onClose={() => setFish(null)}
          />
        ) : (
          <FishCelebration
            open
            kind={fish.fish === 'rosary' ? 'rosary' : 'decade'}
            onClose={() => setFish(null)}
          />
        ))}
      <MysteryIndexSheet
        open={indexOpen}
        onClose={() => setIndexOpen(false)}
        onSelect={(m: MysteryTypes) => jumpToMystery(intention, m)}
      />
    </Box>
  )
}
