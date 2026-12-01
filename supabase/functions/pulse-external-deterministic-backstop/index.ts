import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { deterministicCandidate, isGoodEvidenceQuote, isGenericSummary, isRelevantSignal, shouldRecordSignalEvent } from "./quality.mjs";
import { conversationSignals } from "./conversation.mjs";
import { searchTrendSignal } from "./search.mjs";
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"content-type,x-pulse-cron","Access-Control-Allow-Methods":"POST,OPTIONS"};
const json=(b:unknown,s=200)=>new Response(JSON.stringify(b),{status:s,headers:{...cors,"Content-Type":"application/json"}});
const norm=(s:string)=>String(s||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim().replace(/\s+/g," ");
async function sha(s:string){const h=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s));return Array.from(new Uint8Array(h)).map(x=>x.toString(16).padStart(2,"0")).join("")}
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return new Response('ok',{headers:cors});if(req.method!=='POST')return json({error:'method_not_allowed'},405);
 const url=Deno.env.get('SUPABASE_URL'),sr=Deno.env.get('SUPABASE_SECRET_KEYS');if(!url||!sr)return json({error:'runtime_not_configured'},500);
 let key:string;try{const parsed=JSON.parse(sr);key=parsed.default||Object.values(parsed)[0] as string}catch{return json({error:'secret_parse_failed'},500)}
 const admin=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});const {data:expected}=await admin.rpc('pulse_intelligence_worker_token');if(!expected||req.headers.get('x-pulse-cron')!==expected)return json({error:'internal_auth_failed'},403);
 // Online sources (YouTube, Bluesky, Mercado Livre search trends) are read as conversation and search, never as quantified changes.
