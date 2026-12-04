"use client";

import { useEffect, useRef, useState } from "react";
import { api, ApiClientError } from "./api";
import { VISUAL_RULES } from "../../backend/shared/product-visual";
import { changeImagePlanRole, resolveImagePlan, type ProductImagePlan } from "../shared/product-image-plan";

const errors:Record<string,string>={
  INVALID_SOURCE_URL:"请填写 VEVOR 或 Amazon 美国站商品详情链接。",
  SOURCE_UNAVAILABLE:"来源页面暂时不可读，可以稍后重试。",
  SOURCE_AMAZON_ACCESS_FAILED:"Amazon 暂时拒绝或限制了页面访问，可以稍后重试，或使用 Chrome 插件采集。",
  SOURCE_AMAZON_ASIN_MISMATCH:"Amazon 返回了其他规格，请打开来源商品，选中正确规格后复制链接。",
  SOURCE_PRODUCT_UNCLEAR:"来源未提供唯一可识别的商品资料。",
  SOURCE_IMAGE_MISSING:"没有读到可处理的来源商品图。",
};

export function ProductCaptureTasks({token,onClose,onImported}:{token:string;onClose:()=>void;onImported:(existing:boolean)=>void}) {
  const dialog=useRef<HTMLDialogElement>(null);
  const [sourceUrl,setSourceUrl]=useState("");
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");

  useEffect(()=>{
    const element=dialog.current;
    element?.showModal();
    return()=>element?.close();
  },[]);

  async function begin(){
    setBusy(true);
    setError("");
    try{
      const result=await api.importProductLink(token,sourceUrl.trim());
      onImported(result.existing);
    }catch(error){
      setError(error instanceof ApiClientError ? errors[error.code]??error.message : error instanceof Error ? error.message : "采集请求失败。");
    }finally{
      setBusy(false);
    }
  }

  return <dialog ref={dialog} className="capture-task-panel" aria-labelledby="product-capture-title" onCancel={event=>{event.preventDefault();if(!busy)onClose();}}>
      <div className="capture-dialog-heading">
        <h3 id="product-capture-title">商品采集</h3>
        <button type="button" className="outline-button" aria-label="关闭商品采集" disabled={busy} onClick={onClose}>关闭</button>
      </div>
      <form onSubmit={event=>{event.preventDefault();void begin();}} className="import-review-fields">
        <label className="wide">来源商品链接 <input type="url" required disabled={busy} value={sourceUrl} onChange={event=>setSourceUrl(event.target.value)} placeholder="粘贴商品详情页链接"/></label>
        <div className="wide"><button className="primary" type="submit" disabled={busy||!sourceUrl.trim()}>{busy?"正在采集并优化 SEO…":"采集并导入"}</button></div>
      </form>
      {error&&<p role="alert">{error}</p>}
  </dialog>;
}

export function CaptureSourceGallery({images,generated,selected,onToggle,plans,onPlan}:{images:string[];generated?:Set<string>;selected?:string[];onToggle?:(url:string)=>void;plans?:Record<string,ProductImagePlan>;onPlan?:(url:string,plan:ProductImagePlan)=>void}) {
  if (!images.length) return null;
  return <details className="capture-source-gallery" open={generated?true:undefined}>
    <summary>已采集 {images.length} 张来源图</summary>
    <div className="capture-thumbnails" data-planning={Boolean(onPlan)}>
      {images.map((url,index)=>{const plan=resolveImagePlan(plans?.[url]);return <div key={url}>
        <a href={url} target="_blank" rel="noreferrer" aria-label={`查看来源图 ${index+1}`}><img src={url} alt={`来源图 ${index+1}`} loading="lazy" referrerPolicy="no-referrer"/></a>
        {(onToggle||generated?.has(url))&&<label className="capture-source-toggle"><input type="checkbox" checked={generated?.has(url)||selected?.includes(url)||false} disabled={generated?.has(url)} onChange={()=>onToggle?.(url)}/>{generated?.has(url)?"已处理":`选择图 ${index+1}`}</label>}
        {selected?.includes(url)&&onPlan&&<div className="capture-source-plan"><label>用途<select value={plan.role} onChange={e=>onPlan(url,changeImagePlanRole(plan,e.target.value as ProductImagePlan["role"]))}>{VISUAL_RULES.roles.map(role=><option key={role} value={role}>{({catalog:"目录主图",hero:"完整产品",detail:"部件细节",specification:"规格参数",construction:"结构图",included:"包装内容",application:"用途展示"})[role]}</option>)}</select></label><label>图片重点<textarea rows={2} maxLength={250} value={plan.question} onChange={e=>onPlan(url,{...plan,question:e.target.value,questionEdited:true})}/></label></div>}
      </div>;})}
    </div>
  </details>;
}
