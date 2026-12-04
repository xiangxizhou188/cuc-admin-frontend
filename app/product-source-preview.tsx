"use client";
import { useState } from "react";
import { api, type ImportSourceReview, type ImportSourceFact, type ImportSourceFinding, type CatalogReview, type ApiProduct } from "./api";

export const sourceRelationshipLabels: Record<string,string> = {
  unconfirmed:"身份尚未确认",
  same_item:"已核实为同一商品",
  variant_reference:"仅作规格参考",
  competitor_reference:"仅作竞品参考",
};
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
