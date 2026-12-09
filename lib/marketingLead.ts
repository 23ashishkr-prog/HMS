/** Homepage demo requests. Facility, plan interest and ad params go in the lead message. */
const UTM = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'gclid'] as const

export function buildLeadMessage(input: {facility: string; interest?: string; search?: string}) {
  const parts = [`Facility: ${input.facility}`]
  if (input.interest) parts.push(`Interested plan: ${input.interest}`)
  const params = new URLSearchParams((input.search || '').replace(/^\?/, ''))
  const utm = UTM.flatMap(key => {
    const value = params.get(key)
    return value ? [`${key}=${value.slice(0, 80)}`] : []
  }).join('&')
  const message = utm ? `${parts.join(' | ')} | ${utm}` : parts.join(' | ')
  return message.slice(0, 1000)
}

export function leadSource(interest?: string) {
  return interest ? 'homepage_plans' : 'homepage_hero'
}
