'use client'
import {withBase} from '@/lib/basePath'
import dynamic from 'next/dynamic'
import {useEffect, useRef, useState} from 'react'
import type {PlayerRef} from '@remotion/player'

const Player = dynamic(() => import('./JourneyPlayer'), {ssr: false, loading: () => <Poster/>})

function Poster() {
  return <img src={withBase('/marketing/journey-poster.svg')} width={1280} height={720} alt="One patient. One visit. One HMS. Mrs. Priya S., a sample visit."/>
}

export function LazyJourney() {
  const box = useRef<HTMLDivElement>(null)
  const player = useRef<PlayerRef>(null)
  const [load, setLoad] = useState(false)
  const [play, setPlay] = useState(false)
  const [reduce, setReduce] = useState(false)

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    setReduce(media.matches)
    const node = box.current
    if (!node) return
    const watch = new IntersectionObserver(entries => {
      const hit = entries.some(entry => entry.isIntersecting)
      if (hit && !media.matches) setLoad(true)
      setPlay(hit && !media.matches)
    }, {rootMargin: '300px'})
    watch.observe(node)
    return () => watch.disconnect()
  }, [])

  useEffect(() => {
    if (!load) return
    let stopped = false
    let timer = 0
    const tick = () => {
      if (stopped) return
      const node = player.current
      if (!node) {timer = window.setTimeout(tick, 200); return}
      if (play) node.play()
      else node.pause()
    }
    tick()
    return () => {stopped = true; window.clearTimeout(timer)}
  }, [load, play])

  return <div className="hmStage" ref={box}>
    {load ? <Player ref={player} autoPlay={play}/> : <button type="button" className="hmPoster" onClick={() => {setLoad(true); setPlay(true)}}>
      <Poster/>
      <span>{reduce ? 'Play the tour' : 'Play'}</span>
    </button>}
  </div>
}
