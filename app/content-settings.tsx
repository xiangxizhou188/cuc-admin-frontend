"use client";
import {useState,type ReactNode} from 'react';
import {type ApiPageSlot} from './api';
import {GalleryEditor} from './gallery-editor';
import {BannerEditor} from './banner-editor';
import {AnnouncementEditor} from './announcement-editor';
const sections=[
 {id:'hero',name:'首页主视觉文案',position:'商城首页 → 顶部大幅轮播 → 第一屏左侧',description:'修改 “BETTER SUPPLY. BETTER VALUE.” 的眉题、标题、介绍和按钮文字。当前右侧是视频；这里不修改视频或会员、推荐计划两屏。'},
 {id:'gallery',name:'首页图片 Gallery',position:'商城首页 → 商品列表 The essentials. 下方 → A more considered way to buy.',description:'管理区域标题、简介及横向滑动图片。鼠标悬浮或键盘聚焦图片后，以纸张色背景展示对应标题和说明。'},
 {id:'announcements',name:'顶部广告语',position:'商城所有页面 → 导航栏上方的黑色横条',description:'设置轮播广告语和点击跳转页面。向下滚动收起，返回页面顶部重新显示。'},
 {id:'legacy',name:'旧版图片与 Banner',position:'旧版首页布局（当前商城首页未展示）',description:'保留原有主视觉图片和右侧 Banner 配置。修改这里不会改变当前首页的视频轮播或 Gallery。'}
] as const;
export function ContentSettings({token,slots,onSaved,canEdit,renderHero,initialAnnouncements=false}:{token:string;slots:ApiPageSlot[];onSaved:()=>Promise<void>;canEdit:boolean;renderHero:(legacy:boolean)=>ReactNode;initialAnnouncements?:boolean}){
 const [active,setActive]=useState(()=>{if(initialAnnouncements)return 'announcements';const value=typeof window==='undefined'?null:new URLSearchParams(window.location.search).get('content');return sections.some(s=>s.id===value)?value!:'hero'});
 const current=sections.find(s=>s.id===active)!;
 return <><div className="page-intro"><div><p className="eyebrow">商城运营</p><h2>内容设置</h2><p>按展示位置管理商城内容。选择分类后查看位置说明及编辑项。</p></div></div><nav className="content-setting-tabs" aria-label="内容子分类">{sections.map(s=><button key={s.id} aria-current={active===s.id?'page':undefined} onClick={()=>{setActive(s.id);const url=new URL(window.location.href);url.searchParams.set('content',s.id);window.history.replaceState(null,'',url)}}>{s.name}</button>)}</nav><section className="panel content-location"><span>展示位置</span><h3>{current.position}</h3><p>{current.description}</p>{active!=='legacy'&&<a href={active==='gallery'?'https://cucsupply.com/#home-why-title':'https://cucsupply.com/'} target="_blank" rel="noreferrer">查看商城位置 ↗</a>}</section>
 {active==='hero'&&renderHero(false)}
 {active==='gallery'&&<GalleryEditor token={token} slots={slots} canEdit={canEdit} onSaved={onSaved}/>}
 {active==='announcements'&&<AnnouncementEditor token={token} slots={slots} canEdit={canEdit} onSaved={onSaved}/>}
 {active==='legacy'&&<>{renderHero(true)}<BannerEditor token={token} slots={slots} onSaved={onSaved}/></>}
 </>;
}
