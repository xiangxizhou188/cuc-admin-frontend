"use client";
import { useRef, useState } from "react";
import { api, type ImportSourcePreview, type ImportSourceReview, type ImportSourceFact, type ImportSourceFinding, type CatalogReview, type ApiProduct } from "./api";

export const sourceRelationshipLabels: Record<string,string> = {
  unconfirmed:"身份尚未确认",
  same_item:"已核实为同一商品",
  variant_reference:"仅作规格参考",
  competitor_reference:"仅作竞品参考",
};
type BatchRow={url:string;preview?:ImportSourcePreview;error?:string;importId?:string;review?:ImportSourceReview};
const emptyReview: ImportSourceReview = {title:"", description:"", relationship:"unconfirmed", identityNote:"", factIds:[]};
const warnings: Record<string,string> = {
  STRUCTURED_PRODUCT_SCOPE_UNCONFIRMED:"结构化数据的商品或规格归属不明确，相关规格暂不能采用。",
  STRUCTURED_PRODUCT_MISSING:"来源页未提供可读取的商品结构化数据。",
  TITLE_MEASUREMENT_CONFLICT:"两个来源标题中的尺寸有冲突，请先核对商品规格。",
  TITLE_DIFFERENCE:"页面标题与结构化标题不同，请核对商品身份。",
  PRICE_DIFFERENCE:"来源页面与结构化数据的参考售价不同，两项均已保留。",
  SPECIFICATION_CONFLICT:"部分规格有冲突，已保留各来源值。",
  SPECIFICATION_LIMIT:"来源规格超出预览范围，已保留可显示的部分。",
  SPECIFICATIONS_MISSING:"未读取到规格表，可核对后填写 CUC 资料。",
};
export function ProductSourceReviewFields({token,review,setReview,evidence,disabled}:{
  token:string;review:ImportSourceReview;setReview:(review:ImportSourceReview)=>void;evidence:ImportSourceFact[];disabled:boolean;
}) {
  const [catalogQuery,setCatalogQuery]=useState("");
  const [catalogMatches,setCatalogMatches]=useState<ApiProduct[]>([]);
  const [catalog,setCatalog]=useState<CatalogReview|null>(null);
  const [catalogBusy,setCatalogBusy]=useState(false);
  const [catalogError,setCatalogError]=useState("");
  const link=review.catalogLink;
  const activeCatalog=catalog?.id===link?.productId?catalog:null;
  const variant=activeCatalog?.variants.find(item=>item.id===link?.variantId);
  const family=Boolean(activeCatalog?.variants.length&&!variant)||link?.scope==="family"&&!link.variantId;
  const canConfirmSource=review.relationship==="same_item"&&!family;
  const ordinary=evidence.filter(fact=>fact.selectable);
  async function searchCatalog() {
    setCatalogBusy(true);setCatalogError("");
    try {const matches=await api.searchReviewCatalog(token,catalogQuery.trim());setCatalogMatches(matches);if(!matches.length)setCatalogError("未找到匹配的 CUC 商品。");}
    catch(error){setCatalogError((error as Error).message);}
    finally{setCatalogBusy(false);}
  }
  async function chooseCatalog(id:string,preserve=false) {
    setCatalogBusy(true);setCatalogError("");
    try {
      const item=await api.reviewCatalogProduct(token,id);
      setCatalog(item);setCatalogMatches([]);
      if(!preserve)setReview({...review,title:item.name.slice(0,100),factIds:[],catalogLink:{productId:id,sku:item.sku,scope:item.variants.length?"family":"single",factKeys:[],basis:""}});
    } catch(error){setCatalogError((error as Error).message);}
    finally{setCatalogBusy(false);}
  }
  const catalogFacts=activeCatalog ? [...new Map([...activeCatalog.facts,...(variant?.facts??[])].map(item=>[item.key,item])).values()] : [];
  const catalogSelectable=catalogFacts.filter(fact=>fact.selectable);
  return <fieldset className="import-source-review-fields" disabled={disabled}>
        <legend>CUC 商品资料</legend>
        <details className="import-source-disclosure" open={Boolean(link)}>
          <summary>关联现有商品</summary>
          <div className="toolbar">
            <label>按商品名或 SKU 搜索<input value={catalogQuery} onChange={event=>setCatalogQuery(event.target.value)}/></label>
            <button type="button" className="outline-button" disabled={catalogBusy||!catalogQuery.trim()} onClick={()=>void searchCatalog()}>搜索商品</button>
          </div>
          {catalogError&&<p role="alert">{catalogError}</p>}
          {catalogMatches.length>0&&<ul>{catalogMatches.map(item=><li key={item.id}><button type="button" className="outline-button" disabled={catalogBusy} onClick={()=>void chooseCatalog(item.id)}>{item.sku} · {item.name}</button></li>)}</ul>}
          {link&&<div className="import-review-fields import-catalog-fields">
            <p className="wide">已关联 {link.sku??link.productId}{link.variantSku?` · ${link.variantSku}`:""}</p>
            {!activeCatalog&&<button type="button" className="outline-button" disabled={catalogBusy} onClick={()=>void chooseCatalog(link.productId,true)}>查看 CUC 商品资料</button>}
            <button type="button" className="outline-button" disabled={catalogBusy} onClick={()=>{setCatalog(null);setReview({...review,factIds:[],catalogLink:undefined});}}>取消关联</button>
            {!!activeCatalog?.variants.length&&<label className="wide">适用范围<select value={link.variantId??""} onChange={event=>setReview({...review,factIds:[],catalogLink:{...link,scope:event.target.value?"variant":"family",variantId:event.target.value||null,factKeys:[]}})}>
              <option value="">父商品共有事实</option>
              {activeCatalog.variants.map(item=><option key={item.id} value={item.id}>{item.sku} · {item.title}</option>)}
            </select></label>}
            <label className="wide">确认依据及适用范围<input value={link.basis} onChange={event=>setReview({...review,catalogLink:{...link,basis:event.target.value}})} maxLength={500}/></label>
            {!!catalogFacts.length&&<div className="wide">
              <p>现有 CUC 属性</p>
              {!!catalogSelectable.length&&<button type="button" className="outline-button" onClick={()=>setReview({...review,catalogLink:{...link,factKeys:catalogSelectable.slice(0,60).map(fact=>fact.key)}})}>确认本范围内的普通 CUC 属性</button>}
              <div className="import-source-facts">{catalogFacts.map(fact=><div key={fact.key}>
                {fact.selectable?<label><input type="checkbox" checked={link.factKeys.includes(fact.key)} onChange={event=>setReview({...review,catalogLink:{...link,factKeys:event.target.checked?[...link.factKeys,fact.key]:link.factKeys.filter(key=>key!==fact.key)}})}/>{fact.key} · {fact.value}</label>:<span>{fact.key} · {fact.value}</span>}
                {!fact.selectable&&<small>需另行核对或限定到具体规格</small>}
              </div>)}</div>
            </div>}
          </div>}
        </details>
        <div className="import-review-fields import-source-entry">
          <label>来源关系<select value={review.relationship} onChange={event=>setReview({...review,relationship:event.target.value,factIds:[]})}>{Object.entries(sourceRelationshipLabels).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
          <label>英文商品名<input value={review.title} onChange={event=>setReview({...review,title:event.target.value})} maxLength={100}/></label>
          {review.relationship==="same_item"&&<label className="wide">同款依据<input value={review.identityNote} onChange={event=>setReview({...review,identityNote:event.target.value})} maxLength={500}/></label>}
          <label className="wide">规格依据（可选）<input value={review.internalReference??""} onChange={event=>setReview({...review,internalReference:event.target.value})} maxLength={500}/></label>
          <label className="wide">英文商品说明（可选）<textarea value={review.description} onChange={event=>setReview({...review,description:event.target.value})} maxLength={4000}/></label>
        </div>
        {evidence.length>0&&<details className="import-source-disclosure" open={canConfirmSource}>
          <summary>来源规格 <span>{evidence.length}</span></summary>
          {canConfirmSource&&ordinary.length>0&&<button type="button" className="outline-button" onClick={()=>setReview({...review,factIds:ordinary.slice(0,60).map(fact=>fact.id)})}>确认可用来源规格</button>}
          <table className="import-source-specs"><thead><tr><th scope="col">字段</th><th scope="col">来源值</th></tr></thead><tbody>
            {evidence.map(fact=><tr key={fact.id}><th scope="row">
              {canConfirmSource&&fact.selectable
                ? <label><input type="checkbox" checked={review.factIds.includes(fact.id)} onChange={event=>setReview({...review,factIds:event.target.checked?[...review.factIds,fact.id]:review.factIds.filter(id=>id!==fact.id)})}/>{fact.rawName}</label>
                : fact.rawName}
            </th><td>{fact.rawValue}</td></tr>)}
          </tbody></table>
          <details className="import-source-locations"><summary>证据位置</summary>
            <dl>{evidence.map(fact=><div key={fact.id}><dt>{fact.rawName}</dt><dd>{fact.location}</dd></div>)}</dl>
          </details>
        </details>}
      </fieldset>;
}

const findingLabels:Record<string,string>={
  visible_title_vs_json_ld_name:"可见标题与 JSON-LD 名称差异",
  different_title_measurements:"两个来源标题的规格数值不同",
  different_values_for_same_source_field:"同一来源字段有不同值",
  duplicate_unit_cleaned_without_confirming_scope:"已清理重复单位，字段适用范围待核实",
  equivalent_length_units:"长度换算一致",
  different_lengths_in_title_and_specification:"标题和规格表的长度不同",
  single_diameter_vs_pair:"单一外径的所属管路待核实",
  possible_rounding_single_diameter_vs_pair:"可能存在舍入，所属管路待核实",
  single_diameter_scope_unresolved:"单一外径的所属管路待核实",
  named_pipe_diameter_outside_title_pair:"已标明管路的外径与标题组合不一致",
  visible_offer_vs_structured_offer:"两个来源位置的参考价不同",
};
export function SourceFindings({findings,notes=[],structuredTitle}:{findings:ImportSourceFinding[];notes?:string[];structuredTitle?:string|null}) {
  if(!findings.length&&!notes.length&&!structuredTitle) return null;
  const fields:Record<string,string>={outer_diameter:"外径",length:"长度",wall_thickness:"壁厚",title:"标题",price:"参考价"};
  const impacts:Record<string,string>={blocks_fact:"待核实",blocks_source_identity:"暂缓采用",review_only:"参考",none:"一致"};
  return <details className="import-source-disclosure">
    <summary>来源核对 {!!findings.length&&<span>{findings.length}</span>}</summary>
    {findings.map((finding,index)=><div className="import-source-finding" key={index}>
      <p><strong>{fields[finding.field]??finding.field}</strong><span>{impacts[finding.impact]}</span></p>
      <p>{findingLabels[finding.reason]??finding.reason}</p>
      <details className="import-source-locations"><summary>原始证据</summary>
        <small>{finding.scope.sourceProductId??finding.scope.sourceUrl} · {finding.scope.owner==="source_variant"?"当前来源规格":"来源商品"}</small>
        <ul>{finding.values.map((item,i)=><li key={i}>{item.location} · {item.rawValue} → {Array.isArray(item.normalizedValue)?`${item.normalizedValue.join(" / ")} in`:item.normalizedValue}</li>)}</ul>
      </details>
    </div>)}
    {structuredTitle&&<p>结构化标题 · {structuredTitle}</p>}
    {!!notes.length&&<ul>{notes.map(note=><li key={note}>{warnings[note]??note}</li>)}</ul>}
  </details>;
}

export function ProductSourcePreview({token,onImported}:{token:string;onImported:(id:string)=>void}) {
  const [url,setUrl]=useState("");
  const [preview,setPreview]=useState<ImportSourcePreview|null>(null);
  const [review,setReview]=useState(emptyReview);
  const [busy,setBusy]=useState<"preview"|"capture"|"duplicate"|"import"|null>(null);
  const [error,setError]=useState("");
  const [batchInput,setBatchInput]=useState("");
  const [batch,setBatch]=useState<BatchRow[]>([]);
  const [batchBusy,setBatchBusy]=useState(false);
  const [batchUrl,setBatchUrl]=useState<string|null>(null);
  const [duplicate,setDuplicate]=useState<{exactSourceMatch:boolean;candidates:{importId:string;reason:string}[]}|null>(null);
  const submission=useRef<{key:string;review:string}|null>(null);
  const captureFile=useRef<HTMLInputElement>(null);
  const candidate=preview?.candidates[preview.selectedCandidate];
  const source=candidate?.extracted;
  const supplierImages=source?.images.filter(item=>/^https:\/\/(?:[a-z0-9-]+\.)*(?:media-amazon\.com|vevorstatic\.com|thdstatic\.com|supplyhouse\.com)\//i.test(item.sourceUrl))??[];
  const sourceImage=supplierImages[0];
  const canSubmit=(!review.catalogLink||!!review.catalogLink.basis.trim())&&!!candidate && !!review.title.trim() && (review.relationship!=="same_item"||!!review.identityNote.trim()) && !duplicate?.exactSourceMatch;
  async function load() {
    setBusy("preview"); setBatchUrl(null); setPreview(null); setReview(emptyReview); setDuplicate(null); setError(""); submission.current=null;
    try {setPreview(await api.previewImportSource(token,url.trim()));}
    catch(error) {setError((error as Error).message);}
    finally {setBusy(null);}
  }
  async function loadBatch(rows:string[], replace:boolean) {
    setBatchBusy(true);setError("");
    setBatch(current=>replace?rows.map(url=>({url})):current.map(row=>rows.includes(row.url)?{url:row.url}:row));
    try {
      for (const url of rows) {
        let result:BatchRow;
        try {result={url,preview:await api.previewImportSource(token,url)};}
        catch(error) {result={url,error:(error as Error).message};}
        setBatch(current=>current.map(row=>row.url===url?result:row));
      }
    } finally {setBatchBusy(false);}
  }
  function openBatchRow(row:BatchRow) {
    if (!row.preview) return;
    if(batchUrl===row.url) return;
    setBatchUrl(row.url);setPreview(row.preview);setUrl(row.url);setReview(row.review??emptyReview);
    setError("");setDuplicate(null);submission.current=null;
  }
  async function loadExtension(file:File|undefined) {
    if(!file) return;
    setBusy("capture");setError("");
    try {
      if(file.size>1_000_000)throw new Error("采集文件不能超过 1 MB。");
      const result=await api.previewExtensionCapture(token,await file.text());
      setBatchUrl(null);setPreview(result);setUrl(result.rawSource.sourceUrl);
      setReview(emptyReview);
      setDuplicate(null);submission.current=null;
    }catch(error){setError((error as Error).message);}
    finally{setBusy(null);}
  }
  async function check() {
    if(!candidate) return;
    setBusy("duplicate"); setError("");
    try {setDuplicate(await api.checkImportSource(token,candidate.normalized));}
    catch(error) {setError((error as Error).message);}
    finally {setBusy(null);}
  }
  async function save() {
    if(!preview||!canSubmit) return;
    const body=JSON.stringify(review);
    if(submission.current?.review!==body) submission.current={key:crypto.randomUUID(),review:body};
    setBusy("import"); setError("");
    try {
      const {importId}=await api.importSourceDraft(token,preview,review,submission.current.key);
      if (batchUrl) {
        setBatch(current=>current.map(row=>row.url===batchUrl?{...row,importId}:row));
        setPreview(null);setBatchUrl(null);
      } else onImported(importId);
    }
    catch(error) {setError((error as Error).message);}
    finally {setBusy(null);}
  }
  return <section className="import-list-panel import-source-preview">
    <h3>链接预览与导入</h3>
    <form className="import-source-form" onSubmit={event=>{event.preventDefault();if(!busy&&!batchBusy)void load();}}>
      <label>商品详情页链接<input type="url" required value={url} disabled={!!busy} onChange={event=>{setUrl(event.target.value);setBatchUrl(null);setPreview(null);setDuplicate(null);setError("");}} placeholder="https://…"/></label>
      <button type="submit" className="primary" disabled={!!busy||batchBusy||!url.trim()}>{busy==="preview"?"正在预览…":"预览链接"}</button>
    </form>
    <div className="import-source-file">
      <button type="button" className="outline-button" disabled={!!busy||batchBusy} onClick={()=>captureFile.current?.click()}>{busy==="capture"?"正在读取文件…":"导入插件采集文件"}</button>
      <input ref={captureFile} type="file" hidden accept=".json,application/json" disabled={!!busy||batchBusy} onChange={event=>{const file=event.target.files?.[0];event.target.value="";void loadExtension(file);}}/>
    </div>
    <details className="import-preview-batch">
      <summary>批量预览</summary>
      <form className="import-source-form" onSubmit={event=>{
        event.preventDefault();
        const urls=[...new Set(batchInput.split(/\r?\n/).map(line=>line.trim()).filter(Boolean))];
        if (!urls.length||urls.length>10) {setError("请输入 1 到 10 个商品链接，每行一个。");return;}
        if(!batchBusy&&!busy)void loadBatch(urls,true);
      }}>
        <label>每行一个链接（最多 10 个）<textarea value={batchInput} disabled={batchBusy||!!busy} onChange={event=>setBatchInput(event.target.value)} rows={3}/></label>
        <button type="submit" className="outline-button" disabled={batchBusy||!!busy||!batchInput.trim()}>{batchBusy?"正在预览…":"预览批次"}</button>
      </form>
      {batch.length>0&&<ul className="import-preview-batch-list">
        {batch.map(row=><li key={row.url}>
          <span>{row.preview?.candidates[row.preview.selectedCandidate]?.extracted.title??row.url}</span>
          {row.importId?<button type="button" className="outline-button" disabled={batchBusy||!!busy} onClick={()=>onImported(row.importId!)}>查看审核</button>
            : row.preview?<button type="button" className="outline-button" disabled={!!busy} onClick={()=>openBatchRow(row)}>核对</button>
            : row.error?<><small>{row.error}</small><button type="button" className="outline-button" disabled={batchBusy||!!busy} onClick={()=>void loadBatch([row.url],false)}>重试预览</button></>
            : <small>等待预览</small>}
        </li>)}
      </ul>}
    </details>
    {error&&<p role="alert">{error}</p>}
    {preview&&candidate&&source&&<div className="import-source-preview-body import-source-result">
      <section className="import-source-product">
        <h4>来源商品</h4>
        <div className="import-source-identity">
          {sourceImage&&<img src={sourceImage.sourceUrl} alt={sourceImage.alt??""} width={88} height={88} loading="lazy" referrerPolicy="no-referrer"/>}
          <div>
            <p className="import-source-title">{source.title}</p>
            <p className="import-source-meta">{[source.brand,source.model,source.sourceProductId].filter(Boolean).join(" · ")}</p>
            {source.price&&source.currency&&<p className="import-source-meta">来源参考价 {source.currency} {source.price}</p>}
            <a href={preview.rawSource.sourceUrl} target="_blank" rel="noreferrer">查看原商品 <span aria-hidden="true">↗</span></a>
          </div>
        </div>
        <SourceFindings findings={preview.rawSource.findings??[]} notes={candidate.warnings}
          structuredTitle={preview.rawSource.structuredTitle!==source.title?preview.rawSource.structuredTitle:null}/>
        {(source.description||source.images.length>0||source.documents.length>0)&&<details className="import-source-disclosure">
          <summary>描述与图片 {!!source.images.length&&<span>{source.images.length} 张</span>}</summary>
          {source.description&&<p>{source.description}</p>}
          {!!source.images.length&&<div className="import-source-gallery">{source.images.map((item,index)=><a key={index} href={item.sourceUrl} target="_blank" rel="noreferrer" aria-label={`查看来源图 ${index+1}`}>
            {supplierImages.includes(item)?<img src={item.sourceUrl} alt={item.alt??""} width={56} height={56} loading="lazy" referrerPolicy="no-referrer"/>:`图片 ${index+1}`}
          </a>)}</div>}
          {source.documents.map((item,index)=><p key={index}><a href={item.sourceUrl} target="_blank" rel="noreferrer">{item.title||`来源文件 ${index+1}`} <span aria-hidden="true">↗</span></a></p>)}
        </details>}
      </section>
      <ProductSourceReviewFields token={token} review={review} setReview={next=>{
        setReview(next);
        if(batchUrl)setBatch(current=>current.map(row=>row.url===batchUrl?{...row,review:next}:row));
      }} evidence={candidate.evidence} disabled={!!busy}/>
      <div className="import-source-actions">
        {duplicate&&<p role="status">{duplicate.exactSourceMatch?"此来源已有导入记录":duplicate.candidates.length?`可能重复 ${duplicate.candidates.length} 条`:"未找到相同来源记录"}</p>}
        <div>
          <button type="button" className="outline-button" disabled={!!busy} onClick={()=>void check()}>{busy==="duplicate"?"正在查重…":"查重"}</button>
          <button type="button" className="primary" disabled={!!busy||!canSubmit} onClick={()=>void save()}>{busy==="import"?"正在提交…":"提交审核"}</button>
        </div>
      </div>
    </div>}
  </section>;
}
