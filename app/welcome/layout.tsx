import type {Metadata} from 'next'

// /hms/welcome is the app's front door. GreyNova's /hms marketing page is the product page
// Google should rank, so this page points its canonical there instead of competing with it.
const productPage='https://www.greynova.in/hms'
const title='HMS: Hospital management software | GreyNova'
const description='OPD, IPD, billing, pharmacy, lab and a patient app on WhatsApp. Book a free demo of HMS for your hospital or clinic.'

export const metadata:Metadata={
  title,
  description,
  alternates:{canonical:productPage},
  openGraph:{type:'website',url:productPage,siteName:'GreyNova',title,description,images:[{url:'https://www.greynova.in/assets/og-share.png',width:1200,height:630}]},
  twitter:{card:'summary_large_image',title,description,images:['https://www.greynova.in/assets/og-share.png']},
}

export default function WelcomeLayout({children}:{children:React.ReactNode}){return children}
