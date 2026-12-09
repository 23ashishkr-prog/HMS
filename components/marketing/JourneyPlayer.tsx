'use client'
import {Player, type PlayerRef} from '@remotion/player'
import {forwardRef} from 'react'
import {HmsJourney, JOURNEY_DURATION, JOURNEY_FPS, JOURNEY_HEIGHT, JOURNEY_WIDTH} from '@/remotion/HmsJourney'

const JourneyPlayer = forwardRef<PlayerRef, {autoPlay?: boolean}>(function JourneyPlayer({autoPlay}, ref) {
  return <Player
    ref={ref}
    component={HmsJourney}
    durationInFrames={JOURNEY_DURATION}
    compositionWidth={JOURNEY_WIDTH}
    compositionHeight={JOURNEY_HEIGHT}
    fps={JOURNEY_FPS}
    loop
    controls
    autoPlay={autoPlay}
    clickToPlay
    allowFullscreen
    showVolumeControls={false}
    initiallyMuted
    acknowledgeRemotionLicense
    style={{width: '100%', height: '100%'}}
  />
})

export default JourneyPlayer