const {data:jsonSources}=await admin.from('intelligence_sources').select('id,industry_id,url').eq('source_type','json');const socialSources=(jsonSources||[]).filter((x:any)=>['https://www.googleapis.com/youtube/v3/search','https://bsky.social/xrpc/app.bsky.feed.searchPosts'].includes(x.url)||String(x.url).startsWith('https://api.mercadolibre.com/trends/'));const conversationSources=socialSources.filter((x:any)=>['https://www.googleapis.com/youtube/v3/search','https://bsky.social/xrpc/app.bsky.feed.searchPosts'].includes(x.url));const searchSources=socialSources.filter((x:any)=>String(x.url).startsWith('https://api.mercadolibre.com/trends/'));const socialIds=(socialSources||[]).map((x:any)=>x.id);const socialFilter=`(${socialIds.length?socialIds.join(','):'00000000-0000-0000-0000-000000000000'})`;
 const cutoff=new Date(Date.now()-30*86400000).toISOString();const {data:items,error}=await admin.from('intelligence_source_items').select('id,source_id,industry_id,title,url,published_at,content,fetched_at').eq('status','active').gte('fetched_at',cutoff).not('source_id','in',socialFilter).order('published_at',{ascending:false,nullsFirst:false}).limit(200);if(error)return json({error:'items_query_failed',detail:error.message},500);
 let checked=0,created=0,events=0;const errors:string[]=[];const {data:inds,error:ie}=await admin.from('industries').select('id,signal_topic_terms');if(ie)return json({error:'industries_query_failed'},500);const termsByIndustry=new Map((inds||[]).map((i:any)=>[i.id,Array.isArray(i.signal_topic_terms)?i.signal_topic_terms:[]]));for(const item of items||[]){checked++;const topicTerms=termsByIndustry.get(item.industry_id)||[];const {data:c,error:ce}=await admin.rpc('pulse_external_intelligence_fallback_candidate',{p_item_id:item.id});const fallback=deterministicCandidate(item,topicTerms);if(ce&&!fallback){errors.push(`candidate:${item.id}:${ce.message}`);continue}const candidate=fallback||c;if(!candidate?.title||!Array.isArray(candidate.evidence)||!candidate.evidence.length||isGenericSummary(String(candidate.summary||'')))continue;const quote=String(candidate.evidence[0]?.quote||'');if(!quote||!isGoodEvidenceQuote(quote,String(item.content||''),topicTerms))continue;if(!isRelevantSignal({confidence:Number(candidate.confidence)||0.65,text:`${candidate.title} ${candidate.summary||''} ${quote}`,quote,sourceTitle:item.title,sourceContent:item.content,topicTerms}))continue;const signalType=['trend','change','risk','opportunity','competitor','pricing','channel','demand','other'].includes(candidate.signal_type)?candidate.signal_type:'change';const signalKey=await sha(`${item.industry_id}|${signalType}|${norm(String(candidate.key||candidate.title))}`);const evidence=[{source_item_id:item.id,source_id:item.source_id,source_url:item.url,source_title:item.title,published_at:item.published_at,quote:quote.slice(0,500)}];const fingerprint=await sha(`${signalKey}|${norm(String(candidate.summary||'').slice(0,1500))}|${JSON.stringify(evidence)}`);const {data:existing}=await admin.from('intelligence_signals').select('id,confidence,fingerprint,status').eq('industry_id',item.industry_id).eq('signal_key',signalKey).maybeSingle();const payload={industry_id:item.industry_id,signal_type:signalType,title:String(candidate.title).slice(0,180),summary:String(candidate.summary||'').slice(0,1500),confidence:Number(candidate.confidence)||0.65,evidence,source_document_ids:[],observed_at:new Date().toISOString(),updated_at:new Date().toISOString(),fingerprint,signal_key:signalKey,status:existing?.status==='resolved'||existing?.status==='dismissed'?existing.status:'active'};let signalId=existing?.id as string|undefined;if(!signalId){const {data:ins,error:ie}=await admin.from('intelligence_signals').insert(payload).select('id').single();if(ie||!ins){errors.push(`signal:${item.id}:${ie?.message||'insert_failed'}`);continue}signalId=ins.id;created++}else{const {error:ue}=await admin.from('intelligence_signals').update(payload).eq('id',signalId);if(ue){errors.push(`signal_update:${item.id}:${ue.message}`);continue}}
 const prior=existing?.confidence==null?null:Number(existing.confidence);if(shouldRecordSignalEvent({priorConfidence:prior,existingFingerprint:existing?.fingerprint,fingerprint,confidence:Number(candidate.confidence),priorStatus:existing?.status,status:payload.status}))events++}
 // Online conversation (YouTube, Bluesky): one reading per theme and industry, updated every run, from the items of
 // the social sources only (see conversation.mjs).
 let conversations=0;
 for(const industryId of new Set(conversationSources.map((x:any)=>x.industry_id))){
  const ids=conversationSources.filter((x:any)=>x.industry_id===industryId).map((x:any)=>x.id);
  const {data:social,error:se}=await admin.from('intelligence_source_items').select('id,source_id,title,url,published_at,content,fetched_at').eq('industry_id',industryId).eq('status','active').in('source_id',ids).gte('published_at',new Date(Date.now()-28*86400000).toISOString()).limit(5000);
  if(se){errors.push(`conversation_items:${industryId}:${se.message}`);continue}
  for(const c of conversationSignals({items:social||[],topicTerms:termsByIndustry.get(industryId)||[]})){
   const signalKey=await sha(`${industryId}|${c.signal_type}|${c.key}`);
   const evidence=c.examples.map((e:any)=>({source_item_id:e.item.id,source_id:e.item.source_id,source_url:e.item.url,source_title:e.item.title,published_at:e.item.published_at,quote:String(e.quote).slice(0,500)}));
   const fingerprint=await sha(`${signalKey}|${norm(c.summary)}`);
   const {data:existing}=await admin.from('intelligence_signals').select('id,confidence,fingerprint,status').eq('industry_id',industryId).eq('signal_key',signalKey).maybeSingle();
   const payload={industry_id:industryId,signal_type:c.signal_type,title:c.title.slice(0,180),summary:c.summary.slice(0,1500),confidence:c.confidence,evidence,source_document_ids:[],observed_at:new Date().toISOString(),updated_at:new Date().toISOString(),fingerprint,signal_key:signalKey,status:existing?.status==='resolved'||existing?.status==='dismissed'?existing.status:'active'};
   if(!existing){const {error:ie2}=await admin.from('intelligence_signals').insert(payload);if(ie2){errors.push(`conversation:${industryId}:${ie2.message}`);continue}created++}
   else{const {error:ue}=await admin.from('intelligence_signals').update(payload).eq('id',existing.id);if(ue){errors.push(`conversation_update:${industryId}:${ue.message}`);continue}}
   conversations++;
  }
 }
 // Marketplace search trends: one reading per source, from its latest weekly item (see search.mjs).
 let searchReadings=0;
 for(const src of searchSources){
  const {data:latest,error:le}=await admin.from('intelligence_source_items').select('id,source_id,title,url,published_at,content').eq('source_id',src.id).eq('status','active').order('published_at',{ascending:false}).limit(1).maybeSingle();
  if(le){errors.push(`search_items:${src.id}:${le.message}`);continue}
  const c=latest?searchTrendSignal(latest,src.id):null;if(!c)continue;
  const signalKey=await sha(`${src.industry_id}|${c.signal_type}|${c.key}`);
  const evidence=[{source_item_id:latest.id,source_id:latest.source_id,source_url:latest.url,source_title:latest.title,published_at:latest.published_at,quote:String(c.quote).slice(0,500)}];
  const fingerprint=await sha(`${signalKey}|${norm(c.summary)}`);
  const {data:existing}=await admin.from('intelligence_signals').select('id,status').eq('industry_id',src.industry_id).eq('signal_key',signalKey).maybeSingle();
  const payload={industry_id:src.industry_id,signal_type:c.signal_type,title:c.title,summary:c.summary.slice(0,1500),confidence:c.confidence,evidence,source_document_ids:[],observed_at:new Date().toISOString(),updated_at:new Date().toISOString(),fingerprint,signal_key:signalKey,status:existing?.status==='resolved'||existing?.status==='dismissed'?existing.status:'active'};
  if(!existing){const {error:ie3}=await admin.from('intelligence_signals').insert(payload);if(ie3){errors.push(`search:${src.id}:${ie3.message}`);continue}created++}
  else{const {error:ue2}=await admin.from('intelligence_signals').update(payload).eq('id',existing.id);if(ue2){errors.push(`search_update:${src.id}:${ue2.message}`);continue}}
  searchReadings++;
 }
 return json({status:'completed',items_checked:checked,signals_created:created,events_created:events,conversation_readings:conversations,search_readings:searchReadings,errors:errors.slice(0,10)});
});