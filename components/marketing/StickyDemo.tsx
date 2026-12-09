'use client'
import {useEffect, useState} from 'react'

export function StickyDemo() {
  const [on, setOn] = useState(false)
  useEffect(() => {
    const form = document.getElementById('demo')
    if (!form) return
    const watch = new IntersectionObserver(([entry]) => setOn(!entry.isIntersecting), {threshold: 0.15})
    watch.observe(form)
    return () => watch.disconnect()
  }, [])
  return <div className={'hmSticky' + (on ? ' on' : '')}>
    <a className="hmBtn" href="#demo">Book a free demo</a>
  </div>
}
