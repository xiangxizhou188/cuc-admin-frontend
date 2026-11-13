"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api, ApiClientError, type ApiWarehouse, type ProductCaptureTask } from "./api";
import { conflictingCopperRows, parseCopperWorkbook, parseCopperWorkbookSource, type CopperRow } from "./copper-workbook";
import { VISUAL_RULES } from "../../backend/shared/product-visual";
import { changeImagePlanRole, resolveImagePlan, type ProductImagePlan } from "../shared/product-image-plan";

const statuses:Record<string,string>={queued:"排队中",capturing:"正在采集",generating_image:"正在生成 AI 图",image_review:"待确认 AI 图",optimizing:"正在优化 SEO",ready:"已进入商品审核",duplicate:"发现已有导入",failed:"处理失败"};
const maxCaptureImages=12;
const errors:Record<string,string>={
  INVALID_SOURCE_URL:"请填写 VEVOR 或 Amazon 美国站商品详情链接。",SOURCE_UNAVAILABLE:"来源页面暂时不可读，可以稍后重试。",
  SOURCE_AMAZON_ACCESS_FAILED:"Amazon 暂时拒绝或限制了页面访问，可以稍后重试，或使用 Chrome 插件采集。",
  SOURCE_AMAZON_ASIN_MISMATCH:"Amazon 返回了其他规格，请打开来源商品，选中正确规格后复制链接。",
  SOURCE_PRODUCT_UNCLEAR:"来源未提供唯一可识别的商品资料。",SOURCE_SPEC_NOT_MATCHED:"来源的长度和管径组合与本次有效规格不匹配。",
  SOURCE_IMAGE_MISSING:"没有读到可处理的来源商品图。",MERCHANT_SKU_EXISTS:"本次 Excel 中有 SKU 已在商品库。请先核对已有商品。",
  MERCHANT_TASK_EXISTS:"本批 SKU 已在其他采集任务中，请先核对任务列表。",
  CAPTURE_TASK_EXISTS:"此来源已经有采集任务，请查看任务列表。",IMAGE_REVIEW_REQUIRED:"请对照两张图并填写描述实际商品的 Alt。",
  GALLERY_IMAGE_FAILED:"部分附图生成失败。已生成的候选图仍可审核，可重新选择失败的来源图。",
  INVALID_GALLERY_SELECTION:"请选择尚未处理的来源图。每个商品最多采用 12 张图片。",
  VISUAL_PLAN_REQUIRED:"请检查所选图片的用途与图片重点。",
  CAPTURE_ALT_FAILED:"暂时无法生成图片 Alt，请重试或手动填写。",
  CAPTURE_ALT_QUOTA_EXHAUSTED:"AI 服务额度不足，无法生成 Alt。可以先手动填写。",
  CAPTURE_ALT_RATE_LIMITED:"AI 服务请求过多，请稍后重试或手动填写。",
  TASK_START_FAILED:"任务未能启动，可以重试。",AI_IMAGE_FAILED:"AI 图片生成失败。",CAPTURE_FAILED:"上次任务处理失败。",
};
function displayError(error:unknown) {
  return error instanceof ApiClientError ? errors[error.code]??error.message : error instanceof Error ? error.message : "采集请求失败。";
}

