// Any /api path that matches no route gets a JSON 404 (not the HTML not-found page), so API clients can read the error.
import {NextResponse} from 'next/server';export const dynamic='force-dynamic'
const nf=()=>NextResponse.json({error:'No such API endpoint.'},{status:404})
export const GET=nf,POST=nf,PUT=nf,PATCH=nf,DELETE=nf
