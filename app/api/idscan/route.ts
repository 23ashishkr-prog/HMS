import {HttpError} from '@/lib/services/core';import {api,body} from '@/lib/api';import {parseIdQr,parseIdText,readIdImages} from '@/lib/services/idscan';import {chat,llmConfigured} from '@/lib/ai/llm';export const runtime='nodejs';export const dynamic='force-dynamic'
/** POST {qr} or {text} or {image:dataURL}. Nothing is stored; full ID numbers are never returned. */
export const POST=api(async(c,db,r)=>{const b=await body(r)
 if(b.qr)return parseIdQr(String(b.qr))
 if(b.text)return parseIdText(String(b.text))
 if(b.image||b.images){if(!llmConfigured())throw new HttpError(503,'Photo OCR needs AI configured (LLM_* env). Scan the QR on the card instead.')
  // Front, back or both: any language comes back in English; only the last 4 of the ID number.
  return readIdImages(Array.isArray(b.images)?b.images:[b.image],b.docType,chat as any)}
 throw new HttpError(400,'qr, text or image required')},{module:'patients'})
