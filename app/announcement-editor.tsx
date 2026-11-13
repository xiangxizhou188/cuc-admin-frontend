"use client";
import {useState,type FormEvent} from "react";
import {api,type ApiPageSlot} from "./api";
import {announcementHref,readAnnouncements,type Announcement} from "../shared/announcements";

export function AnnouncementEditor({token,slots,onSaved,canEdit}:{token:string;slots:ApiPageSlot[];onSaved:()=>Promise<void>;canEdit:boolean}){
  const initial=readAnnouncements(slots.find(slot=>slot.slot_key==="announcement_bar"&&slot.locale==="en")?.body);
  const [enabled,setEnabled]=useState(initial.enabled),[items,setItems]=useState(initial.items);
  const [busy,setBusy]=useState(false),[message,setMessage]=useState(""),[error,setError]=useState("");
  const change=(id:string,patch:Partial<Announcement>)=>setItems(current=>current.map(item=>item.id===id?{...item,...patch}:item));
  const move=(index:number,delta:number)=>{const next=[...items];[next[index],next[index+delta]]=[next[index+delta],next[index]];setItems(next)};
  async function save(event:FormEvent){
    event.preventDefault();if(busy||!canEdit)return;setBusy(true);setError("");setMessage("");
    try{
      if(items.some(item=>!item.text.trim()||item.text.length>160))throw new Error("请填写每条广告语，最多 160 个字符。");
      if(items.some(item=>!announcementHref(item.href)))throw new Error("请填写有效的站内跳转路径，例如 /membership。");
      const config={enabled,items:items.map(item=>({...item,text:item.text.trim()}))};
      if(JSON.stringify(config).length>10000)throw new Error("广告语配置过长，请缩短文案。");
      await api.updatePageSlot(token,{pageKey:"home",slotKey:"announcement_bar",locale:"en",heading:"Store announcements",body:JSON.stringify(config),linkUrl:"",mediaId:null});
      await onSaved();setMessage("广告语已保存，刷新商城即可查看。");
    }catch(error){setError(error instanceof Error?error.message:"保存失败，请重试。")}finally{setBusy(false)}
  }
  return <><div className="page-intro"><div><p className="eyebrow">商城顶部 · 全语言共用</p><h2>顶部广告语</h2><p>每 6 秒轮播一条；向下滚动时收起，回到顶部时显示。点击广告语打开指定页面。</p></div></div>
    <form className="panel page-copy-editor announcement-editor" onSubmit={save}>
      <fieldset disabled={busy||!canEdit}><label className="announcement-toggle"><input type="checkbox" checked={enabled} onChange={event=>setEnabled(event.target.checked)}/>启用顶部广告语</label>
        <div className="announcement-preview">{enabled?(items.find(item=>item.enabled)?.text||"没有已启用的广告语"):"广告语已关闭"}</div>
        {items.map((item,index)=><section className="announcement-edit-row" key={item.id} aria-label={`广告语 ${index+1}`}><div className="announcement-edit-head"><h3>广告语 {index+1}</h3><label className="announcement-toggle"><input type="checkbox" checked={item.enabled} onChange={event=>change(item.id,{enabled:event.target.checked})}/>显示此条</label></div><div className="page-copy-form"><label className="wide"><span>广告文案</span><textarea required maxLength={160} rows={2} value={item.text} onChange={event=>change(item.id,{text:event.target.value})}/></label><label className="wide"><span>跳转页面</span><input required maxLength={500} placeholder="/membership" value={item.href} onChange={event=>change(item.id,{href:event.target.value})}/><small>填写站内路径，如 /membership、/register、/account/referrals。</small></label></div><div className="announcement-edit-actions"><button type="button" disabled={index===0} onClick={()=>move(index,-1)}>上移</button><button type="button" disabled={index===items.length-1} onClick={()=>move(index,1)}>下移</button><button type="button" onClick={()=>setItems(items.filter(row=>row.id!==item.id))}>移除</button></div></section>)}
        <button type="button" className="outline-button" disabled={items.length>=8} onClick={()=>setItems([...items,{id:crypto.randomUUID(),text:"",href:"/products",enabled:true}])}>添加广告语</button>
      </fieldset>
      {!canEdit&&<p>仅超级管理员和内容编辑可以修改广告语。</p>}
      {error&&<p role="alert">{error}</p>}
      <div className="page-copy-actions"><span role="status">{message}</span><button className="primary" type="submit" disabled={busy||!canEdit}>{busy?"正在保存…":"保存广告语"}</button></div>
    </form></>;
}
