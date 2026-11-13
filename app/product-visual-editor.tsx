"use client";
import { useEffect, useMemo, useState } from "react";
import { API_BASE_URL } from "./api";
import { VISUAL_RULES, editVisualLayout, renderVisualSvg, validateVisualLayout, visualCacheInput, visualFactLabel, type VisualContext, type VisualLayout } from "../../backend/shared/product-visual";
import "./product-visual-editor.css";

export type VisualEditorData={context:VisualContext;layout:VisualLayout;revision:string};
async function visualRequest<T>(token:string,path:string,init:RequestInit={}) {
  const response=await fetch(`${API_BASE_URL}/v1/product-imports/image-layout/${path}`,{...init,headers:{Authorization:`Bearer ${token}`,...init.headers}});
  const result=await response.json();
  if(!response.ok||!result.ok)throw new Error(result.error?.message??"排版操作失败。");
  return result.data as T;
}
export async function visualPng(svg:string):Promise<Blob> {
  await document.fonts.ready;
  const url=URL.createObjectURL(new Blob([svg],{type:"image/svg+xml"}));
  try {
    const image=new Image();image.src=url;await image.decode();
    const canvas=document.createElement("canvas");canvas.width=1024;canvas.height=1024;
    canvas.getContext("2d")!.drawImage(image,0,0);
    return await new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error("PNG 导出失败。")),"image/png"));
  } finally {URL.revokeObjectURL(url);}
}
function download(blob:Blob,name:string){const url=URL.createObjectURL(blob),link=document.createElement("a");link.href=url;link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(url),10000);}
export function ProductVisualEditor({token="",importId="",mediaId="",initial}:{token?:string;importId?:string;mediaId?:string;initial?:VisualEditorData}) {
  const [data,setData]=useState<VisualEditorData|null>(initial??null),[layout,setLayout]=useState<VisualLayout|null>(initial?.layout??null);
  const [base,setBase]=useState(""),[plain,setPlain]=useState(false),[error,setError]=useState(""),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
  const [exported,setExported]=useState<{mediaId:string;imageUrl:string;signature:string;alt:string}|null>(null),[showFinal,setShowFinal]=useState(false);
  useEffect(()=>{if(initial)return;let active=true;visualRequest<VisualEditorData>(token,`context?${new URLSearchParams({importId,mediaId})}`).then(next=>{if(active){setData(next);setLayout(next.layout);}}).catch(e=>{if(active)setError(e.message);});return()=>{active=false;};},[token,importId,mediaId,initial]);
  useEffect(()=>{if(!data)return;let active=true;const url=data.context.base.imageUrl.replace("https://api.cucsupply.com",API_BASE_URL);
    fetch(url,{cache:"no-store"}).then(r=>{if(!r.ok)throw new Error("底图读取失败。");return r.blob();}).then(blob=>new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));reader.onerror=reject;reader.readAsDataURL(blob);})).then(value=>{if(active)setBase(value);}).catch(e=>{if(active)setError(e.message);});return()=>{active=false;};},[data?.context.base.imageUrl]);
  const svg=useMemo(()=>layout&&base?renderVisualSvg(layout,base):"",[layout,base]);
  const preview=useMemo(()=>svg?URL.createObjectURL(new Blob([svg],{type:"image/svg+xml"})):"",[svg]);
  useEffect(()=>()=>{if(preview)URL.revokeObjectURL(preview);},[preview]);
  if(!data||!layout)return <p role="status">{error||"载入文字布局…"}</p>;
  const context=data.context,errors=validateVisualLayout(layout,context),factIds=context.facts.map(f=>f.id);
  const patch=(change:Partial<VisualLayout>)=>{setLayout(editVisualLayout(layout,change));setShowFinal(false);setMessage("");};
  async function action(work:()=>Promise<void>){setBusy(true);setError("");setMessage("");try{await work();}catch(e){setError((e as Error).message);}finally{setBusy(false);}}
  function labelChange(index:number,change:Partial<VisualLayout["labels"][number]>){patch({labels:layout!.labels.map((l,i)=>i===index?{...l,...change}:l)});}
  return <section className="visual-editor">
    <header><div><h3>图文排版</h3><small>{context.demo?"内部演示 · 非 CUC 商品承诺":"待审核素材"} · {VISUAL_RULES.version}</small></div><span>仅文字层 · 不调用模型</span></header>
    <div className="visual-editor-grid"><div className="visual-stage-column">
      <div className="visual-tabs"><button type="button" aria-pressed={plain} onClick={()=>{setPlain(true);setShowFinal(false);}}>无字底图</button><button type="button" aria-pressed={!plain&&!showFinal} onClick={()=>{setPlain(false);setShowFinal(false);}}>带字预览</button>{exported&&<button type="button" aria-pressed={showFinal} onClick={()=>{setPlain(false);setShowFinal(true);}}>正式导出</button>}</div>
      {base&&<img className="visual-stage" src={plain?base:showFinal&&exported?exported.imageUrl.replace("https://api.cucsupply.com",API_BASE_URL):preview} alt={context.demo?"内部文字排版演示":layout.alt||"待审核排版图"}/>}
      <div className="visual-export-actions"><button type="button" disabled={!svg||!!errors.length||busy} onClick={()=>void action(async()=>download(await visualPng(svg),`cuc-detail${context.demo?"-demo":""}.png`))}>导出 PNG</button><button type="button" onClick={()=>download(new Blob([JSON.stringify(layout,null,2)],{type:"application/json"}),"cuc-visual-layout.json")}>导出布局</button></div>
      {errors.length>0&&<ul className="visual-issues" aria-label="待核对项">{errors.map(e=><li key={e}>{e}</li>)}</ul>}
    </div><div className="visual-form">
      <label>图片用途<select value={layout.role} onChange={e=>patch({role:e.target.value as VisualLayout["role"]})}>{VISUAL_RULES.roles.map(role=><option key={role}>{role}</option>)}</select></label>
      <label>回答哪个采购问题<input value={layout.question} onChange={e=>patch({question:e.target.value})}/></label>
      <label>底图对应商品／规格的依据<input value={layout.usageBasis} onChange={e=>patch({usageBasis:e.target.value})}/></label>
      {(layout.factsVersion!==context.factsVersion||layout.base.revision!==context.base.revision)&&<button type="button" onClick={()=>patch({factsVersion:context.factsVersion,scope:context.scope,base:context.base,labels:[],targets:[]})}>使用当前资料重新核对（保留人工文案，清除旧坐标）</button>}
      <label>英文标题<input value={layout.headline.text} onChange={e=>patch({headline:{...layout.headline,text:e.target.value,factIds}})}/></label>
      <label>英文短说明<input value={layout.supporting.text} onChange={e=>patch({supporting:{...layout.supporting,text:e.target.value,factIds}})}/></label>
      <div className="visual-coordinate-row">{(["headline","supporting"] as const).map(key=><label key={key}>{key==="headline"?"标题字号":"说明字号"}<input type="number" min="32" max="80" value={layout[key].size} onChange={e=>patch({[key]:{...layout[key],size:Number(e.target.value)}})}/></label>)}</div>
      <details><summary>文字依据与规格范围</summary><p>{context.scope.productId} · {context.scope.variantId??"单规格／已确认共同范围"}</p>{context.facts.length?context.facts.map(f=><p key={f.id}><b>{f.key}</b> · {f.value}<small>{f.basis} · {f.status}</small></p>):<p>尚无可用于图上文案的已审核事实。</p>}</details>
      {layout.labels.map((l,index)=><fieldset key={index}><legend>参数 {index+1} · {l.text}</legend><small>{context.facts.find(f=>f.id===l.factId)?.key}</small>
        <div className="visual-coordinate-row">{(["x","y"] as const).map(axis=><label key={axis}>文字 {axis.toUpperCase()}<input type="number" min="0" max="1" step="0.01" value={l.at[axis]} onChange={e=>labelChange(index,{at:{...l.at,[axis]:Number(e.target.value)}})}/></label>)}</div>
        <div className="visual-coordinate-row">{(["x","y"] as const).map(axis=><label key={axis}>指向 {axis.toUpperCase()}<input type="number" min="0" max="1" step="0.01" value={l.target[axis]} onChange={e=>labelChange(index,{target:{...l.target,[axis]:Number(e.target.value)}})}/></label>)}</div>
        <label>标注对象<select value={layout.targets.find(t=>t.id===l.object)?.object??"unclassified"} onChange={e=>patch({targets:layout.targets.map(t=>t.id===l.object?{...t,object:e.target.value}:t)})}><option value="unclassified">待核对</option><option value="copper_tube_straight">铜管直段</option><option value="nut">螺母</option><option value="sleeve">护套</option><option value="other">其他已核对部位</option></select></label>
        <button type="button" onClick={()=>patch({labels:layout.labels.filter((_,i)=>i!==index)})}>移除标注</button>
      </fieldset>)}
      <label>添加事实标签<select value="" onChange={e=>{const f=context.facts.find(f=>f.id===e.target.value);if(!f)return;try{const id=`target-${layout.labels.length}`,point={x:.5,y:.5};patch({labels:[...layout.labels,{factId:f.id,text:visualFactLabel(f),object:id,at:{x:.075,y:.34},size:44,target:point}],targets:[...layout.targets,{id,object:"unclassified",region:{x:0,y:0,width:1,height:1}}]});}catch(e){setError((e as Error).message);}}}><option value="">选择已核对的属性</option>{context.facts.map(f=><option key={f.id} value={f.id}>{f.key} · {f.value}</option>)}</select></label>
      <label className="visual-check"><input type="checkbox" checked={layout.reviewedGeometryVersion===context.base.geometryVersion} onChange={e=>patch({reviewedGeometryVersion:e.target.checked?context.base.geometryVersion:null})}/>已核对当前底图上的引线对象与位置</label>
      <label>最终画面 Alt<input maxLength={250} value={layout.alt} onChange={e=>patch({alt:e.target.value,manual:{...layout.manual,alt:true}})}/></label>
      <div className="visual-review-checks">{(["facts","visual","copy"] as const).map((key,index)=><label className="visual-check" key={key}><input type="checkbox" checked={layout.review[key]} onChange={e=>setLayout({...layout,review:{...layout.review,[key]:e.target.checked}})}/>{["事实审核","视觉审核","英文审核"][index]}</label>)}</div>
      {!initial&&<div className="visual-save-actions"><button type="button" disabled={busy} onClick={()=>void action(async()=>{const next=await visualRequest<{revision:string}>(token,"draft",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({importId,layout,revision:data.revision})});setData({...data,revision:next.revision});setMessage("文字层已保存，尚未采用。");})}>保存文字层</button>
        <button type="button" disabled={busy||!!errors.length} onClick={()=>void action(async()=>{const png=await visualPng(svg);const output=await visualRequest<{mediaId:string;imageUrl:string}>(token,"upload",{method:"POST",headers:{"Content-Type":"image/png","X-File-Size":String(png.size),"X-Filename":"cuc-detail.png","X-Media-Purpose":"product","X-Alt-Text":encodeURIComponent(layout.alt),"X-Visual-Layout":encodeURIComponent(JSON.stringify({importId,layout}))},body:png});setExported({...output,signature:visualCacheInput(layout),alt:layout.alt});setLayout({...layout,review:{facts:false,visual:false,copy:false}});setPlain(false);setShowFinal(true);setMessage("已保存新排版候选，原底图保留。");})}>保存排版候选</button>
        <button type="button" disabled={busy||!showFinal||!exported||exported.signature!==visualCacheInput(layout)||exported.alt!==layout.alt||!!validateVisualLayout(layout,context,true).length} onClick={()=>void action(async()=>{await visualRequest(token,"adopt",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({mediaId:exported!.mediaId,review:layout.review})});setMessage("排版版本已采用，商品尚未替换或发布。");})}>采用排版版本</button>
      </div>}
      {error&&<p role="alert">{error}</p>}{message&&<p role="status">{message}</p>}
    </div></div>
  </section>;
}
