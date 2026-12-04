"use client";
import { useEffect, useRef, useState } from "react";
import { ProductSourceReviewFields, SourceFindings, sourceRelationshipLabels } from "./product-source-preview";
import { ProductVisualEditor } from "./product-visual-editor";
import {
  api,
  ApiClientError,
  type ProductImportDetail,
  type ImportSourceReview,
  type ImportSourceFinding,
} from "./api";
const contentStatusLabel = {
  needs_facts: "缺少 CUC 事实",
  ready_to_generate: "待生成 SEO",
  stale: "SEO 已过期",
  generating: "SEO 处理中",
  ready: "SEO 草稿已生成",
  failed: "SEO 失败",
};

const statusLabel = {
  pending_review: "待审核",
  rejected: "已拒绝",
  draft_created: "已生成草稿",
};
export function ProductImportReview({token,importId,onClose,onCreateDraft,onOpenProduct}:{
  token:string;importId:string;onClose:()=>void;
  onCreateDraft:(item:ProductImportDetail)=>void;
  onOpenProduct:(item:ProductImportDetail)=>void;
}) {
  const [detail,setDetail]=useState<ProductImportDetail|null>(null);
  const [busy,setBusy]=useState(true);
  const [error,setError]=useState("");
  const [factEdit,setFactEdit]=useState<ImportSourceReview|null>(null);
  const [visualMediaId,setVisualMediaId]=useState<string|null>(null);
  const reviewDialog=useRef<HTMLDialogElement>(null);
  const reviewRequest=useRef(0);
  const original=detail?.originalSource;

  async function open(id:string) {
    const request=++reviewRequest.current;
    setFactEdit(null);setVisualMediaId(null);setBusy(true);setError("");
    try {
      const next=await api.productImport(token,id);
      if(request===reviewRequest.current)setDetail(next);
    } catch(error) {
      if(request===reviewRequest.current)setError(error instanceof ApiClientError&&error.status===404?"这条导入记录已删除或不存在。":(error as Error).message);
    } finally {
      if(request===reviewRequest.current)setBusy(false);
    }
  }

  useEffect(()=>{
    const dialog=reviewDialog.current;
    const trigger=document.activeElement instanceof HTMLElement?document.activeElement:null;
    dialog?.showModal();
    return()=>{dialog?.close();trigger?.focus({preventScroll:true});};
  },[]);
  useEffect(()=>{
    void open(importId);
    return()=>{reviewRequest.current++;};
  },[importId,token]);

  async function reject() {
    if(!detail)return;
    const request=reviewRequest.current;
    setBusy(true);setError("");
    try {
      await api.rejectProductImport(token,detail.importId);
      if(request===reviewRequest.current)await open(detail.importId);
    } catch(error) {
      if(request===reviewRequest.current){setError((error as Error).message);setBusy(false);}
    }
  }

  return <dialog ref={reviewDialog} className="import-review import-review-dialog" aria-labelledby="import-review-title"
      onCancel={event=>{event.preventDefault();onClose();}}>
      <div className="import-review-head">
        <h3 id="import-review-title">{detail?.optimized?.productName??detail?.title??"导入详情"}</h3>
        <div>{detail&&<span className="import-review-status">{detail.linkedContentReview==="approved_unapplied"?"已审核，待应用":statusLabel[detail.status]}</span>}<button type="button" onClick={onClose}>关闭</button></div>
      </div>
      <div className="import-review-body">
          {error&&<p className="import-review-error" role="alert">{error}</p>}
          {busy&&!detail&&<p role="status">加载中…</p>}
          {detail&&<div className="import-review-layout">
            <div className="import-review-main">
              <section className="import-review-card import-review-facts">
                <h4>CUC 审核资料
                  {detail.canEditFacts&&detail.reviewedSource.sourceReview&&!factEdit&&<button type="button" className="outline-button" onClick={()=>setFactEdit({
                    relationship:detail.reviewedSource.sourceReview!.relationship, title:detail.reviewedSource.title??"",
                    identityNote:detail.reviewedSource.sourceReview!.identityNote??"", internalReference:detail.reviewedSource.sourceReview!.internalReference??"", description:detail.reviewedSource.description??"",
                    factIds:detail.reviewedSource.sourceReview!.factIds,catalogLink:detail.reviewedSource.sourceReview!.catalogLink,
                  })}>编辑 CUC 事实</button>}
                </h4>
                {factEdit&&<div className="import-source-preview-body import-fact-edit">
                  <ProductSourceReviewFields token={token} review={factEdit} setReview={setFactEdit} evidence={detail.sourceEvidence??[]} disabled={busy}/>
                  <div className="toolbar">
                    <button type="button" className="outline-button" disabled={busy} onClick={()=>setFactEdit(null)}>取消</button>
                    <button type="button" className="primary" disabled={busy||!!factEdit.catalogLink&&!factEdit.catalogLink.basis.trim()||!factEdit.title.trim()||(factEdit.relationship==="same_item"&&!factEdit.identityNote.trim())} onClick={async()=>{
                      setBusy(true);setError("");
                      try {await api.editProductImportFacts(token,detail.importId,factEdit);await open(detail.importId);}
                      catch(error){setError((error as Error).message);}
                      finally{setBusy(false);}
                    }}>保存事实</button>
                  </div>
                </div>}
                {!factEdit&&detail.reviewedSource.sourceReview&&<div className="import-review-fields">
                  <label>与来源的关系<input readOnly value={sourceRelationshipLabels[detail.reviewedSource.sourceReview.relationship]}/></label>
                  <label>英文商品名<input readOnly value={detail.reviewedSource.title??""}/></label>
                  {detail.reviewedSource.sourceReview.identityNote&&<label className="wide">同款核对依据<input readOnly value={detail.reviewedSource.sourceReview.identityNote}/></label>}
                  {detail.reviewedSource.sourceReview.catalogLink&&<label className="wide">关联 CUC SKU 与范围<input readOnly value={[`SKU ${detail.reviewedSource.sourceReview.catalogLink.sku}`,detail.reviewedSource.sourceReview.catalogLink.variantSku,detail.reviewedSource.sourceReview.catalogLink.scope,detail.reviewedSource.sourceReview.catalogLink.basis].filter(Boolean).join(" · ")}/></label>}
                  {detail.reviewedSource.sourceReview.internalReference&&<label className="wide">CUC 事实依据<input readOnly value={detail.reviewedSource.sourceReview.internalReference}/></label>}
                  {detail.reviewedSource.description&&<label className="wide">英文商品说明<textarea readOnly value={detail.reviewedSource.description}/></label>}
                </div>}
                {!factEdit&&Object.keys(detail.reviewedSource.specifications).length>0&& <div className="import-review-fields">
                  {Object.entries(detail.reviewedSource.specifications).map(([key, value]) => (
                    <label key={key}>{key}<input readOnly value={value}/></label>
                  ))}
                </div>}
              </section>
              {!!detail.merchantRows&&<section className="import-review-card">
                <h4>Excel 实际规格 <small>{detail.merchantRows.rows.length} 条</small></h4>
                <p>{detail.merchantRows.rows.map(row=>`第 ${row.row} 行 · ${row.sku} · ${row.length} ${row.diameter} · $${(row.priceCents/100).toFixed(2)} · 库存 ${row.quantity??"未填写"}`).join("；")}</p>
                <dl><div><dt>管径单位</dt><dd>未确认</dd></div>{!detail.merchantRows.warehouseId&&<div><dt>库存仓库</dt><dd>未分配</dd></div>}</dl>
              </section>}
              {detail.previousOptimization&&<details className="import-review-evidence">
                <summary>上一次 SEO 结果</summary>
                <pre>{JSON.stringify(detail.previousOptimization,null,2)}</pre>
              </details>}
              {detail.optimized&&<section className="import-review-card">
                <h4>SEO 优化结果 <small>{detail.optimizationRuleVersion??"旧版规则"}</small></h4>
                <div className="import-review-fields">
                  <label className="wide">商品名称 / H1 <input readOnly value={detail.optimized.productName}/></label>
                  <label className="wide">SEO 标题 <input readOnly value={detail.optimized.seoTitle}/></label>
                  <label className="wide">Meta Description <textarea readOnly value={detail.optimized.metaDescription}/></label>
                  <label className="wide">URL Slug <input readOnly value={detail.optimized.slug}/></label>
                  <label className="wide">简短描述 <textarea readOnly value={detail.optimized.shortDescription}/></label>
                  <label className="wide">完整描述 <textarea readOnly value={detail.optimized.fullDescription}/></label>
                  <label>主要关键词 <input readOnly value={detail.optimized.primaryKeyword}/></label>
                  <label>次要关键词 <input readOnly value={detail.optimized.secondaryKeywords.join(", ")}/></label>
                </div>
                <div className="import-seo-preview"><strong>{detail.optimized.seoTitle}</strong><span>https://cucsupply.com/products/{detail.optimized.slug}</span><p>{detail.optimized.metaDescription}</p></div>
              </section>}
              {original&&<details className="import-review-evidence">
                <summary>原始来源资料</summary>
                <div className="import-review-fields">
                  <label className="wide">标题<input readOnly value={original.title ?? "—"}/></label>
                  {([ ["品牌", "brand"], ["型号", "model"], ["MPN", "mpn"], ["SKU", "sku"], ["条码 / UPC", "upc"] ] as const).map(([label, key]) => (
                    <label key={key}>{label}<input readOnly value={original[key] ?? "—"}/></label>
                  ))}
                  <label>来源售价<input readOnly value={original.price ?? detail.sourcePrice ?? "—"}/></label>
                  <label>币种<input readOnly value={original.currency ?? "—"}/></label>
                  <label className="wide">来源描述<textarea readOnly value={original.description ?? "—"}/></label>
                </div>
              </details>}
              {detail.reviewedSource.images.some(i => i.selected)&&<section className="import-review-card">
                <h4>参考图片</h4>
                <div className="import-reference-grid">
                  {detail.reviewedSource.images.filter(i => i.selected).map((i, n) => (
                    <div key={n}><a href={i.originalUrl ?? i.sourceUrl} target="_blank" rel="noreferrer">
                      <img src={i.originalUrl ?? i.sourceUrl} alt={`来源参考图 ${n + 1}`} loading="lazy" referrerPolicy="no-referrer"/>
                      <span>{i.aiGenerated ? "AI 处理图" : "来源参考图"}</span>
                    </a>{/^https:\/\/api\.cucsupply\.com\/v1\/media\/([a-f0-9-]{36})\/content$/.test(i.originalUrl??i.sourceUrl)&&<button type="button" onClick={()=>setVisualMediaId((i.originalUrl??i.sourceUrl).match(/\/media\/([^/]+)\/content$/)![1])}>图文排版</button>}</div>
                  ))}
                </div>
                {visualMediaId&&<div className="import-visual-workspace"><button type="button" onClick={()=>setVisualMediaId(null)}>关闭排版</button><ProductVisualEditor key={visualMediaId} token={token} importId={detail.importId} mediaId={visualMediaId}/></div>}
              </section>}
              {!!original?.variants?.length&&<details className="import-review-evidence">
                <summary>来源可选规格</summary>
                <div className="import-review-fields">
                  {original.variants.map((variant, index) => <label key={`${variant.optionName}-${variant.optionValue}-${index}`}>
                    {variant.optionName} · {variant.optionValue}{variant.selected ? "（当前规格）" : ""}
                    <input readOnly value={variant.price && variant.currency ? `${variant.currency} ${variant.price} · 来源参考价` : "—"}/>
                  </label>)}
                </div>
              </details>}
              {detail.reviewedSource.documents.length > 0 && <section className="import-review-card">
                <h4>参考文档</h4>
                {detail.reviewedSource.documents.map((d, n) => <p key={n}><a href={d.sourceUrl} target="_blank" rel="noreferrer">{d.title ?? "参考文档"}</a></p>)}
              </section>}
              {detail.normalizedSource&&Object.keys(detail.normalizedSource.specifications).length>0&&<details className="import-review-evidence"><summary>标准化来源规格</summary>
                <dl>{Object.entries(detail.normalizedSource.specifications).map(([key,value])=><div key={key}><dt>{key}</dt><dd>{value}</dd></div>)}</dl>
              </details>}
              <SourceFindings findings={(detail.source as {rawSource?:{findings?:ImportSourceFinding[]}}|null)?.rawSource?.findings??[]}/>
              <details className="import-review-evidence"><summary>原始来源与证据</summary><pre>{JSON.stringify(detail.source, null, 2)}</pre></details>
            </div>
            <aside className="import-review-side">
              <section className="import-review-card import-review-actions">
                <h4>审核操作</h4>
                {detail.contentStatus&&<p className="import-review-stage" role="status">{contentStatusLabel[detail.contentStatus]}{detail.contentStatus==="failed"&&detail.optimizationErrorCode&&` · ${detail.optimizationErrorCode}`}</p>}
                {detail.canRetrySeo&&<button type="button" disabled={busy} onClick={async()=>{
                  setBusy(true);setError("");
                  try {await api.retryProductImportSeo(token,detail.importId);await open(detail.importId);}
                  catch(error){setError((error as Error).message);}
                  finally{setBusy(false);}
                }}>{detail.contentStatus==="ready_to_generate"?"生成 SEO":"重试 SEO"}</button>}
                {detail.linkedContentReview==="pending"&&detail.optimizationStatus==="succeeded"&&<button type="button" disabled={busy} onClick={async()=>{
                  setBusy(true);setError("");
                  try {await api.approveLinkedImportSeo(token,detail.importId);await open(detail.importId);}
                  catch(error){setError((error as Error).message);}
                  finally{setBusy(false);}
                }}>确认 SEO 文案审核</button>}
                {detail.status === "pending_review" && <>{detail.reviewedSource.sourceReview?.catalogLink
                  ? <button className="primary" disabled={busy} onClick={()=>{onClose();onOpenProduct({...detail,productId:detail.reviewedSource.sourceReview!.catalogLink!.productId});}}>打开已关联的 CUC 商品</button>
                  : <button className="primary" disabled={busy||detail.optimizationStatus!=="succeeded"} onClick={() => { onClose(); onCreateDraft(detail); }}>审核并填写商品草稿</button>}<button disabled={busy} onClick={reject}>拒绝本次导入</button></>}
                {detail.productId && <button onClick={() => { onClose(); onOpenProduct(detail); }}>打开已生成的商品草稿</button>}
                {!!detail.duplicateSeoContent?.length&&<details className="import-review-evidence">
                  <summary>相似 SEO · {detail.duplicateSeoContent.length}</summary>
                  <ul>{detail.duplicateSeoContent.map((item,index)=><li key={index}>{item.sku}</li>)}</ul>
                </details>}
              </section>
              <details className="import-review-evidence import-review-source">
                <summary>来源信息</summary>
                <dl><div><dt>来源网站</dt><dd>{detail.sourceSite}</dd></div><div><dt>来源商品 ID</dt><dd>{detail.sourceProductId ?? "—"}</dd></div><div><dt>采集时间</dt><dd>{new Date(detail.capturedAt).toLocaleString("zh-CN")}</dd></div><div><dt>导入记录 ID</dt><dd>{detail.importId}</dd></div></dl>
                <a href={detail.sourceUrl} target="_blank" rel="noreferrer">打开来源商品页 ↗</a>
              </details>
            </aside>
          </div>}
      </div>
    </dialog>;
}
