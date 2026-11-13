"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { ProductSourcePreview, ProductSourceReviewFields, SourceFindings, sourceRelationshipLabels } from "./product-source-preview";
import { ProductCaptureTasks } from "./product-capture-tasks";
import { ProductVisualEditor } from "./product-visual-editor";
import {
  api,
  ApiClientError,
  type ProductImportSummary,
  type ProductImportDetail,
  type ImportSourceReview,
  type ImportSourceFinding,
} from "./api";
function isCaptureView() {
  return typeof window !== "undefined" && new URLSearchParams(window.location.search).get("view") === "capture";
}

const statusLabel = {
  pending_review: "待审核",
  rejected: "已拒绝",
  draft_created: "已生成草稿",
};
export function ProductImportReview({
  token,
  onCreateDraft,
  onOpenProduct,
}: {
  token: string;
  onCreateDraft: (item: ProductImportDetail) => void;
  onOpenProduct: (item: ProductImportDetail) => void;
}) {
  const [captureView,setCaptureView]=useState(isCaptureView);
  const [items, setItems] = useState<ProductImportSummary[]>([]),
    [detail, setDetail] = useState<ProductImportDetail | null>(null),
    [page, setPage] = useState(1),
    [total, setTotal] = useState(0),
    [q, setQ] = useState(""),
    [status, setStatus] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [reload, setReload] = useState(0);
  const [factEdit,setFactEdit]=useState<ImportSourceReview|null>(null);
  const [visualMediaId,setVisualMediaId]=useState<string|null>(null);
  const reviewDialog = useRef<HTMLDialogElement>(null);
  const reviewTrigger = useRef<HTMLButtonElement>(null);
  const reviewRequest = useRef(0);
  const original = detail?.originalSource;
  const seoCount=(field:string,value:string)=>{
    const target=detail?.seoRules?.targets[field],limit=detail?.seoRules?.limits[field];
    return [`${value.length} 字符`,limit?`上限 ${limit}`:null,target?`建议 ${target.join("–")}`:null].filter(Boolean).join(" · ");
  };
  const reviewOpen = !captureView && detail !== null;
  useEffect(() => {
    const dialog = reviewDialog.current;
    if (!reviewOpen || !dialog) return;
    const trigger = reviewTrigger.current;
    dialog.showModal();
    return () => {
      dialog.close();
      trigger?.focus({ preventScroll: true });
    };
  }, [reviewOpen]);
  const refreshAfterCapture=useCallback(()=>setReload(value=>value+1),[]);
  useEffect(() => {
    const syncView=()=>setCaptureView(isCaptureView());
    window.addEventListener("popstate",syncView);
    return ()=>window.removeEventListener("popstate",syncView);
  },[]);
  function changeView(capture:boolean) {
    const url=new URL(window.location.href);
    if(capture) url.searchParams.set("view","capture");
    else url.searchParams.delete("view");
    url.searchParams.delete("import");
    window.history.pushState(null,"",url);
    setDetail(null);
    setCaptureView(capture);
  }

  useEffect(() => {
    if(captureView)return;
    let active = true;
    setBusy(true);
    setError("");
    api
      .productImports(
        token,
        new URLSearchParams({
          page: String(page),
          q,
          ...(status ? { status } : {}),
        }),
      )
      .then((r) => {
        if (active) {
          setItems(r.items);
          setTotal(r.total);
        }
      })
      .catch((e) => {
        if (active) setError(e.message);
      })
      .finally(() => {
        if (active) setBusy(false);
      });
    return () => {
      active = false;
    };
  }, [token, page, q, status, reload, captureView]);
  async function open(id: string) {
    const request = ++reviewRequest.current;
    setFactEdit(null);
    setVisualMediaId(null);
    setBusy(true);
    setError("");
    try {
      const next = await api.productImport(token, id);
      if (request === reviewRequest.current) setDetail(next);
    } catch (e) {
      if (request !== reviewRequest.current) return;
      if (e instanceof ApiClientError && e.status===404) {
        const url=new URL(window.location.href);
        if (url.searchParams.get("import")===id) {
          url.searchParams.delete("import");
          window.history.replaceState(null,"",url);
        }
        setDetail(null);
        setError("这条审核记录已删除或不存在。");
      } else {
        setError((e as Error).message);
      }
    } finally {
      setBusy(false);
    }
  }
  function closeReview() {
    reviewRequest.current++;
    setFactEdit(null);
    setVisualMediaId(null);
    setDetail(null);
    setError("");
    const url = new URL(window.location.href);
    if (url.searchParams.has("import")) {
      url.searchParams.delete("import");
      window.history.replaceState(null, "", url);
    }
  }
  useEffect(() => {
    const id = new URLSearchParams(location.search).get("import");
    if (!isCaptureView() && id && /^[a-f0-9-]{36}$/.test(id)) void open(id);
  }, [token]);
  async function reject() {
    if (!detail) return;
    const request = reviewRequest.current;
    setBusy(true);
    setError("");
    try {
      await api.rejectProductImport(token, detail.importId);
      if (request === reviewRequest.current) await open(detail.importId);
      setReload((v) => v + 1);
    } catch (e) {
      if (request === reviewRequest.current) setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function remove(item: ProductImportSummary) {
    if (!window.confirm(`确定删除这条商品导入记录？${item.productId ? "已生成的商品草稿会保留。" : ""}`)) return;
    setBusy(true);
    setError("");
    try {
      await api.deleteProductImport(token, item.importId);
      if (detail?.importId === item.importId) setDetail(null);
      if (items.length === 1 && page > 1) setPage(page - 1);
      else setReload((v) => v + 1);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="imports-page">
      <div className="import-page-heading">
        <div>
          <p className="eyebrow">商品资料审核</p>
          <h2>{captureView?"商品自动采集":"商品导入"}</h2>
          {!captureView&&<p>先审核来源资料，再生成 CUC 商品草稿。</p>}
        </div>
        {captureView
          ? <button className="outline-button" type="button" onClick={()=>changeView(false)}>返回商品导入</button>
          : <button className="primary" type="button" onClick={()=>changeView(true)}>商品自动采集</button>}
      </div>
      {captureView&&<ProductSourcePreview token={token} onImported={id=>{refreshAfterCapture();changeView(false);void open(id);}}/>}
      <ProductCaptureTasks token={token} visible={captureView} onOpenImport={id=>{reviewTrigger.current=null;changeView(false);void open(id);}} onImportReady={refreshAfterCapture}/>
      {!captureView&&<>
      <div className="import-list-panel">
      <div className="toolbar import-list-toolbar">
        <label>
          搜索
          <input
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
            placeholder="商品标题或来源网站"
          />
        </label>
        <label>
          状态
          <select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
          >
            <option value="">全部</option>
            {Object.entries(statusLabel).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <button className="outline-button" onClick={() => setReload((v) => v + 1)} disabled={busy}>
          刷新
        </button>
      </div>
      {error && !reviewOpen && <p role="alert">{error}</p>}
      {busy && <p role="status">加载中…</p>}
      <div className="table-wrap">
        <table className="import-list-table">
          <thead>
            <tr>
              <th>商品</th>
              <th>来源</th>
              <th className="import-list-price">来源价格</th>
              <th>状态</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.importId}>
                <td><div className="import-product-cell">
                  {item.thumbnailUrl ? <img src={item.thumbnailUrl} alt="" loading="lazy" referrerPolicy="no-referrer"/> : <span className="import-image-empty" aria-hidden="true"/>}
                  <span title={item.title}>{item.title}</span>
                </div></td>
                <td>{item.sourceSite}</td>
                <td className="import-list-price">{item.sourcePrice ?? "未采集"}</td>
                <td><div className="import-list-status"><span>{item.linkedContentReview==="approved_unapplied"?"已审核，待应用":statusLabel[item.status]}</span>
                  {item.contentStatus==="needs_facts"&&<small>缺少 CUC 事实</small>}
                  {item.contentStatus==="ready_to_generate"&&<small>待生成 SEO</small>}
                  {item.optimizationStatus==="succeeded"&&item.linkedContentReview!=="approved_unapplied"&&<small>SEO 草稿待审</small>}
                  {item.contentStatus==="stale"&&<small>SEO 草稿已过期</small>}
                  {item.contentStatus!=="stale"&&item.optimizationStatus==="optimization_failed"&&<small className="danger-text">SEO 失败</small>}
                  {item.optimizationStatus==="processing"&&<small>SEO 处理中</small>}
                </div></td>
                <td><div className="import-row-actions">
                  <button aria-haspopup="dialog" disabled={busy} onClick={(event) => {
                    reviewTrigger.current = event.currentTarget;
                    void open(item.importId);
                  }}>审核</button>
                  <button className="danger-action" disabled={busy} onClick={() => void remove(item)}>删除</button>
                </div></td>
              </tr>
            ))}
          </tbody>
        </table>
        {!items.length && !busy && (
          <p>暂无符合条件的导入记录。</p>
        )}
      </div>
      <div className="import-pagination">
        <button
          disabled={page <= 1 || busy}
          onClick={() => setPage((p) => p - 1)}
        >
          上一页
        </button>
        <span>
          第 {page} 页 · 共 {total} 条
        </span>
        <button
          disabled={page * 25 >= total || busy}
          onClick={() => setPage((p) => p + 1)}
        >
          下一页
        </button>
      </div>
      </div>
      {detail && (
        <dialog ref={reviewDialog} className="import-review import-review-dialog" aria-labelledby="import-review-title"
          onCancel={(event) => { event.preventDefault(); closeReview(); }}>
          <div className="import-review-head">
            <div><p className="eyebrow">PRODUCT REVIEW</p><h3 id="import-review-title">{detail.optimized?.productName??detail.title}</h3><p>核对来源资料和 AI 优化结果后，在商品草稿中填写并保存 CUC 商品信息。</p></div>
            <div><span className="import-review-status">{detail.linkedContentReview==="approved_unapplied"?"已审核，待应用":statusLabel[detail.status]}</span><button type="button" onClick={closeReview}>关闭详情</button></div>
          </div>
          <div className="import-review-body">
          {error && <p role="alert">{error}</p>}
          <div className="import-review-layout">
            <div className="import-review-main">
              {detail.contentStatus==="needs_facts"&&<p role="status">来源资料已保存。补充经核对的 CUC 事实和依据后，可手动生成 SEO。</p>}
              {detail.contentStatus==="ready_to_generate"&&<p role="status">已保存 CUC 事实。原提交人可以手动生成 SEO 草稿。</p>}
              {detail.contentStatus==="stale"&&<p role="status">事实或规则已更新，原 SEO 草稿已过期。请由原提交人重新生成。</p>}
              {detail.contentStatus!=="stale"&&detail.optimizationStatus==="optimization_failed"&&<p role="alert">SEO 优化失败（{detail.optimizationErrorCode??"未知错误"}）。原始资料已保留。请由原提交人明确重试。</p>}
              {detail.optimizationStatus==="processing"&&<p role="status">SEO 优化处理中，请稍后刷新审核记录。</p>}
              {!!detail.duplicateSeoContent?.length&&<p role="alert">发现 {detail.duplicateSeoContent.length} 个商品的 SEO 内容或 URL 相同／相近，请审核后再创建草稿：{detail.duplicateSeoContent.map(item=>item.sku).join("、")}</p>}
              {!!detail.merchantRows&&<section className="import-review-card">
                <h4>Excel 实际规格 <small>{detail.merchantRows.rows.length} 条</small></h4>
                <p>{detail.merchantRows.rows.map(row=>`第 ${row.row} 行 · ${row.sku} · ${row.length} ${row.diameter} · $${(row.priceCents/100).toFixed(2)} · 库存 ${row.quantity??"未填写"}`).join("；")}</p>
                <p>管径单位未确认。{!detail.merchantRows.warehouseId&&"库存数量已保留，创建草稿时请分配仓库。"}</p>
              </section>}
              {detail.previousOptimization&&<details className="import-review-evidence">
                <summary>上一次 SEO 结果</summary>
                <pre>{JSON.stringify(detail.previousOptimization,null,2)}</pre>
              </details>}
              {detail.optimized&&<section className="import-review-card">
                <h4>SEO 优化结果 <small>{detail.optimizationRuleVersion??"旧版规则"} · 校验通过</small></h4>
                <div className="import-review-fields">
                  <label className="wide">商品名称 / H1 <input readOnly value={detail.optimized.productName}/><small>{seoCount("productName",detail.optimized.productName)}</small></label>
                  <label className="wide">SEO 标题 <input readOnly value={detail.optimized.seoTitle}/><small>{seoCount("seoTitle",detail.optimized.seoTitle)}</small></label>
                  <label className="wide">Meta Description <textarea readOnly value={detail.optimized.metaDescription}/><small>{seoCount("metaDescription",detail.optimized.metaDescription)}</small></label>
                  <label className="wide">URL Slug <input readOnly value={detail.optimized.slug}/></label>
                  <label className="wide">简短描述 <textarea readOnly value={detail.optimized.shortDescription}/></label>
                  <label className="wide">完整描述 <textarea readOnly value={detail.optimized.fullDescription}/></label>
                  <label>主要关键词 <input readOnly value={detail.optimized.primaryKeyword}/></label>
                  <label>次要关键词 <input readOnly value={detail.optimized.secondaryKeywords.join(", ")}/></label>
                </div>
                <div className="import-seo-preview"><small>搜索结果示意</small><strong>{detail.optimized.seoTitle}</strong><span>https://cucsupply.com/products/{detail.optimized.slug}</span><p>{detail.optimized.metaDescription}</p></div>
              </section>}
              <section className="import-review-card">
                <h4>原始来源资料 <small>只读快照</small></h4>
                {!original?<p>旧记录缺少可唯一识别的原始候选。</p>:<div className="import-review-fields">
                  <label className="wide">标题<input readOnly value={original.title ?? "未采集"}/></label>
                  {([ ["品牌", "brand"], ["型号", "model"], ["MPN", "mpn"], ["SKU", "sku"], ["条码 / UPC", "upc"] ] as const).map(([label, key]) => (
                    <label key={key}>{label}<input readOnly value={original[key] ?? "未采集"}/></label>
                  ))}
                  <label className="wide">来源描述<textarea readOnly value={original.description ?? "未采集"}/></label>
                </div>}
              </section>
              <section className="import-review-card">
                <h4>价格与商品组织</h4>
                <div className="import-review-fields">
                  <label>来源售价<input readOnly value={original?.price ?? detail.sourcePrice ?? "未采集"}/></label>
                  <label>币种<input readOnly value={original?.currency ?? "未采集"}/></label>
                  <label>CUC 售价<input readOnly value="在商品草稿中填写"/></label>
                  <label>分类<input readOnly value="在商品草稿中选择"/></label>
                  <label>库存数量<input readOnly value="在商品草稿中填写"/></label>
                  <label>配送类别<input readOnly value="在商品草稿中选择"/></label>
                </div>
              </section>
              <section className="import-review-card">
                <h4>媒体 <small>已选用 {detail.reviewedSource.images.filter(i => i.selected).length} 张参考图片</small></h4>
                <div className="import-reference-grid">
                  {detail.reviewedSource.images.filter(i => i.selected).map((i, n) => (
                    <div key={n}><a href={i.originalUrl ?? i.sourceUrl} target="_blank" rel="noreferrer">
                      <img src={i.originalUrl ?? i.sourceUrl} alt={`来源参考图 ${n + 1}`} loading="lazy" referrerPolicy="no-referrer"/>
                      <span>{i.aiGenerated ? "AI 处理图 · 待人工核对" : "来源参考图"}</span>
                    </a>{/^https:\/\/api\.cucsupply\.com\/v1\/media\/([a-f0-9-]{36})\/content$/.test(i.originalUrl??i.sourceUrl)&&<button type="button" onClick={()=>setVisualMediaId((i.originalUrl??i.sourceUrl).match(/\/media\/([^/]+)\/content$/)![1])}>图文排版</button>}</div>
                  ))}
                </div>
                {visualMediaId&&<div className="import-visual-workspace"><button type="button" onClick={()=>setVisualMediaId(null)}>关闭排版</button><ProductVisualEditor key={visualMediaId} token={token} importId={detail.importId} mediaId={visualMediaId}/></div>}
              </section>
              <section className="import-review-card">
                <h4>来源可选规格</h4>
                {original?.variants?.length ? <div className="import-review-fields">
                  {original.variants.map((variant, index) => <label key={`${variant.optionName}-${variant.optionValue}-${index}`}>
                    {variant.optionName} · {variant.optionValue}{variant.selected ? "（当前规格）" : ""}
                    <input readOnly value={variant.price && variant.currency ? `${variant.currency} ${variant.price} · 来源参考价` : "来源价格未采集"}/>
                  </label>)}
                </div> : <p>未采集可选规格</p>}
              </section>
              <section className="import-review-card">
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
                      try {await api.editProductImportFacts(token,detail.importId,factEdit);refreshAfterCapture();await open(detail.importId);}
                      catch(error){setError((error as Error).message);}
                      finally{setBusy(false);}
                    }}>保存事实</button>
                  </div>
                  <small>保存后原 SEO 结果会标为过期，可由原提交人手动重试。</small>
                </div>}
                {detail.reviewedSource.sourceReview&&<div className="import-review-fields">
                  <label>与来源的关系<input readOnly value={sourceRelationshipLabels[detail.reviewedSource.sourceReview.relationship]}/></label>
                  <label>人工填写的商品名称<input readOnly value={detail.reviewedSource.title??""}/></label>
                  {detail.reviewedSource.sourceReview.identityNote&&<label className="wide">同款核对依据<input readOnly value={detail.reviewedSource.sourceReview.identityNote}/></label>}
                  {detail.reviewedSource.sourceReview.catalogLink&&<label className="wide">关联 CUC SKU 与范围<input readOnly value={[`SKU ${detail.reviewedSource.sourceReview.catalogLink.sku}`,detail.reviewedSource.sourceReview.catalogLink.variantSku,detail.reviewedSource.sourceReview.catalogLink.scope,detail.reviewedSource.sourceReview.catalogLink.basis].filter(Boolean).join(" · ")}/></label>}
                  {detail.reviewedSource.sourceReview.internalReference&&<label className="wide">CUC 事实依据<input readOnly value={detail.reviewedSource.sourceReview.internalReference}/></label>}
                  {detail.reviewedSource.description&&<label className="wide">人工填写的商品说明<textarea readOnly value={detail.reviewedSource.description}/></label>}
                </div>}
                {detail.contentPlan&&<p>内容模板 · {detail.contentPlan.template}{detail.contentPlan.requiresCategoryReview?" · 请确认商品分类":""}</p>}
                {Object.keys(detail.reviewedSource.specifications).length ? <div className="import-review-fields">
                  {Object.entries(detail.reviewedSource.specifications).map(([key, value]) => (
                    <label key={key}>{key}<input readOnly value={value}/></label>
                  ))}
                </div> : <p>未采集规格参数</p>}
              </section>
              {detail.reviewedSource.documents.length > 0 && <section className="import-review-card">
                <h4>参考文档</h4>
                {detail.reviewedSource.documents.map((d, n) => <p key={n}><a href={d.sourceUrl} target="_blank" rel="noreferrer">{d.title ?? "参考文档"}</a></p>)}
              </section>}
            </div>
            <aside className="import-review-side">
              <section className="import-review-card">
                <h4>来源信息</h4>
                <dl><div><dt>状态</dt><dd>{statusLabel[detail.status]}</dd></div><div><dt>来源网站</dt><dd>{detail.sourceSite}</dd></div><div><dt>来源商品 ID</dt><dd>{detail.sourceProductId ?? "未采集"}</dd></div><div><dt>采集时间</dt><dd>{new Date(detail.capturedAt).toLocaleString("zh-CN")}</dd></div><div><dt>导入记录 ID</dt><dd>{detail.importId}</dd></div></dl>
                <a href={detail.sourceUrl} target="_blank" rel="noreferrer">打开来源商品页 ↗</a>
              </section>
              <section className="import-review-card import-review-actions">
                <h4>审核操作</h4>
                {detail.canRetrySeo&&<button type="button" disabled={busy} onClick={async()=>{
                  setBusy(true);setError("");
                  try {await api.retryProductImportSeo(token,detail.importId);refreshAfterCapture();await open(detail.importId);}
                  catch(error){setError((error as Error).message);}
                  finally{setBusy(false);}
                }}>{detail.contentStatus==="ready_to_generate"?"生成 SEO":"重试 SEO"}</button>}
                {detail.linkedContentReview==="approved_unapplied"&&<p role="status">SEO 文案已审核。尚未记录应用到商品。</p>}
                {detail.linkedContentReview==="pending"&&detail.optimizationStatus==="succeeded"&&<button type="button" disabled={busy} onClick={async()=>{
                  setBusy(true);setError("");
                  try {await api.approveLinkedImportSeo(token,detail.importId);refreshAfterCapture();await open(detail.importId);}
                  catch(error){setError((error as Error).message);}
                  finally{setBusy(false);}
                }}>确认 SEO 文案审核</button>}
                {detail.status === "pending_review" && <>{detail.reviewedSource.sourceReview?.catalogLink
                  ? <button className="primary" disabled={busy} onClick={()=>{closeReview();onOpenProduct({...detail,productId:detail.reviewedSource.sourceReview!.catalogLink!.productId});}}>打开已关联的 CUC 商品</button>
                  : <button className="primary" disabled={busy||detail.optimizationStatus!=="succeeded"} onClick={() => { closeReview(); onCreateDraft(detail); }}>审核并填写商品草稿</button>}<button disabled={busy} onClick={reject}>拒绝本次导入</button></>}
                {detail.productId && <button onClick={() => { closeReview(); onOpenProduct(detail); }}>打开已生成的商品草稿</button>}
              </section>
            </aside>
          </div>
          {detail.normalizedSource&&<details className="import-review-evidence"><summary>标准化来源规格</summary>
            {Object.keys(detail.normalizedSource.specifications).length
              ? <dl>{Object.entries(detail.normalizedSource.specifications).map(([key,value])=><div key={key}><dt>{key}</dt><dd>{value}</dd></div>)}</dl>
              : <p>暂无可展示的来源规格。</p>}
          </details>}
          <SourceFindings findings={(detail.source as {rawSource?:{findings?:ImportSourceFinding[]}}|null)?.rawSource?.findings??[]}/>
          <details className="import-review-evidence"><summary>原始来源与证据</summary><pre>{JSON.stringify(detail.source, null, 2)}</pre></details>
          </div>
        </dialog>
      )}
      </>}
    </section>
  );
}
