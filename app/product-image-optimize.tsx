"use client";
import { useEffect, useRef, useState } from "react";
import { api } from "./api";

export function ProductImageOptimize({token,importId,index,sourceUrl,canAdopt,onClose,onAdopt}:{
  token:string;importId:string;index:number;sourceUrl:string;canAdopt:boolean;onClose:()=>void;onAdopt:(id:string)=>void;
}) {
  const dialog=useRef<HTMLDialogElement>(null);
  const [imageType,setImageType]=useState<"catalog"|"detail_redesign">("catalog");
  const [candidate,setCandidate]=useState<{imageUrl:string;mediaId:string}|null>(null);
  const [candidateLoaded,setCandidateLoaded]=useState(false);
  const [alt,setAlt]=useState("");
  const [confirmed,setConfirmed]=useState(false);
  const [busy,setBusy]=useState<"generate"|"adopt"|null>(null);
  const [error,setError]=useState("");
  const [altBusy,setAltBusy]=useState(false);
  const [altError,setAltError]=useState("");
  useEffect(()=>{const element=dialog.current;element?.showModal();return()=>element?.close();},[]);

  async function suggestAlt(mediaId:string,previousAlt:string) {
    setAltBusy(true);setAltError("");
    try {
      const result=await api.suggestDraftImageAlt(token,importId,mediaId);
      setAlt(current=>current===previousAlt?result.alt:current);
    } catch(error) { setAltError((error as Error).message); }
    finally { setAltBusy(false); }
  }
  async function generate() {
    setBusy("generate");setError("");
    try {
      const result=await api.optimizeDraftImage(token,importId,index,imageType);
      setCandidateLoaded(false);setConfirmed(false);setAlt("");setCandidate(result);
      void suggestAlt(result.mediaId,"");
    } catch(error) { setError((error as Error).message); }
    finally { setBusy(null); }
  }
  async function adopt() {
    if (!candidate || !candidateLoaded || !confirmed || !canAdopt || alt.trim().length<15) return;
    setBusy("adopt");setError("");
    try {
      await api.saveMediaAlt(token,candidate.mediaId,alt.trim());
      onAdopt(candidate.mediaId);
    } catch(error) { setError((error as Error).message); }
    finally { setBusy(null); }
  }

  return <dialog ref={dialog} className="product-image-optimize" aria-labelledby="product-image-optimize-title" onCancel={event=>{event.preventDefault();if(!busy)onClose();}}>
    <div className="image-optimize-header"><h3 id="product-image-optimize-title">AI 优化图片</h3><button type="button" className="outline-button" disabled={!!busy} onClick={onClose}>关闭</button></div>
    <label className="image-optimize-purpose">图片用途 <select value={imageType} disabled={!!busy||altBusy} onChange={event=>{
      setImageType(event.target.value==="catalog"?"catalog":"detail_redesign");
      setCandidate(null);setCandidateLoaded(false);setConfirmed(false);setAlt("");setError("");setAltError("");
    }}>
      <option value="catalog">主图</option><option value="detail_redesign">细节图（重新设计）</option>
    </select></label>
    <div className="image-optimize-comparison">
      <figure><figcaption>来源原图</figcaption><img src={sourceUrl} alt="待优化的来源原图" referrerPolicy="no-referrer"/></figure>
      {candidate&&<figure><figcaption>AI 候选图</figcaption><img key={candidate.mediaId} src={candidate.imageUrl} alt="待核对的 AI 候选图" onLoad={()=>setCandidateLoaded(true)} onError={()=>{setCandidateLoaded(false);setError("候选图加载失败，请重新生成。");}}/></figure>}
    </div>
    {candidate&&<div className="image-optimize-review">
      <div className="image-optimize-alt">
        <label>英文 Alt <input value={alt} onChange={event=>setAlt(event.target.value)} maxLength={250} disabled={!!busy}/></label>
        <button type="button" className="outline-button" disabled={!!busy||altBusy} onClick={()=>void suggestAlt(candidate.mediaId,alt)}>{altBusy?"正在生成 Alt…":"生成 Alt"}</button>
      </div>
      {altError&&<p role="alert">{altError}</p>}
      <label className="check-label"><input type="checkbox" checked={confirmed} disabled={!!busy||!candidateLoaded} onChange={event=>setConfirmed(event.target.checked)}/>已核对外形、数量和可见细节</label>
    </div>}
    {error&&<p role="alert">{error}</p>}
    {candidate&&!canAdopt&&<p role="status">已选满 12 张图片，请先取消选用一张。</p>}
    {busy==="generate"&&<p role="status">正在生成候选图…</p>}
    <div className="image-optimize-actions">
      <button type="button" className={candidate?"outline-button":"primary"} disabled={!!busy||altBusy} onClick={()=>void generate()}>{candidate?"重新生成":"生成候选图"}</button>
      {candidate&&<button type="button" className="primary" disabled={!!busy||!confirmed||!candidateLoaded||!canAdopt||alt.trim().length<15} onClick={()=>void adopt()}>{busy==="adopt"?"正在采用…":"采用"}</button>}
    </div>
  </dialog>;
}