export function ProductCaptureTasks({token,visible,onOpenImport,onImportReady}:{token:string;visible:boolean;onOpenImport:(id:string)=>void;onImportReady:()=>void}) {
  const [tasks,setTasks]=useState<ProductCaptureTask[]|null>(null);
  const [warehouses,setWarehouses]=useState<ApiWarehouse[]>([]);
  const [rows,setRows]=useState<CopperRow[]>([]);
  const [mode,setMode]=useState<"excel"|"link">("excel");
  const [sourceUrl,setSourceUrl]=useState("");
  const [workbookUrl,setWorkbookUrl]=useState("");
  const fromExcel=mode==="excel";
  const [selectedWarehouseId,setSelectedWarehouseId]=useState<string|null>(null);
  const warehouseId=selectedWarehouseId??warehouses[0]?.id??"";
  const [exclude,setExclude]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [duplicate,setDuplicate]=useState<string|null>(null);
  const [startedTask,setStartedTask]=useState<string|null>(null);
  const started=tasks?.find(task=>task.id===startedTask);
  const conflicts=conflictingCopperRows(rows);

  const seenReady=useRef(new Set<string>());
  const acceptTasks=useCallback((next:ProductCaptureTask[])=>{
    setTasks(next.filter(task=>task.status!=="import_removed"));
    const newlyReady=next.filter(task=>task.status==="ready"&&task.importId&&!seenReady.current.has(task.importId));
    if (!newlyReady.length) return;
    for (const task of newlyReady) seenReady.current.add(task.importId!);
    onImportReady();
  },[onImportReady]);
  async function refresh() {acceptTasks((await api.captureTasks(token)).tasks);}
  useEffect(()=>{
    let active=true;
    let timeout:ReturnType<typeof setTimeout>;
    async function poll(){
      try {
        const result=await api.captureTasks(token);
        if(!active)return;
        acceptTasks(result.tasks);
        if (visible || result.tasks.some(task=>["queued","capturing","generating_image","optimizing"].includes(task.status)))
          timeout=setTimeout(poll,4000);
      }catch(error){if(active){setError(displayError(error));timeout=setTimeout(poll,4000);}}
    }
    void poll();
    if(visible)void api.warehouses(token).then(items=>{if(active)setWarehouses(items.filter(item=>item.isActive));}).catch(()=>{});
    return()=>{active=false;clearTimeout(timeout);};
  },[acceptTasks,visible,token]);

  async function openWorkbook(file:File|undefined){
    setRows([]);setWorkbookUrl("");setExclude(false);setError("");
    if(!file)return;
    if(!/\.xlsx$/i.test(file.name)||file.size>2_000_000){setError("请选择不超过 2 MB 的 .xlsx 文件。");return;}
    setBusy(true);
    try{
      const {readSheet}=await import("read-excel-file/browser");
      const data=await readSheet(file,1);
      const workbookRows=parseCopperWorkbook(data);
      setWorkbookUrl(parseCopperWorkbookSource(data,workbookRows));
      setRows(workbookRows);
    }catch(error){setError(displayError(error));}
    finally{setBusy(false);}
  }
  async function begin(){
    setBusy(true);setError("");setDuplicate(null);setStartedTask(null);
    try{
      const result=await api.startCaptureTask(token,fromExcel
        ? {sourceUrl:workbookUrl,rows,currency:"USD",warehouseId:warehouseId||null,excludeConflicts:exclude}
        : {mode:"link",sourceUrl});
      setDuplicate(result.duplicateImportId);
      if(result.task&&result.task.status!=="import_removed"){
        const task=result.task;
        setStartedTask(task.id);
        setTasks(current=>[task,...(current??[]).filter(item=>item.id!==task.id)]);
      }
      await refresh();
    }catch(error){setError(displayError(error));}
    finally{setBusy(false);}
  }
  return <section className="capture-task-panel" hidden={!visible}>
      <p className="capture-description">支持 VEVOR 和 Amazon 美国站的双管铜管商品。先处理主图，按用途选择附图，审核后采用。</p>
      <form onSubmit={event=>{event.preventDefault();void begin();}} className="import-review-fields">
        <label className="wide">采集方式 <select value={mode} disabled={busy} onChange={event=>{setMode(event.target.value==="link"?"link":"excel");setRows([]);setWorkbookUrl("");setExclude(false);setError("");setDuplicate(null);setStartedTask(null);}}><option value="excel">Excel 采集</option><option value="link">链接采集</option></select></label>
        {fromExcel ? <>
        <label>商品 Excel <input type="file" accept=".xlsx" disabled={busy} onChange={event=>void openWorkbook(event.target.files?.[0])}/></label>
        <label>库存归属仓库（可选） <select value={warehouseId} onChange={event=>setSelectedWarehouseId(event.target.value)}>{warehouses.map(w=><option key={w.id} value={w.id}>{w.name}</option>)}<option value="">保留数量，待审核分配</option></select></label>
        {!!rows.length&&<div className="wide capture-row-table"><table><thead><tr><th>Excel 行</th><th>SKU</th><th>长度</th><th>管径组合</th><th>零售价（USD）</th><th>库存</th></tr></thead><tbody>{rows.map(row=><tr key={row.row}><td>{row.row}</td><td>{row.sku}{conflicts.includes(row)?"（冲突）":""}</td><td>{row.length}</td><td>{row.diameter}</td><td>{(row.priceCents/100).toFixed(2)}</td><td>{row.quantity??"未填写"}</td></tr>)}</tbody></table></div>}
        {!!conflicts.length&&<label className="wide capture-check"><input type="checkbox" checked={exclude} onChange={event=>setExclude(event.target.checked)}/>本批暂不导入冲突行 {conflicts.map(row=>row.row).join("、")}，继续其余规格</label>}
        </> : <label className="wide">来源商品链接 <input type="url" required value={sourceUrl} onChange={event=>setSourceUrl(event.target.value)} placeholder="粘贴 VEVOR 或 Amazon 商品链接"/></label>}
        <div className="wide"><button className="primary" type="submit" disabled={busy||(fromExcel ? !workbookUrl||rows.length===conflicts.length||(!!conflicts.length&&!exclude) : !sourceUrl.trim())}>{busy?"处理中…":"开始采集"}</button>
          {started&&<p className="capture-record-note" role="status">{started.status==="failed"&&!started.canRetry
            ? "任务失败，重试次数已用完。"
            : `${statuses[started.status]}，详情见下方采集记录。`}</p>}
        </div>
      </form>
      {error&&<p role="alert">{error}</p>}
      {duplicate&&<p role="status">这个来源已在商品导入列表中。<button type="button" className="outline-button" onClick={()=>onOpenImport(duplicate)}>查看已有记录</button></p>}
      {tasks?.length ? <section className="capture-task-list" aria-labelledby="capture-records-heading">
        <h3 id="capture-records-heading">采集记录</h3>
        {tasks.map(task=><article key={task.id}>
          <div className="capture-record-header">
            <div className="capture-record-meta">
              <h4 data-status={task.status}>{statuses[task.status]??task.status}</h4>
              <span>{task.rowCount ? `${task.rowCount} 条规格` : "链接采集"}</span>
            </div>
            <div className="capture-record-actions">
              <a href={task.sourceUrl} target="_blank" rel="noreferrer">查看来源商品</a>
              {task.importId&&<button type="button" className="outline-button" onClick={()=>onOpenImport(task.importId!)}>查看审核记录</button>}
              {task.canRetry&&<button className="outline-button" type="button" disabled={busy} onClick={async()=>{setBusy(true);setError("");try{await api.retryCaptureTask(token,task.id);await refresh();}catch(error){setError(displayError(error));}finally{setBusy(false);}}}>重试失败步骤</button>}
            </div>
          </div>
          {!!task.excludedRows.length&&<p className="capture-record-note">暂不导入 Excel 第 {task.excludedRows.join("、")} 行</p>}
          {task.errorCode&&<p className="capture-record-note" role="alert">
            {task.errorCode==="CAPTURE_FAILED"&&task.sourceImages?.length
              ? "来源资料已保存，后续处理失败。"
              : errors[task.errorCode]??task.errorCode}
          </p>}
          {task.status==="generating_image"&&!!task.generatedImageCount&&<p className="capture-record-note" role="status">已生成 {task.generatedImageCount} 张 AI 图</p>}
          {!task.candidate && !!task.sourceImages?.length && <CaptureSourceGallery images={task.sourceImages}/>}
          {task.candidate&&<CaptureImageReview key={task.candidate.mediaId} task={task} token={token} onDone={refresh}/>}
        </article>)}
      </section> : null}
  </section>;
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

function CaptureImageReview({task,token,onDone}:{task:ProductCaptureTask;token:string;onDone:()=>Promise<void>}) {
  const candidate=task.candidate!;
  const extras=candidate.extras??[];
  const generated=new Set([candidate,...extras].map(image=>image.sourceUrl));
  const [editedAlt,setEditedAlt]=useState<string|null>(null);
  const [extraEdits,setExtraEdits]=useState<Record<string,string>>({});
  const [selectedExtras,setSelectedExtras]=useState<string[]>([]);
  const [selectedSources,setSelectedSources]=useState<string[]>([]);
  const [plans,setPlans]=useState<Record<string,ProductImagePlan>>({});
  const [confirmed,setConfirmed]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [altError,setAltError]=useState<{mediaId:string;message:string}|null>(null);
  const alt=editedAlt??candidate.suggestedAlt??"";
  const extraAlts=extras.filter(image=>selectedExtras.includes(image.mediaId)).map(image=>({mediaId:image.mediaId,alt:extraEdits[image.mediaId]??image.suggestedAlt??""}));
  const ready=confirmed&&alt.trim().length>=15&&extraAlts.every(image=>image.alt.trim().length>=15);
  const galleryPlans=selectedSources.map(sourceUrl=>{const {role,question}=resolveImagePlan(plans[sourceUrl]);return {sourceUrl,role,question};});
  async function suggestAlt(mediaId?:string) {
    setBusy(true);setAltError(null);
    try {
      const result=await api.suggestCaptureAlt(token,task.id,mediaId);
      if (mediaId) setExtraEdits(current=>({...current,[mediaId]:current[mediaId]?.trim()?current[mediaId]:result.alt}));
      else setEditedAlt(current=>current?.trim()?current:result.alt);
      await onDone();
    } catch(error){setAltError({mediaId:mediaId??candidate.mediaId,message:displayError(error)});}
    finally{setBusy(false);}
  }
  return <>
    <CaptureSourceGallery images={task.sourceImages??[]} generated={generated} selected={selectedSources} plans={plans} onPlan={(url,plan)=>setPlans(current=>({...current,[url]:plan}))} onToggle={generated.size<maxCaptureImages?url=>setSelectedSources(current=>current.includes(url)?current.filter(item=>item!==url):[...current,url]):undefined}/>
    {!!selectedSources.length&&<button className="outline-button" type="button" disabled={busy||selectedSources.length+generated.size>maxCaptureImages||galleryPlans.some(plan=>!plan.question.trim())} onClick={async()=>{
      setBusy(true);setError("");
      try {await api.generateCaptureGallery(token,task.id,selectedSources,galleryPlans);setSelectedSources([]);await onDone();}
      catch(error){setError(displayError(error));}finally{setBusy(false);}
    }}>生成 {selectedSources.length} 张 AI 附图</button>}
    <form className="import-review-fields" onSubmit={async event=>{
    event.preventDefault();if(!ready||busy)return;setBusy(true);setError("");
    try{await api.adoptCaptureImage(token,task.id,{mediaId:candidate.mediaId,alt,reviewed:true,extraAlts});await onDone();}
    catch(error){setError(displayError(error));}finally{setBusy(false);}
  }}>
    <div className="capture-image"><span>来源原图</span><img src={candidate.sourceUrl} alt="来源参考图" referrerPolicy="no-referrer"/></div>
    <div className="capture-image"><span>AI 候选图</span><img src={candidate.imageUrl} alt="待检查的 AI 商品图" referrerPolicy="no-referrer"/></div>
    <label className="wide">图片 Alt（英文）<input required minLength={15} maxLength={250} value={alt} onChange={event=>setEditedAlt(event.target.value)} placeholder="描述图片中实际可见的商品"/></label>
    {!candidate.suggestedAlt&&<div className="wide"><button className="outline-button" type="button" disabled={busy} onClick={()=>void suggestAlt()}>生成图片 Alt</button></div>}
    {altError?.mediaId===candidate.mediaId&&<p role="alert" className="wide capture-record-note">{altError.message}</p>}
    {extras.map((image,index)=>{
      const adopted=selectedExtras.includes(image.mediaId);
      return <fieldset className="wide capture-extra import-review-fields" key={image.mediaId}>
        <legend>附图 {index+1}</legend>
        <div className="capture-image"><div className="capture-image-heading">来源原图</div><img src={image.sourceUrl} alt="附图来源参考" referrerPolicy="no-referrer"/></div>
        <div className="capture-image">
          <div className="capture-image-heading">
            <span>AI 候选图</span>
            <button className="capture-adopt-switch" type="button" role="switch" aria-label={`采用附图 ${index+1}`} aria-checked={adopted} disabled={busy} onClick={()=>{
              setConfirmed(false);
              setSelectedExtras(current=>current.includes(image.mediaId) ? current.filter(id=>id!==image.mediaId) : [...current,image.mediaId]);
            }}>采用 <span aria-hidden="true"/></button>
          </div>
          <img src={image.imageUrl} alt="待审核的 AI 附图" referrerPolicy="no-referrer"/>
        </div>
        {adopted&&<label className="wide">附图 Alt（英文）<input minLength={15} maxLength={250} value={extraEdits[image.mediaId]??image.suggestedAlt??""} onChange={event=>{const value=event.target.value;setExtraEdits(current=>({...current,[image.mediaId]:value}));}}/></label>}
        {adopted&&!image.suggestedAlt&&<div className="wide"><button className="outline-button" type="button" disabled={busy} onClick={()=>void suggestAlt(image.mediaId)}>生成附图 Alt</button></div>}
        {adopted&&altError?.mediaId===image.mediaId&&<p role="alert" className="wide capture-record-note">{altError.message}</p>}
      </fieldset>;
    })}
    <label className="wide capture-check"><input type="checkbox" checked={confirmed} onChange={event=>setConfirmed(event.target.checked)}/>已对照原图，确认所有选中图片的外形、接头、配件数量和可见参数正确</label>
    <div><button className="primary" type="submit" disabled={busy||!ready}>采用图片并继续</button> {task.canRegenerate&&<button className="outline-button" type="button" disabled={busy} onClick={async()=>{
      setBusy(true);setError("");
      try{await api.regenerateCaptureImage(token,task.id);await onDone();}
      catch(error){setError(displayError(error));}finally{setBusy(false);}
    }}>重新生成</button>}</div>
    {error&&<p role="alert" className="wide">{error}</p>}
  </form></>;
}
